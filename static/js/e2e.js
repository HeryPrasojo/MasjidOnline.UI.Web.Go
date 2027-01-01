const moE2e = (() =>
{
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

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

    async function deriveChainKey(role, root)
    {
        return await moCrypt.hashSha256(concatBytes(encoder.encode(role), root));
    }

    async function createDhFromRoot(root, senderId, receiverId, myKeyPair, peerPublicKey)
    {
        let dhPeerPublicKey = peerPublicKey;

        const role = [senderId, receiverId].sort()[0] === senderId ? 'a->b' : 'b->a';
        const reverseRole = role === 'a->b' ? 'b->a' : 'a->b';

        const kdf = async (dhSecret) =>
        {
            const material = new Uint8Array(root.length + dhSecret.length);
            material.set(root);
            material.set(dhSecret, root.length);
            return await moCrypt.hashSha256(material);
        };

        const setInitialChains = async (dhSecret) =>
        {
            root = await kdf(dhSecret);
            const sendKey = await deriveChainKey(role, root);
            const receiveKey = await deriveChainKey(reverseRole, root);

            return { sendKey, receiveKey };
        };

        const dhSecret = await moCrypt.scalarMultipleX25519(myKeyPair.privateKey, dhPeerPublicKey);
        const initialChains = await setInitialChains(dhSecret);
        const chains = {
            receiveCount: 0,
            receiveKey: initialChains.receiveKey,
            sendCount: 0,
            sendKey: initialChains.sendKey,
        };
        const skipped = new Map();

        async function advanceKey(key, counter)
        {
            const advanced = await hmac(key, counter);
            return advanced;
        }

        return {
            chains,
            skipped,

            async rotateForSend()
            {
                myKeyPair = await moCrypt.generateX25519();
                const dhSecret = await moCrypt.scalarMultipleX25519(myKeyPair.privateKey, dhPeerPublicKey);
                root = await kdf(dhSecret);
                chains.sendKey = await deriveChainKey(role, root);
                chains.sendCount = 0;
            },

            async encrypt(plaintext)
            {
                chains.sendKey = await advanceKey(chains.sendKey, chains.sendCount);
                const aesKey = await moCrypt.importEncryptKey(chains.sendKey);
                const iv = moCrypt.random(new Uint8Array(12));
                const counter = chains.sendCount;
                const ciphertext = new Uint8Array(await moCrypt.encryptAESGCM(
                    aesKey,
                    iv,
                    encoder.encode(plaintext),
                    encoder.encode(String(counter))));
                const result = JSON.stringify({
                    c: counter,
                    dhPublicKey: toBase64(await moCrypt.exportRawKey(myKeyPair.publicKey)),
                    iv: toBase64(iv),
                    ct: toBase64(ciphertext)
                });

                chains.sendCount++;
                return result;
            },

            async decrypt(payload)
            {
                const packet = JSON.parse(payload);
                const peerPublicKey = fromBase64(packet.dhPublicKey);
                const peerChanged = dhPeerPublicKey.length !== peerPublicKey.length
                    || peerPublicKey.some((byte, index) => byte !== dhPeerPublicKey[index]);

                if (peerChanged)
                {
                    const receiveDhSecret = await moCrypt.scalarMultipleX25519(myKeyPair.privateKey, peerPublicKey);
                    root = await kdf(receiveDhSecret);
                    chains.receiveKey = await deriveChainKey(reverseRole, root);
                    chains.receiveCount = 0;

                    myKeyPair = await moCrypt.generateX25519();
                    const sendDhSecret = await moCrypt.scalarMultipleX25519(myKeyPair.privateKey, peerPublicKey);
                    root = await kdf(sendDhSecret);
                    chains.sendKey = await deriveChainKey(role, root);
                    chains.sendCount = 0;
                    dhPeerPublicKey = peerPublicKey;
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

                const aesKey = await moCrypt.importDecryptKey(messageKey);
                const plaintext = await moCrypt.decryptAESGCM(
                    aesKey,
                    fromBase64(packet.iv),
                    fromBase64(packet.ct),
                    encoder.encode(String(packet.c)));

                return decoder.decode(plaintext);
            }
        };
    }

    async function deriveSharedSecret(dhs)
    {
        const context = new TextEncoder()
            .encode('moX3dh');

        const input = concatBytes(context, ...dhs);

        return await moCrypt.hashSha512(input);
    }

    async function hmac(keyBytes, value)
    {
        const key = await moCrypt.importSignKey(keyBytes);

        const signed = await moCrypt.signHMAC(key, encoder.encode(value));

        return new Uint8Array(signed);
    }

    function fromBase64(value)
    {
        return Uint8Array.from(
            atob(value),
            c => c.charCodeAt(0)
        );
    }

    function toBase64(bytes)
    {
        return btoa(
            Array.from(bytes, byte => String.fromCharCode(byte))
                .join('')
        );
    }

    function isCryptoKey(value)
    {
        return value && typeof value === 'object' && value.type && value.algorithm;
    }

    function isCryptoKeyPair(pair)
    {
        return isCryptoKey(pair.privateKey) && isCryptoKey(pair.publicKey);
    }

    return {
        importStoredKeys: async (keys) =>
        {
            await moCryptReady;

            if (!keys)
                throw new Error('E2E private keys are missing; sign in again to generate them.');

            const keyPairs = [
                keys.identity,
                keys.signing,
                ...(Array.isArray(keys.signedPreKey) ? keys.signedPreKey : []),
                ...(Array.isArray(keys.oneTimePreKeys) ? keys.oneTimePreKeys : [])
            ];

            if (!Array.isArray(keys.signedPreKey)
                || keys.signedPreKey.length === 0
                || !Array.isArray(keys.oneTimePreKeys)
                || keyPairs.some((pair) => !pair || !isCryptoKeyPair(pair)))
                throw new Error('Stored E2E keys are incompatible; sign in again to generate new keys.');

            return keys;
        },

        createKeys: async () =>
        {
            await moCryptReady;

            const signing = await moCrypt.generateEd25519();

            const signedPreKey = await moCrypt.generateX25519();

            const oneTimePreKeys = [];
            for (let i = 0; i < 32; i++)
            {
                // x25519
                const keyPair = await moCrypt.generateX25519();

                oneTimePreKeys.push({
                    id: i + 1,
                    privateKey: keyPair.privateKey,
                    publicKey: keyPair.publicKey,
                });
            }

            return {
                // x25519
                identity: await moCrypt.generateX25519(),
                signing: signing,
                signedPreKey: [{
                    id: 1,
                    privateKey: signedPreKey.privateKey,
                    publicKey: signedPreKey.publicKey
                }],
                oneTimePreKeys,
            };
        },
        exportPublic: async (key) =>
        {
            await moCryptReady;

            const signedPreKey = key.signedPreKey[0];
            const signedPreKeySignature = await moCrypt.signEd25519(
                await moCrypt.exportRawKey(signedPreKey.publicKey),
                key.signing.privateKey);
            const signingPublicKey = await moCrypt.exportRawKey(key.signing.publicKey);
            const identityPublicKey = await moCrypt.exportRawKey(key.identity.publicKey);
            const signedPreKeyPublicKey = await moCrypt.exportRawKey(signedPreKey.publicKey);

            const oneTimePreKeys = [];
            for (const preKey of key.oneTimePreKeys)
            {
                oneTimePreKeys.push({
                    id: preKey.id,
                    publicKey: toBase64(await moCrypt.exportRawKey(preKey.publicKey))
                });
            }

            return {
                identityPublicKey: toBase64(identityPublicKey),
                signingPublicKey: toBase64(signingPublicKey),
                signedPreKey: {
                    id: signedPreKey.id,
                    publicKey: toBase64(signedPreKeyPublicKey),
                    signature: toBase64(signedPreKeySignature)
                },
                oneTimePreKeys
            };
        },
        initiateSession:
            async (peerId, myId, text, peerKey, myKey) =>
            {
                await moCryptReady;

                const peerIdentity = fromBase64(peerKey.IdentityPublicKey);
                const signedPreKey = fromBase64(peerKey.SignedPreKeyPublicKey);
                const ephemeral = await moCrypt.generateX25519();
                const ratchetKeyPair = await moCrypt.generateX25519();

                const dh1 = await moCrypt.scalarMultipleX25519(myKey.identity.privateKey, signedPreKey);
                const dh2 = await moCrypt.scalarMultipleX25519(ephemeral.privateKey, peerIdentity);
                const dh3 = await moCrypt.scalarMultipleX25519(ephemeral.privateKey, signedPreKey);
                const oneTimePreKeyId = peerKey.OneTimePreKeyId;
                const dh4 = await moCrypt.scalarMultipleX25519(
                    ephemeral.privateKey,
                    fromBase64(peerKey.OneTimePreKeyPublicKey));
                const dhs = [dh1, dh2, dh3, dh4];

                const root = await deriveSharedSecret(dhs);

                const ratchet = await createDhFromRoot(
                    root,
                    myId,
                    peerId,
                    ratchetKeyPair,
                    signedPreKey);

                const message = await ratchet.encrypt(text);

                return {
                    ratchet,
                    envelope: JSON.stringify({
                        type: 'x3dh-init',
                        senderId: myId,
                        identityPublicKey: toBase64(await moCrypt.exportRawKey(myKey.identity.publicKey)),
                        ephemeralPublicKey: toBase64(await moCrypt.exportRawKey(ephemeral.publicKey)),
                        ratchetDhPublicKey: toBase64(await moCrypt.exportRawKey(ratchetKeyPair.publicKey)),
                        signedPreKeyId: peerKey.SignedPreKeyId,
                        oneTimePreKeyId,
                        message
                    })
                };
            },
        // todo move mySessionId to myKey.sessionId
        respondToSession: async (envelopeJson, myKey, mySessionId) =>
        {
            await moCryptReady;

            const envelope = typeof envelopeJson === 'string' ? JSON.parse(envelopeJson) : envelopeJson;
            console.log('respondToSession, envelope:', envelope);
            if (envelope.type !== 'x3dh-init')
                throw new Error('Unsupported E2E envelope');

            const initiatorIdentity = fromBase64(envelope.identityPublicKey);
            const ephemeralPublicKey = fromBase64(envelope.ephemeralPublicKey);
            const initiatorRatchetPublicKey = fromBase64(envelope.ratchetDhPublicKey);
            const signedPreKey = myKey.signedPreKey.find(
                (preKey) => String(preKey.id) === String(envelope.signedPreKeyId));

            if (!signedPreKey)
                throw new Error('Signed prekey private key unavailable');

            const dh1 = await moCrypt.scalarMultipleX25519(signedPreKey.privateKey, initiatorIdentity);
            const dh2 = await moCrypt.scalarMultipleX25519(myKey.identity.privateKey, ephemeralPublicKey);
            const dh3 = await moCrypt.scalarMultipleX25519(signedPreKey.privateKey, ephemeralPublicKey);
            const oneTimePreKey = myKey.oneTimePreKeys.find(
                (preKey) => String(preKey.id) === String(envelope.oneTimePreKeyId));

            if (!oneTimePreKey)
                throw new Error('One-time prekey private key unavailable');

            const dh4 = await moCrypt.scalarMultipleX25519(oneTimePreKey.privateKey, ephemeralPublicKey);
            const dhs = [dh1, dh2, dh3, dh4];

            const root = await deriveSharedSecret(dhs);
            const ratchet = await createDhFromRoot(
                root,
                mySessionId,
                envelope.senderId,
                signedPreKey,
                initiatorRatchetPublicKey);
            const plaintext = await ratchet.decrypt(envelope.message);
            await ratchet.rotateForSend();

            return { ratchet, plaintext, peerId: envelope.senderId };
        },
        verify: async (keys) =>
        {
            await moCryptReady;

            for (const key of keys)
            {
                const signingKey = fromBase64(key.SigningPublicKey);
                const signedPreKey = fromBase64(key.SignedPreKeyPublicKey);
                const signature = fromBase64(key.SignedPreKeySignature);

                if (!await moCrypt.verifyEd25519Signature(signature, signedPreKey, signingKey))
                    return false;
            }

            return true;
        }
    }

})();
