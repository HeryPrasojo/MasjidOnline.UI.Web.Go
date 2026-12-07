(() =>
{
    if (document.readyState == 'loading')
        document.addEventListener('DOMContentLoaded', onDOMContentLoaded);
    else
        onDOMContentLoaded();

    document.addEventListener('moLayoutChanged', onDOMContentLoaded);

    function onDOMContentLoaded()
    {
        const contactListMessage = mo.getElementById('contactListMessage');
        const contactListHolder = mo.getElementById('contactListHolder');

        const contactTemplate = contactListHolder.querySelector('.contact.template');

        document.addEventListener('hub.started', loadContacts);

        async function loadContacts()
        {
            contactListMessage.textContent = 'Loading ...';
            contactListMessage.classList.toggle("loading");

            const body = {
                Page: 1,
            };

            const json = await moHub.sendContactListContactListTable(body);

            if (json.ResultCode)
            {
                contactListMessage.textContent = 'Loading ...';
                contactListMessage.classList.toggle("loading");

                return;
            }


            const data = json.Data;

            for (const record of data.Records)
            {
                const contactElement = contactTemplate.cloneNode(true);

                contactElement.classList.remove('template');

                const nameElement = contactElement.querySelector('.name');
                const linkElement = contactElement.querySelector('a');

                nameElement.textContent = record.Name;
                linkElement.setAttribute('href', linkElement.getAttribute('href') + record.Id);

                contactListHolder.append(contactElement);
            }

            contactListMessage.textContent = '';
            contactListMessage.classList.toggle("loading");
        }
    }
})();
