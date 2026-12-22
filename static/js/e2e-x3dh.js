const moX3DH = (() =>
{
    const sodiumUrl = 'https://cdn.jsdelivr.net/npm/libsodium-wrappers@0.7.15/+esm';
    let sodiumPromise;

    async function getSodium()
    {
        if (!sodiumPromise)
        {
            sodiumPromise = (async () =>
            {
                const module = await import(sodiumUrl);
                const sodium = module.default || module;
                await sodium.ready;
                return sodium;
            })();
        }

        return await sodiumPromise;
    }

    const objectStoreName = 'k';

    function openDatabase()
    {
        return new Promise((resolve, reject) =>
        {
            const request = indexedDB.open('moE2e', 1);

            request.onupgradeneeded = () =>
            {
                request.result.createObjectStore(objectStoreName);
            };

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result);
        });
    }

    async function getStoredKeys()
    {
        const database = await openDatabase();

        return await new Promise((resolve, reject) =>
        {
            const request = database.transaction(objectStoreName)
                .objectStore(objectStoreName)
                .get('bundle');

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result || null);
        });
    }

    async function storeKeys(keys)
    {
        const database = await openDatabase();

        await new Promise((resolve, reject) =>
        {
            const transaction = database.transaction(objectStoreName, 'readwrite');

            transaction.objectStore(objectStoreName)
                .put(keys, 'bundle');

            transaction.oncomplete = () => resolve();
            transaction.onerror = () => reject(transaction.error);
        });
    }

    function toBase64(sodium, bytes)
    {
        return sodium.to_base64(bytes, sodium.base64_variants.ORIGINAL);
    }

    function fromBase64(sodium, value)
    {
        return sodium.from_base64(value, sodium.base64_variants.ORIGINAL);
    }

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

    async function deriveSharedSecret(sodium, dhs)
    {
        const context = new TextEncoder()
            .encode('moX3dh');

        const input = concatBytes(context, ...dhs);

        return sodium.crypto_generichash(32, input);
    }

    async function createBundle()
    {
        const sodium = await getSodium();
        const identity = sodium.crypto_box_keypair();
        const signing = sodium.crypto_sign_keypair();
        const signedPreKey = sodium.crypto_box_keypair();
        const signedPreKeySignature = sodium.crypto_sign_detached(signedPreKey.publicKey, signing.privateKey);

        const oneTimePreKeys = [];

        for (let i = 0; i < 10; i++)
        {
            const keyPair = sodium.crypto_box_keypair();
            oneTimePreKeys.push({
                keyPair,
                keyId: crypto.randomUUID()
            });
        }

        const privateKeys = {
            userId: moStorage.getUserId(),
            identity,
            signing,
            signedPreKey,
            oneTimePreKeys: oneTimePreKeys.map((preKey) => ({
                keyId: preKey.keyId,
                keyPair: preKey.keyPair
            }))
        };

        await storeKeys(privateKeys);

        return {
            publicBundle: {
                X25519PublicKey: toBase64(sodium, identity.publicKey),
                Ed25519PublicKey: toBase64(sodium, signing.publicKey),
                SignedPreKey: {
                    Id: 1,
                    PublicKey: toBase64(sodium, signedPreKey.publicKey),
                    Signature: toBase64(sodium, signedPreKeySignature)
                },
                OneTimePreKeys: oneTimePreKeys.map((preKey, index) => ({
                    Id: index + 1,
                    KeyId: preKey.keyId,
                    PublicKey: toBase64(sodium, preKey.keyPair.publicKey)
                }))
            },
            privateKeys
        };
    }

    async function uploadBundle()
    {
        let stored = await getStoredKeys();

        if (!stored)
            await createBundle();

        stored = await getStoredKeys();

        if (!stored.userId)
        {
            stored.userId = moStorage.getUserId();
            await storeKeys(stored);
        }

        const sodium = await getSodium();
        const signedPreKeySignature = sodium.crypto_sign_detached(stored.signedPreKey.publicKey, stored.signing.privateKey);

        const request = {
            X25519PublicKey: toBase64(sodium, stored.identity.publicKey),
            Ed25519PublicKey: toBase64(sodium, stored.signing.publicKey),
            SignedPreKey: {
                Id: 1,
                PublicKey: toBase64(sodium, stored.signedPreKey.publicKey),
                Signature: toBase64(sodium, signedPreKeySignature)
            },
            OneTimePreKeys: stored.oneTimePreKeys.map((preKey, index) => ({
                Id: index + 1,
                KeyId: preKey.keyId,
                PublicKey: toBase64(sodium, preKey.keyPair.publicKey)
            }))
        };

        return await moFetch.fetchApiJson('e2e/bundle/upload', { body: request });
    }

    async function fetchBundle(userId)
    {
        const response = await moFetch.fetchApiJson('e2e/bundle/fetch', {
            body: { UserId: Number(userId) }
        });

        if (response.ResultCode)
            return response;

        const sodium = await getSodium();
        const identityKey = fromBase64(sodium, response.Data.IdentityEd25519PublicKey);
        const signedPreKey = fromBase64(sodium, response.Data.SignedPreKeyPublicKey);
        const signature = fromBase64(sodium, response.Data.SignedPreKeySignature);

        if (!sodium.crypto_sign_verify_detached(signature, signedPreKey, identityKey))
            throw new Error('Invalid signed prekey');

        return response;
    }

    async function initiateSession(peerId, ownId, plaintext)
    {
        const sodium = await getSodium();
        const stored = await getStoredKeys();

        if (!stored)
            throw new Error('Upload an E2E key bundle before starting a session');

        const bundle = await fetchBundle(peerId);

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

    async function respondToSession(envelopeJson)
    {
        const envelope = typeof envelopeJson === 'string' ? JSON.parse(envelopeJson) : envelopeJson;

        if (envelope.type !== 'x3dh-init')
            throw new Error('Unsupported E2E envelope');

        const sodium = await getSodium();
        const stored = await getStoredKeys();

        if (!stored)
            throw new Error('E2E key bundle is missing');

        const initiatorIdentity = fromBase64(sodium, envelope.identityPublicKey);
        const ephemeralPublicKey = fromBase64(sodium, envelope.ephemeralPublicKey);
        const initiatorRatchetPublicKey = fromBase64(sodium, envelope.ratchetDhPublicKey);

        const dh1 = sodium.crypto_scalarmult(stored.signedPreKey.privateKey, initiatorIdentity);
        const dh2 = sodium.crypto_scalarmult(stored.identity.privateKey, ephemeralPublicKey);
        const dh3 = sodium.crypto_scalarmult(stored.signedPreKey.privateKey, ephemeralPublicKey);
        const dhs = [dh1, dh2, dh3];

        if (envelope.oneTimePreKeyId)
        {
            const oneTimePreKey = stored.oneTimePreKeys.find((preKey) => preKey.keyId === envelope.oneTimePreKeyId);

            if (!oneTimePreKey)
                throw new Error('One-time prekey private key unavailable');

            dhs.push(sodium.crypto_scalarmult(oneTimePreKey.keyPair.privateKey, ephemeralPublicKey));
        }

        const root = await deriveSharedSecret(sodium, dhs);
        const ownId = String(stored.userId || moStorage.getUserId());
        const ratchet = await moDoubleRatchet.createDhFromRoot(
            root,
            sodium,
            ownId,
            String(envelope.senderId),
            stored.signedPreKey,
            initiatorRatchetPublicKey);
        const plaintext = await ratchet.decrypt(envelope.message);
        ratchet.rotateForSend();

        return { ratchet, plaintext, peerId: envelope.senderId };
    }

    return {
        createBundle,
        fetchBundle,
        getStoredKeys,
        initiateSession,
        respondToSession,
        uploadBundle
    };
})();
