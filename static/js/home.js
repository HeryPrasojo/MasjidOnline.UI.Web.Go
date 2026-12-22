(() =>
{
    if (document.readyState == 'loading')
        document.addEventListener("DOMContentLoaded", onDOMContentLoaded);
    else
        onDOMContentLoaded();

    document.addEventListener('moLayoutChanged', onDOMContentLoaded);

    var chatList;
    var ratchet;
    var otherUserId;

    const ownUserId = moStorage.getUserId();

    document.addEventListener('hub.testSendText', (ev) =>
    {
        console.log('hub.testSendText callback, detail:', ev.detail);

        decryptAndAppend(ev.detail);
    });

    function onDOMContentLoaded()
    {
        chatList = document.getElementById('chatList');

        const pageForm = document.getElementById('testForm');
        const textInput = document.getElementById('textInput');
        const getUserListButton = document.getElementById('getUserListButton');
        const sendTextButton = document.getElementById('sendTextButton');
        const uploadE2eBundleButton = document.getElementById('uploadE2eBundleButton');
        const fetchE2eBundleButton = document.getElementById('fetchE2eBundleButton');

        getUserListButton.addEventListener('click', getUserList);
        sendTextButton.addEventListener('click', sendText);
        uploadE2eBundleButton.addEventListener('click', uploadE2eBundle);
        fetchE2eBundleButton.addEventListener('click', fetchE2eBundle);

        async function uploadE2eBundle()
        {
            const response = await moX3DH.uploadBundle();

            if (response.ResultCode)
                alert(response.ResultMessage || 'E2E bundle upload failed.');
        }

        async function fetchE2eBundle()
        {
            if (!otherUserId)
            {
                alert('Get a user from the user list first.');
                return;
            }

            await moX3DH.fetchBundle(otherUserId);
        }

        async function getUserList()
        {
            const userIds = await moHub.sendTestUserList();

            otherUserId = userIds[0];

            if (!otherUserId)
            {
                alert('Get a user from the user list first.');
                return;
            }
        }

        async function sendText()
        {
            const text = textInput.value;
            if (!otherUserId)
            {
                alert('Get a user from the user list first.');
                return;
            }

            let envelope;

            if (!ratchet)
            {
                const session = await moX3DH.initiateSession(otherUserId, ownUserId, text.toString());
                ratchet = session.ratchet;
                envelope = session.envelope;
            }
            else
            {
                const message = await ratchet.encrypt(text.toString());
                envelope = JSON.stringify({ type: 'ratchet', message });
            }

            const request = { userId: otherUserId, text: envelope };
            console.log('sendText, request:', request);
            await moHub.sendTestSendText(request);
            textInput.value = '';
        }

    }

    async function decryptAndAppend(value)
    {
        try
        {
            const payload = typeof value === 'object' ? value.text : value;
            console.log('payload:', payload);
            console.log('value:', value);
            const envelope = JSON.parse(payload);
            let text;

            if (envelope.type === 'x3dh-init')
            {
                const session = await moX3DH.respondToSession(envelope);
                ratchet = session.ratchet;
                otherUserId = session.peerId;
                text = session.plaintext;
            }
            else if (envelope.type === 'ratchet')
            {
                if (!ratchet)
                    throw new Error('Receive session not initialized');

                text = await ratchet.decrypt(envelope.message);
            }
            else
            {
                throw new Error('Unsupported E2E envelope');
            }

            const li = document.createElement('li');
            li.textContent = text;
            chatList.appendChild(li);
        }
        catch (error)
        {
            let packetCounter;
            try
            {
                packetCounter = JSON.parse(typeof value === 'object' ? value.text : value).c;
            }
            catch
            {
            }

            console.error(
                'E2E decrypt failed:',
                error,
                'packet counter:',
                packetCounter,
                'own/peer:',
                ownUserId,
                otherUserId);
            alert('E2E decrypt failed. Check that both users selected each other, use the same passphrase, and initialize/reinitialize together.');
        }
    }

})();
