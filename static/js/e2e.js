const moE2e = (() =>
{
    let sodium;

    importSodium();

    async function createKeys()
    {
        await importSodium();

        const identity = sodium.crypto_box_keypair();
        const signing = sodium.crypto_sign_keypair();
        const signedPreKey = sodium.crypto_box_keypair();

        const oneTimePreKeys = [];

        for (let i = 0; i < 32; i++)
        {
            const keyPair = sodium.crypto_box_keypair();
            oneTimePreKeys.push({
                keyPair,
                id: i + 1,
            });
        }

        return {
            identity,
            signing,
            signedPreKey,
            oneTimePreKeys: oneTimePreKeys.map((preKey) => ({
                id: preKey.id,
                keyPair: preKey.keyPair
            }))
        };
    };

    function extractPublic(keys)
    {
        const signedPreKeySignature = sodium.crypto_sign_detached(keys.signedPreKey.publicKey, keys.signing.privateKey);

        return {
            x25519PublicKey: toBase64(keys.identity.publicKey),
            ed25519PublicKey: toBase64(keys.signing.publicKey),
            signedPreKey: {
                id: 1,
                publicKey: toBase64(keys.signedPreKey.publicKey),
                signature: toBase64(signedPreKeySignature)
            },
            oneTimePreKeys: keys.oneTimePreKeys.map((preKey) => ({
                id: preKey.id,
                publicKey: toBase64(preKey.keyPair.publicKey)
            }))
        };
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
        createKeys,
        extractPublic
    }

})();
