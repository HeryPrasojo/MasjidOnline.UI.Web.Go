const moHub = {};

(() =>
{
    const userType = moCookie.getUserType();

    if (!userType || (userType == 1)) return;


    var lockResolver;

    if (navigator && navigator.locks && navigator.locks.request)
    {
        const promise = new Promise(
            (res) =>
            {
                lockResolver = res;
            }
        );

        navigator.locks.request(
            'moAntiSleepLock',
            { mode: "shared" },
            () =>
            {
                return promise;
            }
        );
    }


    const sessionId = moStorage.getSession();

    const connection = new signalR.HubConnectionBuilder()
        .withServerTimeout(64000)
        .withUrl(
            mo.hubUri,
            {
                accessTokenFactory: () => sessionId,
                withCredentials: false,
            })
        .configureLogging(signalR.LogLevel.Warning)
        .build();

    connection.onclose(async () =>
    {
        if (moCookie.getUserType()) startConnection();
    });

    connection.on('logout', () =>
    {
        moCookie.removePermission();
        moCookie.removePersonName();
        moCookie.removeUserId();
        moCookie.removeUserType();

        location.href = '/';
    });


    moHub.receiveContactList = async (request) =>
    {
        return invoke("ContactListTable", request);
    }

    moHub.sendContactListAdd = async (request) =>
    {
        return invoke("ContactListAdd", request);
    }


    moHub.sendDonationDonationApproveFail = async (request) =>
    {
        return invoke("DonationDonationApproveFail", request);
    }

    moHub.sendDonationDonationRejectFail = async (request) =>
    {
        return invoke("DonationDonationRejectFail", request);
    }

    moHub.sendDonationDonationRequestFail = async (request) =>
    {
        return invoke("DonationDonationRequestFail", request);
    }

    moHub.sendDonationDonationApproveSuccess = async (request) =>
    {
        return invoke("DonationDonationApproveSuccess", request);
    }

    moHub.sendDonationDonationRejectSuccess = async (request) =>
    {
        return invoke("DonationDonationRejectSuccess", request);
    }

    moHub.sendDonationDonationRequestSuccess = async (request) =>
    {
        return invoke("DonationDonationRequestSuccess", request);
    }


    moHub.sendUserInternalAdd = async (request) =>
    {
        return invoke("UserInternalAdd", request);
    }

    moHub.sendUserInternalApprove = (request) =>
    {
        return invoke("UserInternalApprove", request);
    }

    moHub.sendUserInternalCancel = (request) =>
    {
        return invoke("UserInternalCancel", request);
    }

    moHub.receiveUserInternalList = (request) =>
    {
        return invoke("UserInternalTable", request);
    }

    moHub.sendUserInternalReject = (request) =>
    {
        return invoke("UserInternalReject", request);
    }

    moHub.receiveUserInternalView = (request) =>
    {
        return invoke("UserInternalView", request);
    }


    moHub.receiveUserInternalPermissionView = (request) =>
    {
        return invoke("UserInternalPermissionView", request);
    }

    moHub.sendUserInternalPermissionUpdate = (request) =>
    {
        return invoke("UserInternalPermissionUpdate", request);
    }


    moHub.sendUserUserLogout = () =>
    {
        invoke("UserUserLogout");
    }


    startConnection();


    // TODO move to captcha.js

    async function addRequestCaptchaToken(body, action)
    {
        if (body instanceof FormData)
        {
            if (!body.has('CaptchaToken'))
            {
                const captchaToken = await getCaptchaToken(action);

                body.append('CaptchaToken', captchaToken);
            }
        }
        else
        {
            if (!body.CaptchaToken)
            {
                const captchaToken = await getCaptchaToken(action);

                body.CaptchaToken = captchaToken;
            }
        }
    }

    async function getCaptchaToken(action)
    {
        return await grecaptcha.enterprise.execute(mo.recaptchaSiteKey, { action: mo.recaptchaActionPrefix + action });
    }

    async function invoke(methodName, ...requests)
    {
        const result = await connection.invoke(methodName, ...requests);

        console.log('invoke result: \n', result);

        return result;
    }

    async function startConnection()
    {
        try
        {
            await connection.start();

            if (!moHub.isStarted)
            {
                moHub.isStarted = true;


                const onHubStartedEvent = new Event("hub.started");

                document.dispatchEvent(onHubStartedEvent);
            }
        }
        catch (err)
        {
            if (!err.message == 'Failed to complete negotiation with the server: TypeError: Failed to fetch')
            {
                console.log(err.name + ': ' + err.message);
            }

            setTimeout(startConnection, (mo.environment == 'L') ? 512000 : 4000);
        }
    };

})();
