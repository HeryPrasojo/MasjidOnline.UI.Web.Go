const moCrypt = {
    decryptAESGCM: (key, iv, data, additionalData) =>
    {
        return crypto.subtle.decrypt(
            {
                name: 'AES-GCM',
                iv: iv,
                additionalData: additionalData
            },
            key,
            data);
    },
    derivePbkdf2: async (password, salt, iterations, length) =>
    {
        const key = await crypto.subtle.importKey(
            'raw',
            new TextEncoder().encode(password),
            'PBKDF2',
            false,
            ['deriveBits']);

        return new Uint8Array(await crypto.subtle.deriveBits(
            {
                name: 'PBKDF2',
                hash: 'SHA-256',
                salt: salt,
                iterations: iterations
            },
            key,
            length * 8));
    },
    encryptAESGCM: (key, iv, data, additionalData) =>
    {
        return crypto.subtle.encrypt(
            {
                name: 'AES-GCM',
                iv: iv,
                additionalData: additionalData
            },
            key,
            data);
    },
    exportRawKey: async (key) =>
    {
        return new Uint8Array(await crypto.subtle.exportKey('raw', key));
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
    hashSha256: async (bytes) =>
    {
        return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    },
    hashSha512: async (bytes) =>
    {
        return new Uint8Array(await crypto.subtle.digest('SHA-512', bytes));
    },
    importDecryptKey: (keyData) =>
    {
        return crypto.subtle.importKey('raw', keyData, 'AES-GCM', false, ['decrypt']);
    },
    importEncryptKey: (keyData) =>
    {
        return crypto.subtle.importKey('raw', keyData, 'AES-GCM', false, ['encrypt']);
    },
    importKey: (format, keyData, algorithm, extractable, usages) =>
    {
        return crypto.subtle.importKey(format, keyData, algorithm, extractable, usages);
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

const moCryptReady = Promise.resolve(moCrypt);
