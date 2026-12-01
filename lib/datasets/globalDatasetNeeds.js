// lib/datasets/globalDatasetNeeds.js
//
// Necesidades de DATASETS GLOBALES por motor.
//
// Los datasets globales (clubs / competitions / nationalTeams) hoy
// se cargan para todo juego y ademas bloquean el ready del juego
// aunque el motor no los consuma (ver auditoria). Este mapa declara
// los que cada motor necesita REALMENTE:
//
//   - lógica:      hooks/game-logic/{engine}/* (setup/resolver)
//   - pantallas:   autocompletados con data local (base-autocomplete
//                  solo usa cachedItems; ninguna pantalla pasa
//                  fetchClubs/fetchCompetitions/fetchNationalTeams)
//   - fallback:    bingo usa clubs/competitions para generar objetivos
//                  cuando el content no trae 9 objetivos validos.
//
// Motor DESCONOCIDO / no verificado => los tres (conservador).
//
// Fuera del mapa quedan los juegos cuyo pipeline no depende de estos
// datasets (wordle, guess, connections, link, moreOrLess, career):
// players/coaches son SCOPED y se rigen por
// gameDefinition.datasets, no por este mapa.

const GLOBAL_DATASETS = Object.freeze([
  "clubs",
  "competitions",
  "nationalTeams",
]);

const GLOBAL_DATASET_NEEDS = Object.freeze({
  wordle: Object.freeze([]),
  career: Object.freeze([]),
  orderCareer: Object.freeze([]),
  link: Object.freeze([]),
  connections: Object.freeze([]),
  moreOrLess: Object.freeze([]),
  /* team-local (localRules) consume clubs y team-league
     (leagueRules) consume competitions (leagues). El mapa es
     por engine: union de ambas. nationalTeams no se usa. */
  teamBuilder: Object.freeze(["clubs", "competitions"]),
  guess: Object.freeze([]),

  grid: Object.freeze(["clubs", "competitions"]),
  bingo: Object.freeze(["clubs", "competitions"]),

  shirt: Object.freeze(["clubs", "nationalTeams"]),

  match: Object.freeze([
    "clubs",
    "competitions",
    "nationalTeams",
  ]),

  top: Object.freeze([
    "clubs",
    "competitions",
    "nationalTeams",
  ]),
});

export function isKnownEngine(engineKey) {
  return Object.prototype.hasOwnProperty.call(GLOBAL_DATASET_NEEDS, engineKey);
}

export function getRequiredGlobalDatasets(engineKey) {
  const needs = GLOBAL_DATASET_NEEDS[engineKey];

  if (Array.isArray(needs)) {
    return needs;
  }

  /* Motor desconocido / ausente: conservador. */
  return GLOBAL_DATASETS.slice();
}

export function getMissingRequiredGlobals({
  requiredGlobalDatasets,
  clubsLoaded = false,
  competitionsLoaded = false,
  nationalTeamsLoaded = false,
}) {
  const loaded = {
    clubs: clubsLoaded,
    competitions: competitionsLoaded,
    nationalTeams: nationalTeamsLoaded,
  };

  return requiredGlobalDatasets.filter((dataset) => !loaded[dataset]);
}

/*
 * Evaluacion de "datasetsReady" (misma semantica que
 * useGameResources): los globals pedidos por el motor +
 * players/coaches segun declaracion de config y contexto.
 *
 * `players` y `coaches` ya vienen resueltos por contexto
 * (SCOPES; globales via useAllPlayers/Coaches).
 */
export function computeDatasetsReady({
  requiredGlobalDatasets,
  clubsLoaded = false,
  competitionsLoaded = false,
  nationalTeamsLoaded = false,
  needsPlayers = false,
  needsCoaches = false,
  context = "global",
  players,
  coaches,
  globalLoaded = false,
  globalCoachesLoaded = false,
}) {
  const missingGlobals = getMissingRequiredGlobals({
    requiredGlobalDatasets,
    clubsLoaded,
    competitionsLoaded,
    nationalTeamsLoaded,
  });

  if (missingGlobals.length) {
    return false;
  }

  if (needsPlayers) {
    if (context === "global") {
      if (!globalLoaded || !Array.isArray(players)) return false;
    } else if (!Array.isArray(players)) {
      return false;
    }
  }

  if (needsCoaches) {
    if (context === "global") {
      if (!globalCoachesLoaded || !Array.isArray(coaches)) return false;
    } else if (!Array.isArray(coaches)) {
      return false;
    }
  }

  return true;
}
