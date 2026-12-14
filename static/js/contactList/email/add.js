(() =>
{
    const params = new URLSearchParams(window.location.search);
    const emailId = parseInt(params.get('i'), 10);
    const contactListId = parseInt(params.get('cli'), 10);
    const isExisting = Number.isInteger(emailId);

    if (!isExisting && !Number.isInteger(contactListId))
    {
        location.href = '/contactList';
        return;
    }

    if (document.readyState == 'loading')
        document.addEventListener('DOMContentLoaded', initialize);
    else
        initialize();

    document.addEventListener('moLayoutChanged', initialize);

    function initialize()
    {
        const form = mo.getElementById('emailForm');
        const pageMessage = mo.getElementById('pageMessage');
        const idField = mo.getElementById('idField');
        const emailInput = mo.getElementById('emailInput');
        const buttonMessage = mo.getElementById('buttonMessage');
        const saveButton = mo.getElementById('saveButton');
        const deleteButton = mo.getElementById('deleteButton');

        if (!form || form.dataset.initialized == 'true') return;
        form.dataset.initialized = 'true';

        const messageColor = pageMessage.style.color;
        let originalEmail = '';

        idField.textContent = isExisting ? emailId : 'New';
        pageMessage.textContent = '\u00A0';
        pageMessage.classList.remove('loading');

        emailInput.addEventListener('input', updateSaveButton);
        saveButton.addEventListener('click', saveEmail);
        deleteButton.addEventListener('click', deleteEmail);
        saveButton.disabled = !isExisting ? false : true;

        if (isExisting)
        {
            deleteButton.classList.remove('display-none');

            if (moHub.isStarted)
                loadEmail();
            else
                document.addEventListener('hub.started', loadEmail);
        }

        async function loadEmail()
        {
            pageMessage.textContent = 'Loading ...';
            pageMessage.classList.add('loading');

            const json = await moHub.sendContactListEmailView({
                Id: emailId,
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
            originalEmail = data.Email || '';
            emailInput.value = originalEmail;
            idField.textContent = data.Id ?? emailId;
            pageMessage.textContent = '\u00A0';
            pageMessage.classList.remove('loading');
        }

        function updateSaveButton()
        {
            saveButton.disabled = !form.reportValidity() ||
                (isExisting && emailInput.value.trim() == originalEmail);
        }

        async function saveEmail()
        {
            if (!form.reportValidity()) return;

            saveButton.disabled = true;
            deleteButton.disabled = true;
            saveButton.classList.add('loading');
            buttonMessage.textContent = '\u00A0';

            const body = {
                Email: emailInput.value.trim(),
            };

            let json;
            if (isExisting)
            {
                body.Id = emailId;
                body.ContactListId = contactListId;
                json = await moHub.sendContactListEmailSave(body);
            }
            else
            {
                body.ContactListId = contactListId;
                json = await moHub.sendContactListEmailAdd(body);
            }

            if (json.ResultCode)
            {
                saveButton.classList.remove('loading');
                saveButton.disabled = false;
                deleteButton.disabled = false;
                buttonMessage.textContent = json.ResultMessage;
                buttonMessage.style.color = 'red';
                return;
            }

            buttonMessage.style.color = messageColor;
            buttonMessage.textContent = 'Success. Redirecting ...';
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
    }
})();
