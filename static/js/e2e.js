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

    async function createDhFromRoot(root, senderId, receiverId, myKeyPair, peerPublicKey)
    {
        let dhPeerPublicKey = peerPublicKey;

        const role = [senderId, receiverId].sort()[0] === senderId ? 'a->b' : 'b->a';
        const reverseRole = role === 'a->b' ? 'b->a' : 'a->b';

        const kdf = (dhSecret) =>
        {
            const material = new Uint8Array(root.length + dhSecret.length);
            material.set(root);
            material.set(dhSecret, root.length);
            return moCrypt.hashBLAKE2b(64, material);
        };

        const setInitialChains = (dhSecret) =>
        {
            const derived = kdf(dhSecret);
            root = derived.slice(0, 32);
            const sendKey = moCrypt.hashBLAKE2b(32, concatBytes(encoder.encode(role), root));
            const receiveKey = moCrypt.hashBLAKE2b(32, concatBytes(encoder.encode(reverseRole), root));

            return { sendKey, receiveKey };
        };

        const dhSecret = moCrypt.scalarMultipleX25519(myKeyPair.privateKey, dhPeerPublicKey);
        const initialChains = setInitialChains(dhSecret);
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

            rotateForSend()
            {
                myKeyPair = moCrypt.generateX25519();
                const dhSecret = moCrypt.scalarMultipleX25519(myKeyPair.privateKey, dhPeerPublicKey);
                const derived = kdf(dhSecret);
                root = derived.slice(0, 32);
                chains.sendKey = moCrypt.hashBLAKE2b(32, concatBytes(encoder.encode(role), root));
                chains.sendCount = 0;
            },

            async encrypt(plaintext)
            {
                chains.sendKey = await advanceKey(chains.sendKey, chains.sendCount);
                const aesKey = await moCrypt.importEncryptKey(chains.sendKey);
                const iv = moCrypt.random(new Uint8Array(12));
                const counter = chains.sendCount;
                const ciphertext = new Uint8Array(await moCrypt.encrypt(
                    {
                        name: 'AES-GCM',
                        iv,
                        additionalData: encoder.encode(String(counter))
                    },
                    aesKey,
                    encoder.encode(plaintext)));
                const result = JSON.stringify({
                    c: counter,
                    dhPublicKey: toBase64(myKeyPair.publicKey),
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
                    const receiveDhSecret = moCrypt.scalarMultipleX25519(myKeyPair.privateKey, peerPublicKey);
                    const receiveDerived = kdf(receiveDhSecret);
                    root = receiveDerived.slice(0, 32);
                    chains.receiveKey = moCrypt.hashBLAKE2b(32, concatBytes(encoder.encode(reverseRole), root));
                    chains.receiveCount = 0;

                    myKeyPair = moCrypt.generateX25519();
                    const sendDhSecret = moCrypt.scalarMultipleX25519(myKeyPair.privateKey, peerPublicKey);
                    const sendDerived = kdf(sendDhSecret);
                    root = sendDerived.slice(0, 32);
                    chains.sendKey = moCrypt.hashBLAKE2b(32, concatBytes(encoder.encode(role), root));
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
                const plaintext = await moCrypt.decrypt(
                    {
                        name: 'AES-GCM',
                        iv: fromBase64(packet.iv),
                        additionalData: encoder.encode(String(packet.c))
                    },
                    aesKey,
                    fromBase64(packet.ct));

                return decoder.decode(plaintext);
            }
        };
    }

    async function deriveSharedSecret(dhs)
    {
        const context = new TextEncoder()
            .encode('moX3dh');

        const input = concatBytes(context, ...dhs);

        return moCrypt.hashBLAKE2b(32, input);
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

    return {
        createKeys: async () =>
        {
            const signing = moCrypt.generateEd25519();

            const signedPreKey = moCrypt.generateX25519();

            const oneTimePreKeys = [];
            for (let i = 0; i < 32; i++)
            {
                // x25519
                const keyPair = moCrypt.generateX25519();

                oneTimePreKeys.push({
                    id: i + 1,
                    privateKey: keyPair.privateKey,
                    publicKey: keyPair.publicKey,
                });
            }

            return {
                // x25519
                identity: moCrypt.generateX25519(),
                signing: signing,
                signedPreKey: {
                    id: 1,
                    privateKey: signedPreKey.privateKey,
                    publicKey: signedPreKey.publicKey
                },
                oneTimePreKeys,
            };
        },
        exportPublic: (key) =>
        {
            const signedPreKeySignature = moCrypt.signEd25519(key.signedPreKey.publicKey, key.signing.privateKey);

            return {
                identityPublicKey: toBase64(key.identity.publicKey),
                signingPublicKey: toBase64(key.signing.publicKey),
                signedPreKey: {
                    id: key.signedPreKey.id,
                    publicKey: toBase64(key.signedPreKey.publicKey),
                    signature: toBase64(signedPreKeySignature)
                },
                oneTimePreKeys: key.oneTimePreKeys.map((preKey) => ({
                    id: preKey.id,
                    publicKey: toBase64(preKey.publicKey)
                }))
            };
        },
        initiateSession:
            async (peerId, myId, text, peerKey, myKey) =>
            {
                const peerIdentity = fromBase64(peerKey.IdentityPublicKey);
                const signedPreKey = fromBase64(peerKey.SignedPreKeyPublicKey);
                const ephemeral = moCrypt.generateX25519();
                const ratchetKeyPair = moCrypt.generateX25519();

                const dh1 = moCrypt.scalarMultipleX25519(myKey.identity.privateKey, signedPreKey);
                const dh2 = moCrypt.scalarMultipleX25519(ephemeral.privateKey, peerIdentity);
                const dh3 = moCrypt.scalarMultipleX25519(ephemeral.privateKey, signedPreKey);
                const dh4 = moCrypt.scalarMultipleX25519(ephemeral.privateKey, fromBase64(peerKey.OneTimePreKeyPublicKey));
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
                        identityPublicKey: toBase64(myKey.identity.publicKey),
                        ephemeralPublicKey: toBase64(ephemeral.publicKey),
                        ratchetDhPublicKey: toBase64(ratchetKeyPair.publicKey),
                        signedPreKeyId: peerKey.SignedPreKeyId,
                        oneTimePreKeyId: peerKey.OneTimePreKeyId,
                        message
                    })
                };
            },
        // todo move mySessionId to myKey.sessionId
        respondToSession: async (envelopeJson, myKey, mySessionId) =>
        {
            const envelope = typeof envelopeJson === 'string' ? JSON.parse(envelopeJson) : envelopeJson;
            console.log('respondToSession, envelope:', envelope);
            if (envelope.type !== 'x3dh-init')
                throw new Error('Unsupported E2E envelope');

            const initiatorIdentity = fromBase64(envelope.identityPublicKey);
            const ephemeralPublicKey = fromBase64(envelope.ephemeralPublicKey);
            const initiatorRatchetPublicKey = fromBase64(envelope.ratchetDhPublicKey);

            const dh1 = moCrypt.scalarMultipleX25519(myKey.signedPreKey.privateKey, initiatorIdentity);
            const dh2 = moCrypt.scalarMultipleX25519(myKey.identity.privateKey, ephemeralPublicKey);
            const dh3 = moCrypt.scalarMultipleX25519(myKey.signedPreKey.privateKey, ephemeralPublicKey);
            const dhs = [dh1, dh2, dh3];

            if (envelope.oneTimePreKeyId)
            {
                const oneTimePreKey = myKey.oneTimePreKeys.find((preKey) => preKey.id === envelope.oneTimePreKeyId);

                if (!oneTimePreKey)
                    throw new Error('One-time prekey private key unavailable');

                dhs.push(moCrypt.scalarMultipleX25519(oneTimePreKey.privateKey, ephemeralPublicKey));
            }

            const root = await deriveSharedSecret(dhs);
            const ratchet = await createDhFromRoot(
                root,
                mySessionId,
                envelope.senderId,
                myKey.signedPreKey,
                initiatorRatchetPublicKey);
            const plaintext = await ratchet.decrypt(envelope.message);
            ratchet.rotateForSend();

            return { ratchet, plaintext, peerId: envelope.senderId };
        },
        verify: async (keys) =>
        {
            for (const key of keys)
            {
                const identityKey = fromBase64(key.IdentityPublicKey);
                const signedPreKey = fromBase64(key.SignedPreKeyPublicKey);
                const signature = fromBase64(key.SignedPreKeySignature);

                if (!moCrypt.verifyEd25519Signature(signature, signedPreKey, identityKey))
                    return false;
            }

            return true;
        }
    }

})();
