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

    async function create(passphrase, conversationId, senderId, receiverId)
    {
        const root = await deriveRoot(passphrase, conversationId);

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
                        additionalData: encoder.encode('mo-e2e:' + chains.sendCount)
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
                        additionalData: encoder.encode('mo-e2e:' + packet.c)
                    },
                    aesKey,
                    fromBase64(packet.ct));

                return decoder.decode(plaintext);
            }
        };
    }

    return { create };
})();
