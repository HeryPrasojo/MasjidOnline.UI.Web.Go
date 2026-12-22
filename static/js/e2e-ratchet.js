const moDoubleRatchet = (() =>
{
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    function toBase64(bytes)
    {
        let binary = '';

        for (const byte of bytes)
            binary += String.fromCharCode(byte);

        return btoa(binary);
    }

    function fromBase64(value)
    {
        const binary = atob(value);

        const bytes = new Uint8Array(binary.length);

        for (let i = 0; i < binary.length; i++)
            bytes[i] = binary.charCodeAt(i);

        return bytes;
    }

    async function hmac(keyBytes, value)
    {
        const key = await crypto.subtle.importKey(
            'raw',
            keyBytes,
            {
                name: 'HMAC',
                hash: 'SHA-256'
            },
            false,
            ['sign']);

        const signed = await crypto.subtle.sign('HMAC', key, encoder.encode(value));

        return new Uint8Array(signed);
    }

    async function deriveRoot(passphrase, salt)
    {
        const key = await crypto.subtle.importKey(
            'raw',
            encoder.encode(passphrase),
            'PBKDF2',
            false,
            ['deriveBits']);

        const bits = await crypto.subtle.deriveBits(
            {
                name: 'PBKDF2',
                hash: 'SHA-256',
                salt: encoder.encode(salt),
                iterations: 210000
            },
            key,
            256);

        return new Uint8Array(bits);
    }

    async function createFromRoot(root, senderId, receiverId)
    {
        const chains = {
            receiveCount: 0,
            receiveKey: await hmac(root, receiverId + senderId),
            sendCount: 0,
            sendKey: await hmac(root, senderId + receiverId),
        };

        const skipped = new Map();

        return {
            chains,
            skipped,

            async encrypt(plaintext)
            {
                chains.sendKey = await hmac(chains.sendKey, chains.sendCount);

                const aesKey = await crypto.subtle.importKey(
                    'raw',
                    chains.sendKey,
                    'AES-GCM',
                    false,
                    ['encrypt']);

                const iv = crypto.getRandomValues(new Uint8Array(12));

                const encrypted = await crypto.subtle.encrypt(
                    {
                        name: 'AES-GCM',
                        iv: iv,
                        additionalData: encoder.encode(chains.sendCount)
                    },
                    aesKey,
                    encoder.encode(plaintext));

                const ciphertext = new Uint8Array(encrypted);

                const result = JSON.stringify({
                    c: chains.sendCount,
                    iv: toBase64(iv),
                    ct: toBase64(ciphertext)
                });

                chains.sendCount++;

                return result;
            },

            async decrypt(payload)
            {
                const packet = JSON.parse(payload);

                const skippedKey = packet.c;

                let messageKey = skipped.get(skippedKey);

                if (!messageKey)
                {
                    while (chains.receiveCount < packet.c)
                    {
                        chains.receiveKey = await hmac(chains.receiveKey, chains.receiveCount);

                        skipped.set(chains.receiveCount, chains.receiveKey);

                        chains.receiveCount++;
                    }

                    chains.receiveKey = await hmac(chains.receiveKey, chains.receiveCount);
                    chains.receiveCount++;

                    messageKey = chains.receiveKey;
                }
                else
                {
                    skipped.delete(skippedKey);
                }

                const aesKey = await crypto.subtle.importKey(
                    'raw',
                    messageKey,
                    'AES-GCM',
                    false,
                    ['decrypt']);

                const plaintext = await crypto.subtle.decrypt(
                    {
                        name: 'AES-GCM',
                        iv: fromBase64(packet.iv),
                        additionalData: encoder.encode(packet.c)
                    },
                    aesKey,
                    fromBase64(packet.ct));

                return decoder.decode(plaintext);
            }
        };
    }

    async function createDhFromRoot(root, sodium, senderId, receiverId, ownKeyPair, remotePublicKey)
    {
        const role = [String(senderId), String(receiverId)].sort()[0] === String(senderId) ? 'a->b' : 'b->a';
        const reverseRole = role === 'a->b' ? 'b->a' : 'a->b';
        let dhKeyPair = ownKeyPair;
        let dhRemotePublicKey = remotePublicKey;
        let rootKey = root;

        const kdf = (dhSecret) =>
        {
            const material = new Uint8Array(rootKey.length + dhSecret.length);
            material.set(rootKey);
            material.set(dhSecret, rootKey.length);
            return sodium.crypto_generichash(64, material);
        };

        const setInitialChains = (dhSecret) =>
        {
            const derived = kdf(dhSecret);
            rootKey = derived.slice(0, 32);
            const sendKey = sodium.crypto_generichash(32, concatBytes(encoder.encode(role), rootKey));
            const receiveKey = sodium.crypto_generichash(32, concatBytes(encoder.encode(reverseRole), rootKey));

            return { sendKey, receiveKey };
        };

        const dhSecret = sodium.crypto_scalarmult(dhKeyPair.privateKey, dhRemotePublicKey);
        const initialChains = setInitialChains(dhSecret);
        const chains = {
            receiveCount: 0,
            receiveKey: initialChains.receiveKey,
            sendCount: 0,
            sendKey: initialChains.sendKey,
        };
        const skipped = new Map();

        function concatBytes(...arrays)
        {
            const length = arrays.reduce((total, array) => total + array.length, 0);
            const result = new Uint8Array(length);
            let offset = 0;

            for (const array of arrays)
            {
                result.set(array, offset);
                offset += array.length;
            }

            return result;
        }

        async function advanceKey(key, counter)
        {
            const advanced = await hmac(key, counter);
            return advanced;
        }

        return {
            chains,
            skipped,

            rotateForSend()
            {
                dhKeyPair = sodium.crypto_box_keypair();
                const dhSecret = sodium.crypto_scalarmult(dhKeyPair.privateKey, dhRemotePublicKey);
                const derived = kdf(dhSecret);
                rootKey = derived.slice(0, 32);
                chains.sendKey = sodium.crypto_generichash(32, concatBytes(encoder.encode(role), rootKey));
                chains.sendCount = 0;
            },

            async encrypt(plaintext)
            {
                chains.sendKey = await advanceKey(chains.sendKey, chains.sendCount);
                const aesKey = await crypto.subtle.importKey('raw', chains.sendKey, 'AES-GCM', false, ['encrypt']);
                const iv = crypto.getRandomValues(new Uint8Array(12));
                const counter = chains.sendCount;
                const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
                    { name: 'AES-GCM', iv: iv, additionalData: encoder.encode(String(counter)) },
                    aesKey,
                    encoder.encode(plaintext)));
                const result = JSON.stringify({
                    c: counter,
                    dhPublicKey: toBase64(dhKeyPair.publicKey),
                    iv: toBase64(iv),
                    ct: toBase64(ciphertext)
                });

                chains.sendCount++;
                return result;
            },

            async decrypt(payload)
            {
                const packet = JSON.parse(payload);
                const remotePublicKey = fromBase64(packet.dhPublicKey);
                const remoteChanged = dhRemotePublicKey.length !== remotePublicKey.length
                    || remotePublicKey.some((byte, index) => byte !== dhRemotePublicKey[index]);

                if (remoteChanged)
                {
                    const receiveDhSecret = sodium.crypto_scalarmult(dhKeyPair.privateKey, remotePublicKey);
                    const receiveDerived = kdf(receiveDhSecret);
                    rootKey = receiveDerived.slice(0, 32);
                    chains.receiveKey = sodium.crypto_generichash(32, concatBytes(encoder.encode(reverseRole), rootKey));
                    chains.receiveCount = 0;

                    dhKeyPair = sodium.crypto_box_keypair();
                    const sendDhSecret = sodium.crypto_scalarmult(dhKeyPair.privateKey, remotePublicKey);
                    const sendDerived = kdf(sendDhSecret);
                    rootKey = sendDerived.slice(0, 32);
                    chains.sendKey = sodium.crypto_generichash(32, concatBytes(encoder.encode(role), rootKey));
                    chains.sendCount = 0;
                    dhRemotePublicKey = remotePublicKey;
                }

                const skippedKey = packet.c;
                let messageKey = skipped.get(skippedKey);

                if (!messageKey)
                {
                    while (chains.receiveCount < packet.c)
                    {
                        chains.receiveKey = await advanceKey(chains.receiveKey, chains.receiveCount);
                        skipped.set(chains.receiveCount, chains.receiveKey);
                        chains.receiveCount++;
                    }

                    chains.receiveKey = await advanceKey(chains.receiveKey, chains.receiveCount);
                    chains.receiveCount++;
                    messageKey = chains.receiveKey;
                }
                else
                {
                    skipped.delete(skippedKey);
                }

                const aesKey = await crypto.subtle.importKey('raw', messageKey, 'AES-GCM', false, ['decrypt']);
                const plaintext = await crypto.subtle.decrypt(
                    { name: 'AES-GCM', iv: fromBase64(packet.iv), additionalData: encoder.encode(String(packet.c)) },
                    aesKey,
                    fromBase64(packet.ct));

                return decoder.decode(plaintext);
            }
        };
    }

    async function create(passphrase, conversationId, senderId, receiverId)
    {
        const root = await deriveRoot(passphrase, conversationId);
        return await createFromRoot(root, senderId, receiverId);
    }

    return { create, createFromRoot, createDhFromRoot };
})();
