(() =>
{
    if (document.readyState == 'loading')
        document.addEventListener('DOMContentLoaded', initialize);
    else
        initialize();

    document.addEventListener('moLayoutChanged', initialize);

    function initialize()
    {
        const chatList = mo.getElementById('chatList');
        const chatTemplate = chatList.querySelector('.chatItem.template');
        const pageMessage = mo.getElementById('pageMessage');

        const messageColor = pageMessage.style.color;

        if (moHub.isStarted)
            loadChat();
        else
            document.addEventListener('hub.started', loadChat, { once: true });


        var lastChatId = 0;

        async function loadChat()
        {
            try
            {
                pageMessage.textContent = moLocale.get(['Loading...']);
                pageMessage.style.color = messageColor;
                pageMessage.classList.add('loading');

                chatList.replaceChildren();

                const json = await moHub.sendChatTable({ LastId: lastChatId });

                if (json.ResultCode)
                {
                    showError(json.ResultMessage);

                    return;
                }

                const data = json.Data;

                for (const record of data.Records)
                {
                    const chatItem = chatTemplate.cloneNode(true);

                    chatItem.classList.remove('template');

                    const idElement = chatItem.querySelector('.chatId');
                    const typeElement = chatItem.querySelector('.chatType');
                    const nameElement = chatItem.querySelector('.chatName');
                    const lastUpdateElement = chatItem.querySelector('.chatLastUpdate');
                    const newFlagElement = chatItem.querySelector('.chatNewFlag');

                    idElement.textContent = record.Id;
                    typeElement.textContent = record.Type;
                    nameElement.textContent = record.Name;
                    lastUpdateElement.textContent = record.LastUpdate;
                    newFlagElement.textContent = record.NewFlag;

                    chatList.append(chatItem);
                }

                pageMessage.textContent = '\u00A0';
                pageMessage.classList.remove('loading');
            }
            catch (error)
            {
                showError(error.message);
            }

            function showError(text)
            {
                pageMessage.textContent = text;
                pageMessage.style.color = 'red';
                pageMessage.classList.remove('loading');
            }
        }
    }
})();
