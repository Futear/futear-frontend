const DB_NAME = "gameDB";
const DB_VERSION = 8;

let dbPromise = null;
let dbAvailable = true;

/* =============================
🚀 OPEN DB (SINGLETON)
============================= */

export function openDB() {
  if (!dbAvailable) {
    return Promise.reject(new Error("DB disabled"));
  }

  if (typeof indexedDB === "undefined") {
    dbAvailable = false;

    return Promise.reject(new Error("IndexedDB unavailable"));
  }

  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      const ensureStore = (name, options) => {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, options);
        }
      };

      /* =============================
     👤 DATASETS
  ============================= */

      ensureStore("players", {
        keyPath: "_id",
      });

      ensureStore("coaches", {
        keyPath: "_id",
      });

      /* =============================
     🔗 RELATIONS
  ============================= */

      ensureStore("clubPlayers", {
        keyPath: "clubId",
      });

      ensureStore("clubCoaches", {
        keyPath: "clubId",
      });

      ensureStore("playerLeagueRelations", {
        keyPath: "key",
      });

      ensureStore("relations", {
        keyPath: "key",
      });

      /* =============================
     📊 STATS
  ============================= */

      ensureStore("playerClubStats", {
        keyPath: "id",
      });

      ensureStore("coachClubStats", {
        keyPath: "id",
      });

      /* =============================
     🌍 GLOBAL
  ============================= */

      ensureStore("globals", {
        keyPath: "key",
      });

      /* =============================
     🧠 METADATA
  ============================= */

      ensureStore("meta", {
        keyPath: "key",
      });
    };

    request.onsuccess = () => {
      const db = request.result;

      db.onversionchange = () => {
        db.close();
        dbPromise = null;

        console.warn("🔄 DB version change → reset conexión");
      };

      db.onclose = () => {
        dbPromise = null;
      };

      resolve(db);
    };

    request.onerror = () => {
      console.error("❌ DB OPEN ERROR", request.error);

      dbAvailable = false;
      dbPromise = null;

      reject(request.error);
    };

    request.onblocked = () => {
      console.warn("⚠️ IndexedDB bloqueada (cerrá otras pestañas)");
    };
  });

  return dbPromise;
}

/* =============================
🧠 DB STATUS
============================= */

export function isDBAvailable() {
  return dbAvailable;
}
