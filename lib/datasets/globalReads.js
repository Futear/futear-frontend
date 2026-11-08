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
