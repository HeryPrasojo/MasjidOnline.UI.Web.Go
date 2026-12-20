const moHub = {};

(async () =>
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
    if (!sessionId) return;

    const connection = new signalR.HubConnectionBuilder()
        .configureLogging(signalR.LogLevel.Warning)
        .withAutomaticReconnect(
            {
                nextRetryDelayInMilliseconds: (retryContext) =>
                {
                    return (retryContext.previousRetryCount) < 16 ? (retryContext.previousRetryCount * 1000) : 16000;
                }
            })
        .withServerTimeout(64000)
        .withUrl(
            mo.hubUri,
            {
                accessTokenFactory: () => sessionId,
                withCredentials: false,
            })
        .build();

    connection.onclose(() =>
    {
        console.log('onclose, state:', connection.state);
    });

    const onHubReconnectingEvent = new Event("hub.reconnecting");
    connection.onreconnecting(() =>
    {
        document.dispatchEvent(onHubReconnectingEvent);
    });

    const onHubReconnectedEvent = new Event("hub.reconnected");
    connection.onreconnected(() =>
    {
        document.dispatchEvent(onHubReconnectedEvent);
    });


    connection.on('logout', () =>
    {
        moCookie.removePermission();
        moCookie.removePersonName();
        moCookie.removeUserType();

        moStorage.removeUserId();

        location.href = '/';
    });

    connection.on('testSendText', (arg) =>
    {
        console.log('testSendText, arg:', arg);
        const event = new CustomEvent("hub.testSendText", { detail: arg });
        document.dispatchEvent(event);

        return true;
    });


    moHub.sendContactListContactListTable = async (request) =>
    {
        return await invoke("ContactListContactListTable", request);
    }

    moHub.sendContactListContactListAdd = async (request) =>
    {
        return await invoke("ContactListContactListAdd", request);
    }

    moHub.sendContactListContactListDelete = async (request) =>
    {
        return await invoke("ContactListContactListDelete", request);
    }

    moHub.sendContactListContactListSave = async (request) =>
    {
        return await invoke("ContactListContactListSave", request);
    }

    moHub.sendContactListContactListView = async (request) =>
    {
        return await invoke("ContactListContactListView", request);
    }

    moHub.sendContactListEmailView = async (request) =>
    {
        return await invoke("ContactListEmailView", request);
    }

    moHub.sendContactListEmailAdd = async (request) =>
    {
        return await invoke("ContactListEmailAdd", request);
    }

    moHub.sendContactListEmailSave = async (request) =>
    {
        return await invoke("ContactListEmailSave", request);
    }

    moHub.sendContactListEmailDelete = async (request) =>
    {
        return await invoke("ContactListEmailDelete", request);
    }

    moHub.sendChatTable = async (request) =>
    {
        return await invoke("ChatTable", request);
    }


    moHub.sendDonationDonationApproveFail = async (request) =>
    {
        return await invoke("DonationDonationApproveFail", request);
    }

    moHub.sendDonationDonationRejectFail = async (request) =>
    {
        return await invoke("DonationDonationRejectFail", request);
    }

    moHub.sendDonationDonationRequestFail = async (request) =>
    {
        return await invoke("DonationDonationRequestFail", request);
    }

    moHub.sendDonationDonationApproveSuccess = async (request) =>
    {
        return await invoke("DonationDonationApproveSuccess", request);
    }

    moHub.sendDonationDonationRejectSuccess = async (request) =>
    {
        return await invoke("DonationDonationRejectSuccess", request);
    }

    moHub.sendDonationDonationRequestSuccess = async (request) =>
    {
        return await invoke("DonationDonationRequestSuccess", request);
    }


    moHub.sendUserInternalAdd = async (request) =>
    {
        return await invoke("UserInternalAdd", request);
    }

    moHub.sendUserInternalApprove = async (request) =>
    {
        return await invoke("UserInternalApprove", request);
    }

    moHub.sendUserInternalCancel = async (request) =>
    {
        return await invoke("UserInternalCancel", request);
    }

    moHub.sendUserInternalList = async (request) =>
    {
        return await invoke("UserInternalTable", request);
    }

    moHub.sendUserInternalReject = async (request) =>
    {
        return await invoke("UserInternalReject", request);
    }

    moHub.sendUserInternalView = async (request) =>
    {
        return await invoke("UserInternalView", request);
    }


    moHub.sendUserInternalPermissionView = async (request) =>
    {
        return await invoke("UserInternalPermissionView", request);
    }

    moHub.sendUserInternalPermissionUpdate = async (request) =>
    {
        return await invoke("UserInternalPermissionUpdate", request);
    }


    moHub.sendUserUserLogout = async () =>
    {
        await invoke("UserUserLogout");
    }


    moHub.sendTestUserList = async () =>
    {
        return await invoke('TestUserList');
    }

    moHub.sendTestSendText = async (request) =>
    {
        return await invoke('TestSendText', request);
    }


    await startConnection();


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
        if (connection.state == signalR.HubConnectionState.Disconnected)
            await connection.start();

        const result = await connection.invoke(methodName, ...requests);

        console.log('invoke result:', result);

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
                console.log(err.name + ':', err.message);
            }

            setTimeout(startConnection, (mo.environment == 'L') ? 512000 : 4000);
        }
    };

})();
