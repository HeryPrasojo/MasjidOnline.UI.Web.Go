(async () =>
{
    await moDb.open();

    if (document.readyState == 'loading')
        document.addEventListener("DOMContentLoaded", onDOMContentLoaded);
    else
        onDOMContentLoaded();

    document.addEventListener('moLayoutChanged', onDOMContentLoaded);

    async function onDOMContentLoaded()
    {
        const chatList = document.getElementById('chatList');

        const pageForm = document.getElementById('testForm');
        const textInput = document.getElementById('textInput');
        const getUserListButton = document.getElementById('getUserListButton');
        const sendTextButton = document.getElementById('sendTextButton');

        const sessionId = await moDb.getSettingSessionId();
        console.log('sessionId:', sessionId);
        const storedKey = await moDb.getE2e(0);
        console.log('storedKey:', storedKey);
        const myKey = await moE2e.importStoredKeys(storedKey);
        if (myKey !== storedKey)
            await moDb.setE2e(0, myKey);
        console.log('myKey:', myKey);
        const peers = [];

        getUserListButton.addEventListener('click', getUserList);
        sendTextButton.addEventListener('click', sendText);

        document.addEventListener(
            'hub.testSendText',
            async (ev) =>
            {
                console.log('hub.testSendText callback, detail:', ev.detail);

                let value = ev.detail;

                const payload = typeof value === 'object' ? value.text : value;
                console.log('payload:', payload);
                console.log('value:', value);
                const envelope = JSON.parse(payload);
                let text;

                if (envelope.type === 'x3dh-init')
                {
                    const session = await moE2e.respondToSession(envelope, myKey, String(sessionId));
                    text = session.plaintext;

                    let p = {
                        key: {
                            SessionId: Number(session.peerId),
                        },
                        ratchet: session.ratchet,
                    };

                    peers.push(p);
                }
                else if (envelope.type === 'ratchet')
                {
                    const p = peers.find((p) => p.key.SessionId === envelope.sessionId);

                    text = await p.ratchet.decrypt(envelope.message);
                }
                else
                {
                    throw new Error('Unsupported E2E envelope');
                }

                const li = document.createElement('li');
                li.textContent = text;
                chatList.appendChild(li);
            });

        async function getUserList()
        {
            const peerSessionIds = await moHub.sendTestUserList();

            const peerPublicKeys = await moHub.sendSessionSessionGetPublicKey({ SessionIds: peerSessionIds });

            if (!moE2e.verify(peerPublicKeys))
                console.log('Peer public keys verification failed');

            let p = peerPublicKeys.map((key) => ({
                key,
                ratchet: null,
            }));

            peers.push(...p);
        }

        async function sendText()
        {
            const text = textInput.value;

            const requests = [];

            for (const peer of peers)
            {
                if (!peer.ratchet)
                {
                    let envelope;

                    const session = await moE2e.initiateSession(
                        String(peer.key.SessionId),
                        String(sessionId),
                        text,
                        peer.key,
                        myKey);

                    peer.ratchet = session.ratchet;
                    envelope = session.envelope;

                    const request = { sessionId: peer.key.SessionId, text: envelope };
                    console.log('sendText, request:', request);
                    requests.push(request);
                }
                else
                {
                    let envelope;

                    const message = await peer.ratchet.encrypt(text);
                    envelope = JSON.stringify({ type: 'ratchet', sessionId, message });

                    const request = { sessionId: peer.key.SessionId, text: envelope };
                    console.log('sendText, request:', request);
                    requests.push(request);
                }
            }

            await moHub.sendTestSendText({ sessions: requests });

            textInput.value = '';
            textInput.focus();
        }

    }

})();
