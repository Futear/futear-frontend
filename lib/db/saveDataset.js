import { openDB, isDBAvailable } from "./indexedDB";
import { getMsUntilNextWeekUTC } from "../../utils/cacheTTL";
import { now } from "../date/now";

const GLOBAL_DATASETS = new Set(["clubs", "competitions", "nationalTeams"]);

export async function saveDataset({ dataset, entityId, data }) {
  if (!isDBAvailable()) {
    console.warn("⚠️ DB disabled → skip save");
    return;
  }

  let db;

  try {
    db = await openDB();
  } catch {
    console.warn("⚠️ DB unavailable → skip save");
    return;
  }

  entityId = entityId?.toString();

  const currentTime = now();
  const expiresAt = currentTime + getMsUntilNextWeekUTC();

  try {
    const stores = [
      "players",
      "coaches",
      "clubPlayers",
      "clubCoaches",
      "playerClubStats",
      "globals",
      "meta",
    ];

    const tx = db.transaction(stores, "readwrite");

    const done = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    /* =============================
   🛡️ VALIDATION
============================= */

    if (!dataset || !data) {
      return;
    }

    /* =============================
   👤 PLAYERS
============================= */

    if (dataset === "players") {
      if (!entityId) {
        return;
      }

      const players = Array.isArray(data.players) ? data.players : [];

      for (const player of players) {
        if (player?._id) {
          tx.objectStore("players").put(player);
        }
      }

      const playerIds = Array.isArray(data.clubPlayers?.[entityId])
        ? data.clubPlayers[entityId]
        : players.map((player) => player?._id).filter(Boolean);

      tx.objectStore("clubPlayers").put({
        clubId: entityId,
        playerIds,
      });

      for (const stat of data.clubStats || []) {
        if (!stat?.playerId || !stat?.clubId) {
          continue;
        }

        tx.objectStore("playerClubStats").put({
          id: `${stat.playerId}_${stat.clubId}`,
          ...stat,
        });
      }

      tx.objectStore("meta").put({
        key: `players_${entityId}`,
        timestamp: currentTime,
        expiresAt,
      });

      await done;
      return;
    }

    /* =============================
   🧑‍🏫 COACHES
============================= */

    if (dataset === "coaches") {
      if (!entityId) {
        return;
      }

      const coaches = Array.isArray(data.coaches) ? data.coaches : [];

      for (const coach of coaches) {
        if (coach?._id) {
          tx.objectStore("coaches").put(coach);
        }
      }

      const coachIds = Array.isArray(data.clubCoaches?.[entityId])
        ? data.clubCoaches[entityId]
        : coaches.map((coach) => coach?._id).filter(Boolean);

      tx.objectStore("clubCoaches").put({
        clubId: entityId,
        coachIds,
      });

      tx.objectStore("meta").put({
        key: `coaches_${entityId}`,
        timestamp: currentTime,
        expiresAt,
      });

      await done;
      return;
    }

    /* =============================
   🌍 GLOBAL
============================= */

    if (GLOBAL_DATASETS.has(dataset)) {
      const store = tx.objectStore("globals");

      if (dataset === "clubs") {
        store.put({
          key: "clubs",
          data: {
            clubs: Array.isArray(data.clubs) ? data.clubs : data,
          },
          expiresAt,
        });
      }

      if (dataset === "competitions") {
        store.put({
          key: "competitions",
          data: {
            competitions: Array.isArray(data.competitions)
              ? data.competitions
              : data,
          },
          expiresAt,
        });
      }

      if (dataset === "nationalTeams") {
        store.put({
          key: "nationalTeams",
          data: {
            nationalTeams: Array.isArray(data.nationalTeams)
              ? data.nationalTeams
              : data,
          },
          expiresAt,
        });
      }

      await done;
      return;
    }

    await done;
  } catch (error) {
    console.error("❌ saveDataset error:", error);
  }
}
