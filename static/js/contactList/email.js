(() =>
{
    const params = new URLSearchParams(window.location.search);

    const pageId = parseInt(params.get('i'), 10);

    const contactListId = parseInt(params.get('cli'), 10);

    if (document.readyState == 'loading')
        document.addEventListener('DOMContentLoaded', initialize);
    else
        initialize();

    document.addEventListener('moLayoutChanged', initialize);

    function initialize()
    {
        const pageMessage = mo.getElementById('pageMessage');
        const pageForm = mo.getElementById('pageForm');
        const emailInput = mo.getElementById('emailInput');
        const buttonMessage = mo.getElementById('buttonMessage');
        const saveButton = mo.getElementById('saveButton');
        const deleteButton = mo.getElementById('deleteButton');

        const messageColor = pageMessage.style.color;

        emailInput.addEventListener('input', enableSaveButton);
        saveButton.addEventListener('click', savePage);
        deleteButton.addEventListener('click', deleteEmail);

        var pageData;

        if (moHub.isStarted)
            loadPageData();
        else
            document.addEventListener('hub.started', loadPageData);

        async function loadPageData()
        {
            pageMessage.textContent = 'Loading ...';
            pageMessage.classList.add('loading');

            const json = await moHub.sendContactListEmailView({
                Id: pageId,
                ContactListId: contactListId,
            });

            if (json.ResultCode)
            {
                pageMessage.classList.remove('loading');
                pageMessage.textContent = json.ResultMessage;
                pageMessage.style.color = 'red';

                return;
            }

            const data = json.Data;

            emailInput.value = data.Email;

            pageData = data;

            pageMessage.textContent = '\u00A0';
            pageMessage.style.color = messageColor;
            pageMessage.classList.remove('loading');

            deleteButton.disabled = false;
        }

        function enableSaveButton()
        {
            if (enableSaveButton2())
            {
                if (saveButton.disabled)
                    saveButton.disabled = false;
            }
            else
            {
                if (!saveButton.disabled)
                    saveButton.disabled = true;
            }

            function enableSaveButton2()
            {
                const email = emailInput.value.trim();

                if (email == pageData.Email)
                    return false;

                return true;
            }
        }

        async function savePage()
        {
            if (!pageForm.reportValidity()) return;

            saveButton.disabled = true;
            deleteButton.disabled = true;

            saveButton.classList.add('loading');

            buttonMessage.textContent = '\u00A0';


            const body = {
                Email: emailInput.value.trim(),
                Id: pageId,
                ContactListId: contactListId,
            };

            const json = await moHub.sendContactListEmailSave(body);

            if (json.ResultCode)
            {
                showButtonError(json.ResultMessage);

                return;
            }

            buttonMessage.style.color = messageColor;
            buttonMessage.textContent = 'Success. Redirecting ...';
            buttonMessage.classList.add("loading");

            location.href = '/contactList/view?i=' + contactListId;
        }

        function deleteEmail()
        {
            moDialog.show({
                type: 'confirmation',
                onYes: async () =>
                {
                    saveButton.disabled = true;
                    deleteButton.disabled = true;

                    const json = await moHub.sendContactListEmailDelete({
                        Id: emailId,
                        ContactListId: contactListId,
                    });

                    if (json.ResultCode)
                    {
                        saveButton.disabled = false;
                        deleteButton.disabled = false;
                        buttonMessage.textContent = json.ResultMessage;
                        buttonMessage.style.color = 'red';
                        return;
                    }

                    location.href = '/contactList/view?i=' + contactListId;
                }
            });
        }

        function showButtonError(e)
        {
            saveButton.classList.remove('loading');
            deleteButton.classList.remove('loading');

            enableSaveButton();

            deleteButton.disabled = false;

            buttonMessage.textContent = e;
            buttonMessage.style.color = 'red';
        }
    }
})();
