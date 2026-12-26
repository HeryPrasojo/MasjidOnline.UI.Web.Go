const moDb = (() =>
{
    const dbName = 'mo';
    let db;

    async function open()
    {
        db = await new Promise((resolve, reject) =>
        {
            const request = indexedDB.open(dbName, 1);

            request.onupgradeneeded = () =>
            {
                request.result.createObjectStore('e2e');
            };

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result);
        });
    }

    async function get(objectStoreName, key)
    {
        return new Promise((resolve, reject) =>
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
    };

})();
