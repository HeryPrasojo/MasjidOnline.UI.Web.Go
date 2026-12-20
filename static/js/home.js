(() =>
{
    if (document.readyState == 'loading')
        document.addEventListener("DOMContentLoaded", onDOMContentLoaded);
    else
        onDOMContentLoaded();

    document.addEventListener('moLayoutChanged', onDOMContentLoaded);

    document.addEventListener('hub.testSendText', (ev) =>
    {
        console.log(ev.detail);
    });

    function onDOMContentLoaded()
    {
        const pageForm = document.getElementById('testForm');
        const chatList = document.getElementById('chatList');
        const getUserListButton = document.getElementById('getUserListButton');
        const sendTextButton = document.getElementById('sendTextButton');

        getUserListButton.addEventListener('click', getUserList);
        sendTextButton.addEventListener('click', sendText);

        var otherUserId;

        async function getUserList()
        {
            const userIds = await moHub.sendTestUserList({
            });
            console.log(userIds);
            otherUserId = userIds[0];
        }

        async function sendText()
        {
            const text = Math.random();
            const request = { userId: otherUserId, text: text.toString() };
            console.log(request);
            await moHub.sendTestSendText(request);
        }
    }

})();
