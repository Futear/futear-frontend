// lib/game-content/gameContentPersistence.js
//
// Version y migracion del estado persistido del store de
// contenidos diarios (zustand persist / localStorage).
//
// Solo contentsByScope es persistible (partialize): los
// errorScopes viven SOLO en memoria. La migracion descarta
// errorScopes/loadingScopes de forma defensiva por si un
// snapshot antiguo los contuviera, para que un 429 con retryAt
// de 1 h no pueda sobrevivir a una recarga.
//
// Compatibilidad: el contenido ya cacheado se conserva tal cual
// (misma forma { version, data } por scope).

export const GAME_CONTENT_STORE_VERSION = 5;

export function migrateGameContentPersistedState(persistedState) {
  const contentsByScope = persistedState?.contentsByScope;

  if (
    !contentsByScope ||
    typeof contentsByScope !== "object" ||
    Array.isArray(contentsByScope)
  ) {
    return { contentsByScope: {} };
  }

  /* Copia superficial: no muta el snapshot y deja fuera, por
     construccion, errorScopes y loadingScopes. */
  return { contentsByScope: { ...contentsByScope } };
}
