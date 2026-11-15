/*
 * Futear — Global Search
 *
 * Búsquedas de jugadores y entrenadores
 * mediante Cloudflare Player Search Worker.
 *
 * La caché es gestionada por Cloudflare.
 * No forzamos revalidaciones desde el cliente.
 */

const GLOBAL_SEARCH_URL =
  "https://player-search-worker.lucadev-arg.workers.dev/api/search";

/* =========================================
   GLOBAL SEARCH
========================================= */

export async function fetchSearchGlobal({ query, type, signal }) {
  if (!query || query.trim().length < 3) {
    return [];
  }

  const cleanQuery = query.trim();

  const url =
    `${GLOBAL_SEARCH_URL}` +
    `?type=${encodeURIComponent(type)}` +
    `&q=${encodeURIComponent(cleanQuery)}`;

  try {
    const response = await fetch(url, {
      signal,
    });

    if (!response.ok) {
      // Conservamos el contrato actual:
      // el autocomplete recibe un arreglo.
      return [];
    }

    const data = await response.json();

    return Array.isArray(data) ? data : [];
  } catch (error) {
    // Cancelación normal al cambiar la búsqueda.
    if (error?.name === "AbortError") {
      return [];
    }

    console.error("[GlobalSearch] Error en la búsqueda:", error);

    return [];
  }
}

/* =========================================
   PLAYERS
========================================= */

export function fetchGlobalPlayers({ query, signal }) {
  return fetchSearchGlobal({
    query,
    signal,
    type: "player",
  });
}

/* =========================================
   COACHES
========================================= */

export function fetchGlobalCoaches({ query, signal }) {
  return fetchSearchGlobal({
    query,
    signal,
    type: "coach",
  });
}
