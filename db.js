
/* 工程二課報帳管理平台
   IndexedDB 本機資料庫模組 */

// 資料庫基本設定
const DB_NAME = "EngineeringExpenseDB";
const DB_VERSION = 1;
const STORE_NAME = "expenses";

// 開啟或建立資料庫
function openDatabase() {
    return new Promise((resolve, reject) => {

        const request = indexedDB.open(
            DB_NAME,
            DB_VERSION
        );

        // 建立或升級資料庫
        request.onupgradeneeded = function (event) {

            const db = event.target.result;

            if (!db.objectStoreNames.contains(STORE_NAME)) {

                db.createObjectStore(STORE_NAME, {
                    keyPath: "id",
                    autoIncrement: true
                });

                console.log("報帳資料表建立成功");
            }
        };

        // 資料庫開啟成功
        request.onsuccess = function (event) {
            console.log("IndexedDB 資料庫開啟成功");
            resolve(event.target.result);
        };

        // 資料庫開啟失敗
        request.onerror = function (event) {
            console.error(
                "IndexedDB 資料庫開啟失敗",
                event.target.error
            );

            reject(event.target.error);
        };
    });
}

// 新增報帳紀錄
async function addExpense(expense) {

    const db = await openDatabase();

    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            STORE_NAME,
            "readwrite"
        );

        const store = transaction.objectStore(
            STORE_NAME
        );

        const request = store.add(expense);

        transaction.oncomplete = function () {
            console.log(
                "報帳紀錄新增成功",
                request.result
            );

            db.close();
            resolve(request.result);
        };

        transaction.onabort = function () {
            console.error(
                "報帳紀錄新增失敗",
                transaction.error
            );

            db.close();
            reject(transaction.error);
        };
    });
}


// 讀取所有報帳紀錄
async function getAllExpenses() {

    const db = await openDatabase();

    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            STORE_NAME,
            "readonly"
        );

        const store = transaction.objectStore(
            STORE_NAME
        );

        const request = store.getAll();

        transaction.oncomplete = function () {

            console.log(
                "報帳資料讀取成功",
                request.result
            );

            db.close();
            resolve(request.result);
        };

        transaction.onabort = function () {

            console.error(
                "報帳資料讀取失敗",
                transaction.error
            );

            db.close();
            reject(transaction.error);
        };
    });
}

// 修改指定報帳紀錄
async function updateExpense(id, changes) {

    const db = await openDatabase();

    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            STORE_NAME,
            "readwrite"
        );

        const store = transaction.objectStore(
            STORE_NAME
        );

        const request = store.get(id);

        request.onsuccess = function () {

            const expense = request.result;

            if (!expense) {
                transaction.abort();
                return;
            }

            const updatedExpense = {
                ...expense,
                ...changes,
                id: id
            };

            store.put(updatedExpense);
        };

        transaction.oncomplete = function () {

            console.log("報帳紀錄修改成功", id);

            db.close();
            resolve(id);
        };

        transaction.onabort = function () {

            console.error("報帳紀錄修改失敗");

            db.close();
            reject(
                transaction.error ||
                new Error("找不到資料或修改失敗")
            );
        };
    });
}


// 刪除指定報帳紀錄
async function deleteExpense(id) {

    const db = await openDatabase();

    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            STORE_NAME,
            "readwrite"
        );

        const store = transaction.objectStore(
            STORE_NAME
        );

        const request = store.get(id);

        request.onsuccess = function () {

            if (!request.result) {
                transaction.abort();
                return;
            }

            store.delete(id);
        };

        transaction.oncomplete = function () {

            console.log("報帳紀錄刪除成功", id);

            db.close();
            resolve(id);
        };

        transaction.onabort = function () {

            console.error("報帳紀錄刪除失敗");

            db.close();
            reject(
                transaction.error ||
                new Error("找不到資料或刪除失敗")
            );
        };
    });
}

// 將舊有 LocalStorage 資料移轉至 IndexedDB
async function migrateLegacyExpenses() {

    const legacyKey = "personal-expense-app-v1";

    const legacyData = JSON.parse(
        localStorage.getItem(legacyKey) || "[]"
    );

    if (!Array.isArray(legacyData)) {
        throw new Error("舊資料格式不正確");
    }

    if (legacyData.length === 0) {
        console.log("沒有需要移轉的舊資料");
        return 0;
    }

    const db = await openDatabase();

    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            STORE_NAME,
            "readwrite"
        );

        const store = transaction.objectStore(
            STORE_NAME
        );

        let migratedCount = 0;

        transaction.oncomplete = function () {

            console.log(
                "舊資料移轉成功",
                migratedCount,
                "筆"
            );

            db.close();
            resolve(migratedCount);
        };

        transaction.onabort = function () {

            console.error("舊資料移轉失敗");

            db.close();
            reject(
                transaction.error ||
                new Error("資料移轉失敗")
            );
        };

        for (const expense of legacyData) {

            if (!expense || typeof expense.id !== "string"
                || !expense.id) {
                transaction.abort();
                return;
            }

            const request = store.get(expense.id);

            request.onsuccess = function () {

                if (request.result === undefined) {
                    store.add(expense);
                    migratedCount++;
                }
            };
        }
    });
}

// 檢查並執行一次性資料移轉
async function initializeExpenseDatabase() {

    const migrationKey =
        "expense-indexeddb-migration-v1";

    if (localStorage.getItem(migrationKey) === "done") {

        console.log("已完成舊資料移轉，略過");

        return;
    }

    await migrateLegacyExpenses();

    localStorage.setItem(migrationKey, "done");

    console.log("資料移轉完成標記已建立");
}
