var moCrypt;

(async () =>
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
        generateEd25519: () =>
        {
            return sodium.crypto_sign_keypair();
        },
        generateX25519: () =>
        {
            return sodium.crypto_box_keypair();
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
        scalarMultipleX25519: (privateKey, publicKey) =>
        {
            return sodium.crypto_scalarmult(privateKey, publicKey);
        },
        signHMAC: (key, data) =>
        {
            return crypto.subtle.sign('HMAC', key, data);
        },
        signEd25519: (message, privateKey) =>
        {
            return sodium.crypto_sign_detached(message, privateKey);
        },
        verifyEd25519Signature: (signature, message, publicKey) =>
        {
            return sodium.crypto_sign_verify_detached(signature, message, publicKey);
        }
    };

})();
