(() =>
{
    const params = new URLSearchParams(window.location.search);
    const contactListId = parseInt(params.get('cli'), 10);

    if (document.readyState == 'loading')
        document.addEventListener('DOMContentLoaded', initialize);
    else
        initialize();

    document.addEventListener('moLayoutChanged', initialize);

    function initialize()
    {
        const pageForm = mo.getElementById('pageForm');
        const emailInput = mo.getElementById('emailInput');
        const buttonMessage = mo.getElementById('buttonMessage');
        const addButton = mo.getElementById('addButton');

        const messageColor = buttonMessage.style.color;

        addButton.addEventListener('click', addPage);

        async function addPage()
        {
            if (!pageForm.reportValidity()) return;

            addButton.disabled = true;
            addButton.classList.add('loading');

            buttonMessage.textContent = '\u00A0';
            buttonMessage.style.color = messageColor;

            try
            {
                const json = await moHub.sendContactListEmailAdd({
                    ContactListId: contactListId,
                    Email: emailInput.value.trim(),
                });

                if (json.ResultCode) return showError(json.ResultMessage);


                buttonMessage.textContent = 'Success, redirecting...';
                buttonMessage.classList.add("loading");

                addButton.classList.remove("loading");

                location.href = '/contactList/view?i=' + contactListId;
            }
            catch (err)
            {
                console.error(err);

                showError(err.message);
            }

            function showError(e)
            {
                addButton.classList.remove("loading");
                addButton.disabled = false;

                buttonMessage.textContent = e;
                buttonMessage.style.color = 'red';
            }
        }
    }
})();
