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
        const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
        return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
    }

    async function deriveRoot(passphrase, conversationId)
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
                salt: encoder.encode('masjidonline-e2e:' + conversationId),
                iterations: 210000
            },
            key,
            256);

        return new Uint8Array(bits);
    }

    async function create(passphrase, conversationId, role)
    {
        const root = await deriveRoot(passphrase, conversationId);
        const chains = {};
        const sendDirection = role === 'a' ? 'a->b' : 'b->a';
        const receiveDirection = role === 'a' ? 'b->a' : 'a->b';

        chains.send = {
            chainKey: await hmac(root, 'chain:' + sendDirection),
            counter: 0
        };
        chains.receive = {
            chainKey: await hmac(root, 'chain:' + receiveDirection),
            counter: 0
        };

        return {
            chains,
            skipped: new Map(),

            async encrypt(plaintext)
            {
                const state = chains.send;
                const counter = state.counter;
                const messageKey = await hmac(state.chainKey, 'message:' + counter);
                state.chainKey = await hmac(state.chainKey, 'chain:' + counter);
                state.counter++;

                const aesKey = await crypto.subtle.importKey('raw', messageKey, 'AES-GCM', false, ['encrypt']);
                const iv = crypto.getRandomValues(new Uint8Array(12));
                const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
                    { name: 'AES-GCM', iv: iv, additionalData: encoder.encode('mo-e2e:' + counter) },
                    aesKey,
                    encoder.encode(plaintext)));

                return JSON.stringify({
                    v: 1,
                    c: counter,
                    iv: toBase64(iv),
                    ct: toBase64(ciphertext)
                });
            },

            async decrypt(payload)
            {
                const packet = JSON.parse(payload);
                if (packet.v !== 1)
                    throw new Error('Unsupported encryption envelope');

                const counter = packet.c;
                const skippedKey = `receive:${counter}`;
                let messageKey = this.skipped.get(skippedKey);

                if (!messageKey)
                {
                    const state = chains.receive;
                    if (counter < state.counter)
                        throw new Error('Message key already consumed');

                    while (state.counter < counter)
                    {
                        const skippedMessageKey = await hmac(state.chainKey, 'message:' + state.counter);
                        this.skipped.set(`receive:${state.counter}`, skippedMessageKey);
                        state.chainKey = await hmac(state.chainKey, 'chain:' + state.counter);
                        state.counter++;
                    }

                    messageKey = await hmac(state.chainKey, 'message:' + state.counter);
                    state.chainKey = await hmac(state.chainKey, 'chain:' + state.counter);
                    state.counter++;
                }
                else
                {
                    this.skipped.delete(skippedKey);
                }

                const aesKey = await crypto.subtle.importKey('raw', messageKey, 'AES-GCM', false, ['decrypt']);
                const plaintext = await crypto.subtle.decrypt(
                    { name: 'AES-GCM', iv: fromBase64(packet.iv), additionalData: encoder.encode('mo-e2e:' + counter) },
                    aesKey,
                    fromBase64(packet.ct));

                return decoder.decode(plaintext);
            }
        };
    }

    return { create };
})();
