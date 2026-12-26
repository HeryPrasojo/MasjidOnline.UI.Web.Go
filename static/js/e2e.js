const moE2e = (() =>
{
    let sodium;

    importSodium();

    async function verify(userId)
    {

        const sodium = await getSodium();
        const identityKey = fromBase64(sodium, response.Data.IdentityEd25519PublicKey);
        const signedPreKey = fromBase64(sodium, response.Data.SignedPreKeyPublicKey);
        const signature = fromBase64(sodium, response.Data.SignedPreKeySignature);

        if (!sodium.crypto_sign_verify_detached(signature, signedPreKey, identityKey))
            throw new Error('Invalid signed prekey');

        return response;
    }

    async function initiateSession(peerId, ownId, plaintext, bundle)
    {
        const sodium = await getSodium();
        const stored = await getStoredKeys();

        if (!stored)
            throw new Error('Upload an E2E key bundle before starting a session');

        if (bundle.ResultCode)
            throw new Error(bundle.ResultMessage || 'Peer key bundle unavailable');

        const responderIdentity = fromBase64(sodium, bundle.Data.IdentityX25519PublicKey);
        const signedPreKey = fromBase64(sodium, bundle.Data.SignedPreKeyPublicKey);
        const ephemeral = sodium.crypto_box_keypair();
        const ratchetKeyPair = sodium.crypto_box_keypair();

        const dh1 = sodium.crypto_scalarmult(stored.identity.privateKey, signedPreKey);
        const dh2 = sodium.crypto_scalarmult(ephemeral.privateKey, responderIdentity);
        const dh3 = sodium.crypto_scalarmult(ephemeral.privateKey, signedPreKey);
        const dhs = [dh1, dh2, dh3];

        if (bundle.Data.OneTimePreKey)
        {
            dhs.push(sodium.crypto_scalarmult(
                ephemeral.privateKey,
                fromBase64(sodium, bundle.Data.OneTimePreKey.PublicKey)));
        }

        const root = await deriveSharedSecret(sodium, dhs);
        const ratchet = await moDoubleRatchet.createDhFromRoot(
            root,
            sodium,
            String(ownId),
            String(peerId),
            ratchetKeyPair,
            signedPreKey);
        const message = await ratchet.encrypt(plaintext);

        return {
            ratchet,
            envelope: JSON.stringify({
                type: 'x3dh-init',
                senderId: String(ownId),
                identityPublicKey: toBase64(sodium, stored.identity.publicKey),
                ephemeralPublicKey: toBase64(sodium, ephemeral.publicKey),
                ratchetDhPublicKey: toBase64(sodium, ratchetKeyPair.publicKey),
                signedPreKeyId: bundle.Data.SignedPreKeyId,
                oneTimePreKeyId: bundle.Data.OneTimePreKey?.KeyId || null,
                message
            })
        };
    }

    function createSignedPreKey()
    {
        // x25519
        return sodium.crypto_box_keypair();
    }

    async function importSodium()
    {
        if (sodium) return;


        const module = await import('https://cdn.jsdelivr.net/npm/libsodium-wrappers@0.9.0/+esm');

        sodium = module.default || module;

        await sodium.ready;

        return sodium;
    }

    function toBase64(bytes)
    {
        return sodium.to_base64(bytes, sodium.base64_variants.ORIGINAL);
    }

    return {
        createKeys: async () =>
        {
            await importSodium();

            // ed25519
            const signing = sodium.crypto_sign_keypair();

            const signedPreKey = createSignedPreKey();

            const oneTimePreKeys = [];
            for (let i = 0; i < 32; i++)
            {
                // x25519
                const keyPair = sodium.crypto_box_keypair();

                oneTimePreKeys.push({
                    id: i + 1,
                    privateKey: keyPair.privateKey,
                    publicKey: keyPair.publicKey,
                });
            }

            return {
                // x25519
                identity: sodium.crypto_box_keypair(),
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
            const signedPreKeySignature = sodium.crypto_sign_detached(key.signedPreKey.publicKey, key.signing.privateKey);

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
        }
    }

})();
