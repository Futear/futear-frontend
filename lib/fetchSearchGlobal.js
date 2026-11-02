// =========================================================
// lib/fetchSearchGlobal.js
// =========================================================

const GLOBAL_SEARCH_URL =
  "https://player-search-worker.lucadev-arg.workers.dev/api/search";

// =========================================================
// GENERIC GLOBAL SEARCH
// =========================================================

export async function fetchSearchGlobal({ query, type, signal }) {
  try {
    if (!query || query.trim().length < 3) {
      return [];
    }

    const cleanQuery = query.trim();

    console.log(`🌐 [FETCH START] ${type}:`, cleanQuery);

    const url = `${GLOBAL_SEARCH_URL}?type=${encodeURIComponent(
      type,
    )}&q=${encodeURIComponent(cleanQuery)}`;

    const res = await fetch(url, {
      signal,

      headers: {
        "Cache-Control": "no-cache",
      },
    });

    console.log(`🌐 [${type.toUpperCase()} STATUS]:`, res.status);

    if (!res.ok) {
      console.log("❌ [FETCH ERROR]");

      return [];
    }

    const data = await res.json();

    const safeData = Array.isArray(data) ? data : [];

    console.log(`📦 [${type.toUpperCase()} RESULTS]:`, safeData.length);

    return safeData;
  } catch (error) {
    if (error?.name === "AbortError") {
      console.log(`🛑 [${type.toUpperCase()} ABORTED]`);

      return [];
    }

    console.error(`💥 [${type.toUpperCase()} EXCEPTION]:`, error);

    return [];
  }
}

// =========================================================
// PLAYERS
// =========================================================

export function fetchGlobalPlayers({ query, signal }) {
  return fetchSearchGlobal({
    query,
    signal,
    type: "player",
  });
}

// =========================================================
// COACHES
// =========================================================

export function fetchGlobalCoaches({ query, signal }) {
  return fetchSearchGlobal({
    query,
    signal,
    type: "coach",
  });
}
