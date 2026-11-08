// lib/datasets/globalReads.js
//
// Politica de lectura global (IndexedDB) de players/coaches:
//
// useAllPlayers/useAllCoaches solo leen IndexedDB cuando su
// RESULTADO se consume: config declara el dataset (needs*) y
// el contexto es global. En club/competition el resultado
// global nunca se usa (los scoped cubren esos contextos).
//
// Predicado puro: testeable sin React; useGameResources lo usa
// para pasar `enabled` a los hooks (hooks siempre montados, el
// effect interno decide).
export function isGlobalReadEnabled({
  needs = false,
  context = "global",
} = {}) {
  return Boolean(needs) && context === "global";
}

/*
 * Pending de las lecturas globales por CONFIRMACION DE TOKEN
 * (epochs), NO por estados derivados de la corrida anterior
 * (loaded/error): evita la carrera del ciclo retry
 * (error anterior visible mientras corre la nueva lectura).
 *
 * Un hook HABILITADO esta pendiente mientras su settledToken
 * (token cuya corrida termino: exito, error, skip o disabled)
 * difiera del retryToken vigente. Initial: settledToken=null
 * (con confirmacion de la lectura original) => pending.
 * Un hook DESHABILITADO jamas sostiene pending.
 */
export function computeGlobalReadsPending({
  retryToken,
  playersEnabled = false,
  playersSettledToken,
  coachesEnabled = false,
  coachesSettledToken,
} = {}) {
  const playersPending =
    playersEnabled && playersSettledToken !== retryToken;

  const coachesPending =
    coachesEnabled && coachesSettledToken !== retryToken;

  return Boolean(playersPending || coachesPending);
}
