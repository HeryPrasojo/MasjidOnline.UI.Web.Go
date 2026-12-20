(() =>
{
    if (document.readyState == 'loading')
        document.addEventListener("DOMContentLoaded", onDOMContentLoaded);
    else
        onDOMContentLoaded();

    document.addEventListener('moLayoutChanged', onDOMContentLoaded);

    var chatList;
    document.addEventListener('hub.testSendText', (ev) =>
    {
        console.log('hub.testSendText callback, detail:', ev.detail);
        const li = document.createElement('li');
        li.innerHTML = ev.detail;
        chatList.appendChild(li);
    });

    function onDOMContentLoaded()
    {
        chatList = document.getElementById('chatList');

        const pageForm = document.getElementById('testForm');
        const textInput = document.getElementById('textInput');
        const getUserListButton = document.getElementById('getUserListButton');
        const sendTextButton = document.getElementById('sendTextButton');

        getUserListButton.addEventListener('click', getUserList);
        sendTextButton.addEventListener('click', sendText);

        var otherUserId;

        async function getUserList()
        {
            const userIds = await moHub.sendTestUserList();
            console.log('getUserList, ids:', userIds);
            otherUserId = userIds[0];
        }

        async function sendText()
        {
            const text = textInput.value;


            const request = { userId: otherUserId, text: text.toString() };
            console.log('sendText, request:', request);
            await moHub.sendTestSendText(request);
            textInput.value = '';
        }
    }

})();
