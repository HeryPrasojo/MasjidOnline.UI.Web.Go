(async () =>
{
    const urlSearchParams = new URLSearchParams(window.location.search);

    const idParam = urlSearchParams.get('i');

    if (!idParam) location.href = '/';

    const pageId = parseInt(idParam);


    if (document.readyState == 'loading')
        document.addEventListener("DOMContentLoaded", layout);
    else
        layout();

    document.addEventListener("moLayoutChanged", layout);

    async function layout()
    {
        const pageMessageElement = mo.getElementById('pageMessage');
        const pageFormElement = mo.getElementById('pageForm');
        const nameElement = mo.getElementById('nameInput');
        const emailsHolderElement = mo.getElementById('emailsHolder');
        const buttonMessageElement = mo.getElementById('buttonMessage');
        const saveButtonElement = mo.getElementById('saveButton');
        const deleteButtonElement = mo.getElementById('deleteButton');

        const loadingElement = emailsHolderElement.querySelector('.loading');
        const emailTemplate = emailsHolderElement.querySelector('.email.template');

        const messageColor = pageMessageElement.style.color;


        nameElement.addEventListener('input', enableSaveButton);

        saveButtonElement.addEventListener('click', savePage);
        deleteButtonElement.addEventListener('click', deletePage);


        var pageData;

        if (moHub.isStarted)
            receivePageView();
        else
            document.addEventListener('hub.started', receivePageView);


        async function receivePageView()
        {
            const body = {
                Id: pageId,
            };

            const json = await moHub.sendContactListContactListView(body);

            if (json.ResultCode)
            {
                pageMessageElement.classList.remove("loading");

                return showPageError(json.ResultMessage);
            }


            loadingElement.remove();

            const data = json.Data;

            nameElement.setAttribute('placeholder', moLocale.get(['Name']));
            nameElement.value = data.Name;

            for (const email of data.Emails)
            {
                const emailElement = emailTemplate.cloneNode(true);

                emailElement.classList.remove('template');

                const textElement = emailElement.querySelector('.email');
                const linkElement = emailElement.querySelector('a');

                textElement.textContent = email.Email;
                linkElement.setAttribute('href', linkElement.getAttribute('href') + email.Id + '&cli=' + pageId);

                emailsHolderElement.appendChild(emailElement);
            }

            pageData = data;

            pageMessageElement.textContent = '\u00A0\u00A0\u00A0\u00A0';
            pageMessageElement.style.color = messageColor;
            pageMessageElement.classList.toggle("loading");

            deleteButtonElement.removeAttribute('disabled');
        }

        async function savePage()
        {
            if (!pageFormElement.reportValidity()) return;

            saveButtonElement.disabled = true;
            deleteButtonElement.disabled = true;

            buttonMessageElement.buttonMessageElement = '\u00A0\u00A0\u00A0\u00A0';

            saveButtonElement.classList.toggle("loading");

            try
            {
                const json = await moHub.sendContactListContactListSave({
                    Name: nameElement.value.trim(),
                    Id: pageId,
                });

                if (json.ResultCode) return showError(json.ResultMessage);

                buttonMessageElement.style.color = messageColor;
                buttonMessageElement.textContent = 'Success. Reloading ...';
                buttonMessageElement.classList.toggle("loading");

                location.reload();
            }
            catch (e)
            {
                showApproveError(e.message);
            }
        }

        function deletePage()
        {
            moDialog.show({
                type: 'confirmation',
                onClose: () =>
                {
                },
                onYes: async () =>
                {
                    const json = await moHub.sendContactListContactListDelete({
                        Id: pageId,
                    });

                    if (json.ResultCode) return showButtonError(json.ResultMessage);

                    buttonMessageElement.style.color = messageColor;
                    buttonMessageElement.textContent = moLocale.get(['Success. Reloading ...']);
                    buttonMessageElement.classList.toggle("loading");

                    location.href = '/contactList';
                }
            });
        }

        function enableSaveButton()
        {
            if (enableSaveButton2())
            {
                if (saveButtonElement.disabled)
                    saveButtonElement.disabled = false;
            }
            else
            {
                if (!saveButtonElement.disabled)
                    saveButtonElement.disabled = true;
            }

            function enableSaveButton2()
            {
                const name = nameElement.value.trim();

                if (name == pageData.Name)
                    return false;

                return true;
            }
        }

        function showButtonError(e)
        {
            buttonMessageElement.textContent = e;
            buttonMessageElement.style.color = 'red';
        }

        function showPageError(e)
        {
            pageMessageElement.textContent = e;
            pageMessageElement.style.color = 'red';
        }
    }
})();
