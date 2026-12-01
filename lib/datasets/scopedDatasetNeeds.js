// lib/datasets/scopedDatasetNeeds.js
//
// Resolucion de DATASETS EFECTIVOS por juego y contexto.
//
// Caso puntual (FutMundial): los dos juegos More or Less
// declaran `datasets: ["players"]` en config, pero ese
// dataset scoped es club-only (el Dataset Worker y el backend
// responden 400 invalid_scope para context != "club"). En
// `competition` su fuente real es el contenido diario
// generado (payload.players del batch), asi que la solicitud
// solo bloquea el ready con un error que nunca puede
// resolverse.
//
// La exclusion es DELIBERADAMENTE acotada:
//   - context === "competition"
//   - gameType === "more-or-less-goals" | "more-or-less-matches"
//   - contenido diario habilitado para ESE contexto
//
// No toca "coaches", no toca otros juegos de competition y no
// altera global ni club: alli el dataset sigue siendo la
// fuente (club) o el fallback local (global, IndexedDB).

import { gameUsesContent } from "@/lib/gameContent";

/* Identificadores reales de config/games/*.json. */
const CONTENT_ONLY_PLAYERS_GAMES = Object.freeze([
  "more-or-less-goals",
  "more-or-less-matches",
]);

export function isContentOnlyPlayersGame(gameType) {
  return CONTENT_ONLY_PLAYERS_GAMES.includes(gameType);
}

/**
 * Devuelve los datasets efectivos del juego para el contexto.
 *
 * - No muta `datasets`: devuelve el MISMO array cuando no hay
 *   exclusion y un array NUEVO con el filtro cuando la hay.
 * - Solo excluye "players" para los dos More or Less en
 *   competition con contenido diario habilitado.
 */
export function resolveRequiredDatasets({
  datasets = [],
  gameDefinition,
  context,
} = {}) {
  if (!Array.isArray(datasets)) {
    return [];
  }

  const gameType = gameDefinition?.gameType;

  const excludesPlayers =
    context === "competition" &&
    isContentOnlyPlayersGame(gameType) &&
    gameUsesContent(gameDefinition, context);

  if (!excludesPlayers) {
    return datasets;
  }

  return datasets.filter((dataset) => dataset !== "players");
}
