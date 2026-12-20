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
        const e2ePassphraseInput = document.getElementById('e2ePassphraseInput');

        getUserListButton.addEventListener('click', getUserList);
        sendTextButton.addEventListener('click', sendText);

        async function getUserList()
        {
            const userIds = await moHub.sendTestUserList();

            otherUserId = userIds[0];

            if (!otherUserId)
            {
                alert('Get a user from the user list first.');
                return;
            }

            // 256 bits (32 bytes)
            const passphrase = e2ePassphraseInput.value;

            const currentUserId = String(ownUserId || 'self');
            const peerUserId = String(otherUserId);
            const ids = [currentUserId, peerUserId].sort();

            // 256 bits (32 bytes)
            const conversationId = ids.join(':');
            const role = ids[0] === currentUserId ? 'a' : 'b';

            // 128 bit (16 bytes)
            const senderId = ownUserId;

            // 128 bit (16 bytes)
            const receiverId = otherUserId;

            ratchet = await moDoubleRatchet.create(passphrase, conversationId, senderId, receiverId);
        }

        async function sendText()
        {
            const text = textInput.value;
            if (!ratchet)
            {
                alert('Initialize encryption first.');
                return;
            }

            const encrypted = await ratchet.encrypt(text.toString());
            const request = { userId: otherUserId, text: encrypted };
            console.log('sendText, request:', request);
            await moHub.sendTestSendText(request);
            textInput.value = '';
        }

    }

    async function decryptAndAppend(value)
    {
        if (!ratchet)
            return;

        try
        {
            const payload = typeof value === 'object' ? value.text : value;
            console.log('payload:', payload);
            console.log('value:', value);

            const text = await ratchet.decrypt(payload);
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
