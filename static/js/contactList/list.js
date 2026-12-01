(() =>
{
    if (document.readyState == 'loading')
        document.addEventListener('DOMContentLoaded', onDOMContentLoaded);
    else
        onDOMContentLoaded();

    document.addEventListener('moLayoutChanged', onDOMContentLoaded);

    function onDOMContentLoaded()
    {
        const list = mo.getElementById('contactList');
        const message = mo.getElementById('contactListMessage');
        const search = mo.getElementById('contactSearch');

        if (!list || !message || !search || search.dataset.initialized == 'true') return;

        search.dataset.initialized = 'true';

        const contacts = Array.isArray(window.moContacts) ? window.moContacts : [];

        render(contacts);
        search.addEventListener('input', () =>
        {
            const query = search.value.trim().toLowerCase();
            const filtered = contacts.filter((contact) =>
            {
                return [contact.Name, contact.Role, contact.ContactType, contact.Contact]
                    .some((value) => String(value ?? '').toLowerCase().includes(query));
            });

            render(filtered);
        });

        function render(records)
        {
            list.replaceChildren();

            if (!records.length)
            {
                message.textContent = contacts.length ? 'No matching contacts.' : 'No contacts available.';
                return;
            }

            message.textContent = '';

            for (const record of records)
            {
                const card = document.createElement('article');
                card.className = 'contactCard';

                const name = document.createElement('h2');
                name.textContent = record.Name || 'Unnamed contact';

                const role = document.createElement('p');
                role.className = 'contactRole';
                role.textContent = record.Role || '';

                const value = document.createElement('div');
                value.className = 'contactValue';

                const type = record.ContactType ? `${record.ContactType}: ` : '';
                const contact = String(record.Contact ?? '');
                value.textContent = type + contact;

                card.append(name);
                if (role.textContent) card.append(role);
                card.append(value);
                list.append(card);
            }
        }
    }
})();
