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


    const session = moStorage.getSession();
    if (!session) return;

    const connection = new signalR.HubConnectionBuilder()
        .configureLogging(signalR.LogLevel.Warning)
        .withAutomaticReconnect(
            {
                nextRetryDelayInMilliseconds: (retryContext) =>
                {
                    if (retryContext.retryReason.message == 'None of the transports supported by the client are supported by the server.')

                        console.log('nextRetryDelayInMilliseconds, retryContext: ', retryContext);
                    return (retryContext.previousRetryCount) < 16 ? (retryContext.previousRetryCount * 1000) : 16000;
                }
            })
        .withUrl(
            mo.hubUri,
            {
                accessTokenFactory: () => session,
                withCredentials: false,
            })
        .build();

    connection.serverTimeoutInMilliseconds = 64000;

    connection.onclose(() =>
    {
        console.log('onclose, state:', connection.state);
    });

    const onHubReconnectingEvent = new Event("hub.reconnecting");
    connection.onreconnecting(() =>
    {
        console.log('onreconnecting, state:', connection.state);
        document.dispatchEvent(onHubReconnectingEvent);
    });

    const onHubReconnectedEvent = new Event("hub.reconnected");
    connection.onreconnected(() =>
    {
        // todo check new data available
        console.log('onreconnected, state:', connection.state);
        document.dispatchEvent(onHubReconnectedEvent);
    });


    connection.on('logout', logout);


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


    moHub.sendCryptEndToEndGetPublic = async (request) =>
    {
        return await invoke("CryptEndToEndGetPublic", request);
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


    moHub.sendSessionSessionGetPublicKey = async (request) =>
    {
        return await invoke("SessionSessionGetPublicKey", request);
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


    moHub.sendTestSendFirstText = async (request) =>
    {
        return await invoke('TestSendFirstText', request);
    }
    moHub.sendTestSendText = async (request) =>
    {
        return await invoke('TestSendText', request);
    }

    connection.on('testSendFirstText', (arg) =>
    {
        const event = new CustomEvent("hub.testSendFirstText", { detail: arg });
        document.dispatchEvent(event);

        return true;
    });
    connection.on('testSendText', (arg) =>
    {
        const event = new CustomEvent("hub.testSendText", { detail: arg });
        document.dispatchEvent(event);

        return true;
    });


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
        connection.start()
            .then(() =>
            {
                if (!moHub.isStarted)
                {
                    moHub.isStarted = true;


                    // todo check new data available


                    const onHubStartedEvent = new Event("hub.started");

                    document.dispatchEvent(onHubStartedEvent);
                }
            })
            .catch((err) =>
            {
                if (err = 'Failed to complete negotiation with the server: Error: Forbidden: Status code \'403\'')
                {
                    logout();

                    return;
                }

                setTimeout(startConnection, (mo.environment == 'L') ? 1048576 : 32000);
            });
    };

    async function logout()
    {
        moCookie.removePermission();
        moCookie.removePersonName();
        moCookie.removeUserType();

        await moDb.deleteDb();

        location.href = '/';
    };


})();
