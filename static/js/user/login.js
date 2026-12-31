(async () =>
{
    if (document.readyState == 'loading')
        document.addEventListener("DOMContentLoaded", onDOMContentLoaded);
    else
        onDOMContentLoaded();


    const e2eKeys = await moE2e.createKeys()
    const e2ePublicKeys = await moE2e.exportPublic(e2eKeys)

    await moDb.open();


    function onDOMContentLoaded()
    {
        const loginFormElement = mo.getElementById('loginForm');
        const emailElement = mo.getElementById('emailInput');
        const passwordElement = mo.getElementById('passwordInput');
        const messageElement = mo.getElementById('loginMessage');
        const submitElement = mo.getElementById('submitButton');

        const messageColor = messageElement.style.color;

        submitElement.addEventListener('click', submitForm);

        async function submitForm()
        {
            if (!loginFormElement.reportValidity()) return;

            messageElement.textContent = '\u00A0\u00A0\u00A0\u00A0';
            messageElement.style.color = messageColor;

            submitElement.disabled = true;
            submitElement.classList.toggle("loading");

            const email = emailElement.value;
            const password = passwordElement.value;

            try
            {
                const json = await moFetch.fetchLogin({
                    Client: 1, // Web
                    Contact: email,
                    ContactType: 1, // Email
                    LocationLatitude: moGeoLocation.latitude,
                    LocationLongitude: moGeoLocation.longitude,
                    LocationPrecision: moGeoLocation.precision,
                    LocationAltitude: moGeoLocation.altitude,
                    LocationAltitudePrecision: moGeoLocation.altitudePrecision,
                    Password: password,
                    UserAgent: navigator.userAgent,

                    IdentityPublicKey: e2ePublicKeys.identityPublicKey,
                    SigningPublicKey: e2ePublicKeys.signingPublicKey,
                    SignedPreKeyId: e2ePublicKeys.signedPreKey.id,
                    SignedPreKeyPublicKey: e2ePublicKeys.signedPreKey.publicKey,
                    SignedPreKeySignature: e2ePublicKeys.signedPreKey.signature,
                    OneTimePreKeys: e2ePublicKeys.oneTimePreKeys.map((preKey) => ({
                        Id: preKey.id,
                        PublicKey: preKey.publicKey
                    }))
                });

                if (json.ResultCode) return showError(json.ResultMessage);


                await moDb.setE2e(0, e2eKeys);

                const data = json.Data;

                moCookie.setPermission(data.Permission);
                moCookie.setPersonName(data.PersonName);
                moCookie.setUserType(data.UserType);

                await moDb.setSettingUserId(data.UserId);
                await moDb.setSettingSessionId(data.SessionId);

                messageElement.textContent = 'Success, redirecting...';
                messageElement.classList.toggle("loading");

                const urlSearchParams = new URLSearchParams(location.search);

                location.href = urlSearchParams.get('r') ?? '/';
            }
            catch (err)
            {
                console.error(err);

                showError(err.message);
            }

            function showError(e)
            {
                submitElement.classList.toggle("loading");
                submitElement.disabled = false;

                messageElement.textContent = e;
                messageElement.style.color = 'red';
            }
        }
    }
})();
