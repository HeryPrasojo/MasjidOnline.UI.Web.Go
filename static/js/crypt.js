var moCrypt;

var moCryptReady = (async () =>
{
    const module = await import('https://cdn.jsdelivr.net/npm/libsodium-wrappers@0.9.0/+esm');

    const sodium = module.default || module;

    await sodium.ready;

    moCrypt = {
        decrypt: (algorithm, key, data) =>
        {
            return crypto.subtle.decrypt(algorithm, key, data);
        },
        encrypt: (algorithm, key, data) =>
        {
            return crypto.subtle.encrypt(algorithm, key, data);
        },
        generateEd25519: async () =>
        {
            return await crypto.subtle.generateKey(
                { name: 'Ed25519' },
                true,
                ['sign', 'verify']);
        },
        generateX25519: async () =>
        {
            return await crypto.subtle.generateKey(
                { name: 'X25519' },
                true,
                ['deriveBits']);
        },
        hashBLAKE2b: (size, bytes) =>
        {
            return sodium.crypto_generichash(size, bytes);
        },
        importDecryptKey: (keyData) =>
        {
            return crypto.subtle.importKey('raw', keyData, 'AES-GCM', false, ['decrypt']);
        },
        importEncryptKey: (keyData) =>
        {
            return crypto.subtle.importKey('raw', keyData, 'AES-GCM', false, ['encrypt']);
        },
        importSignKey: (keyData) =>
        {
            return crypto.subtle.importKey(
                'raw', keyData,
                {
                    name: 'HMAC',
                    hash: 'SHA-256'
                },
                false,
                ['sign']);
        },
        random: (array) =>
        {
            return crypto.getRandomValues(array);
        },
        scalarMultipleX25519: async (privateKey, publicKey) =>
        {
            const importedPublicKey = await crypto.subtle.importKey(
                'raw',
                publicKey,
                { name: 'X25519' },
                false,
                []);

            return new Uint8Array(await crypto.subtle.deriveBits(
                { name: 'X25519', public: importedPublicKey },
                privateKey,
                256));
        },
        signHMAC: (key, data) =>
        {
            return crypto.subtle.sign('HMAC', key, data);
        },
        signEd25519: async (message, privateKey) =>
        {
            return new Uint8Array(await crypto.subtle.sign(
                { name: 'Ed25519' },
                privateKey,
                message));
        },
        verifyEd25519Signature: async (signature, message, publicKey) =>
        {
            const key = await crypto.subtle.importKey(
                'raw',
                publicKey,
                { name: 'Ed25519' },
                false,
                ['verify']);

            return await crypto.subtle.verify(
                { name: 'Ed25519' },
                key,
                signature,
                message);
        }
    };

    return moCrypt;
})();
