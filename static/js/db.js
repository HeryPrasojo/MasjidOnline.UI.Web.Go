const moDb = (() =>
{
    const dbName = 'mo';

    const e2eObjectStoreName = 'e2e';
    const settingObjectStoreName = 'setting';

    const sessionIdKey = 'sessionId';
    const userIdKey = 'userId';

    let db;

    async function open()
    {
        db = await new Promise((resolve, reject) =>
        {
            const request = indexedDB.open(dbName, 1);

            request.onupgradeneeded = () =>
            {
                request.result.createObjectStore(e2eObjectStoreName);
                request.result.createObjectStore(settingObjectStoreName);
            };

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result);
        });
    }

    async function deleteObject(objectStoreName, key)
    {
        await new Promise((resolve, reject) =>
        {
            const transaction = db.transaction(objectStoreName, 'readwrite');

            transaction.objectStore(objectStoreName)
                .delete(key);

            transaction.oncomplete = () => resolve();
            transaction.onerror = () => reject(transaction.error);
        });
    }

    async function get(objectStoreName, key)
    {
        return await new Promise((resolve, reject) =>
        {
            const request = db.transaction(objectStoreName)
                .objectStore(objectStoreName)
                .get(key);

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result || null);
        });
    }

    async function set(objectStoreName, key, object)
    {
        await new Promise((resolve, reject) =>
        {
            const transaction = db.transaction(objectStoreName, 'readwrite');

            transaction.objectStore(objectStoreName)
                .put(object, key);

            transaction.oncomplete = () => resolve();
            transaction.onerror = () => reject(transaction.error);
        });
    }

    async function setE2e(key, object)
    {
        await set(e2eObjectStoreName, key, object);
    }
    async function getE2e(key)
    {
        return await get(e2eObjectStoreName, key);
    }

    async function getSettingSessionId()
    {
        return await get(settingObjectStoreName, sessionIdKey);
    }
    async function setSettingSessionId(object)
    {
        await set(settingObjectStoreName, sessionIdKey, object);
    }

    async function deleteSettingUserId()
    {
        await deleteObject(settingObjectStoreName, userIdKey);
    }
    async function getSettingUserId()
    {
        return await get(settingObjectStoreName, userIdKey);
    }
    async function setSettingUserId(object)
    {
        await set(settingObjectStoreName, userIdKey, object);
    }

    async function deleteDb()
    {
        await db.close();

        await new Promise((resolve, reject) =>
        {
            const request = indexedDB.deleteDatabase(dbName);

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result);
        });
    }

    return {
        deleteDb,
        get,
        open,
        set,

        getE2e,
        setE2e,

        getSettingSessionId,
        setSettingSessionId,

        deleteSettingUserId,
        getSettingUserId,
        setSettingUserId
    };

})();
