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
        const myKey = await moDb.getE2e(0);
        console.log('myKey:', myKey);
        const peers = [];

        getUserListButton.addEventListener('click', getUserList);
        sendTextButton.addEventListener('click', sendText);

        document.addEventListener(
            'hub.testSendFirstText',
            async (ev) =>
            {
                console.log('hub.testSendFirstText callback, detail:', ev.detail);

                const envelope = JSON.parse(ev.detail);

                const session = await moE2e.respondToSession(envelope, myKey, String(sessionId));
                let text = session.plaintext;

                let p = {
                    key: {
                        SessionId: Number(session.peerId),
                    },
                    ratchet: session.ratchet,
                };
                peers.push(p);

                const li = document.createElement('li');
                li.textContent = text;
                chatList.appendChild(li);
            });

        document.addEventListener(
            'hub.testSendText',
            async (ev) =>
            {
                console.log('hub.testSendText callback, detail:', ev.detail);

                const envelope = JSON.parse(ev.detail);

                const p = peers.find((p) => p.key.SessionId === envelope.sessionId);

                let text = await p.ratchet.decrypt(envelope.message);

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

            const firstTextRequests = [];
            const textRequests = [];

            for (const peer of peers)
            {
                if (!peer.ratchet)
                {
                    const session = await moE2e.initiateSession(
                        String(peer.key.SessionId),
                        String(sessionId),
                        text,
                        peer.key,
                        myKey);

                    peer.ratchet = session.ratchet;
                    let envelope = session.envelope;

                    const request = { sessionId: peer.key.SessionId, text: JSON.stringify(envelope) };
                    console.log('sendFirstText, request:', request);
                    firstTextRequests.push(request);
                }
                else
                {
                    const message = await peer.ratchet.encrypt(text);
                    let envelope = JSON.stringify({ sessionId, message });

                    const request = { sessionId: peer.key.SessionId, text: envelope };
                    console.log('sendText, request:', request);
                    textRequests.push(request);
                }
            }

            if (firstTextRequests.length > 0)
                await moHub.sendTestSendFirstText({ sessions: firstTextRequests });

            if (textRequests.length > 0)
                await moHub.sendTestSendText({ sessions: textRequests });

            textInput.value = '';
            textInput.focus();
        }
    }

})();
