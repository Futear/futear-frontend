import { now } from "@/lib/date/now";

import { createEmptyGrid, generateGrid } from "./gridEngine";
import { getStrategy } from "./gridStrategies";

/* =========================================================
   HELPERS
========================================================= */

function normalizeId(value) {
  if (value == null) return "";

  if (typeof value === "object") {
    if (value._id != null) return normalizeId(value._id);
    if (value.id != null) return normalizeId(value.id);
    if (value.value != null) return normalizeId(value.value);
    if (value.$oid != null) return normalizeId(value.$oid);

    if (typeof value.toHexString === "function") {
      return normalizeId(value.toHexString());
    }

    return "";
  }

  return String(value).trim().toLowerCase();
}

function getPlayerId(player) {
  if (player == null) return "";

  if (typeof player !== "object") {
    return normalizeId(player);
  }

  return normalizeId(player._id ?? player.id);
}

function getPlayerName(player) {
  return (
    player?.shortName ||
    player?.fullName ||
    player?.name ||
    player?.playerName ||
    "Este jugador"
  );
}

/**
 * Prioriza los valores específicos de probabilidad/popularity.
 * Si el candidato no tiene ninguno, utiliza los campos generales.
 */
function getPopularity(player) {
  const values = [
    player?.probability,
    player?.popularityProbability,
    player?.popularityScore,
    player?.popularity,
    player?.popularity?.score,
  ];

  for (const value of values) {
    if (value === null || value === undefined || value === "") {
      continue;
    }

    const parsed = Number(value);

    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }

  return 0;
}

function unwrapContent(content) {
  if (content?.payload) return content;
  if (content?.data?.payload) return content.data;

  return null;
}

function getScopeContext({ datasets, scope, gameDefinition, content }) {
  return (
    scope?.context ||
    datasets?.context ||
    gameDefinition?.context ||
    content?.context ||
    content?.data?.context ||
    ""
  );
}

function getCellKeys() {
  const keys = [];

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      keys.push(`${row}-${col}`);
    }
  }

  return keys;
}

function getCellKey(row, col) {
  return `${row}-${col}`;
}

function parseCellKey(key) {
  const [row, col] = String(key).split("-").map(Number);

  if (
    !Number.isInteger(row) ||
    !Number.isInteger(col) ||
    row < 0 ||
    row > 2 ||
    col < 0 ||
    col > 2
  ) {
    return null;
  }

  return { row, col };
}

function getUsedPlayerIds(state) {
  const used = new Set(
    (state?.usedPlayers || []).map(normalizeId).filter(Boolean),
  );

  for (const row of state?.grid || []) {
    for (const cell of row || []) {
      const id = getPlayerId(cell?.player);

      if (id) used.add(id);
    }
  }

  return used;
}

/**
 * Elimina jugadores duplicados por ID y conserva el objeto con
 * mayor probabilidad. Devuelve la lista ordenada de mayor a menor.
 *
 * Se utiliza tanto para la solución durante la partida como para
 * ordenar las alternativas de la revisión final.
 */
function getUniquePlayersByPopularity(players) {
  const unique = new Map();

  for (const player of Array.isArray(players) ? players : []) {
    const id = getPlayerId(player);

    if (!id) continue;

    const previous = unique.get(id);

    if (!previous || getPopularity(player) > getPopularity(previous)) {
      unique.set(id, player);
    }
  }

  return [...unique.values()].sort((a, b) => {
    const popularityDifference = getPopularity(b) - getPopularity(a);

    if (popularityDifference !== 0) {
      return popularityDifference;
    }

    return getPlayerId(a).localeCompare(getPlayerId(b));
  });
}

/* =========================================================
   PRECOMPUTED CONTENT
========================================================= */

function hasValidPrecomputedContent(content) {
  const payload = unwrapContent(content)?.payload;

  if (
    !Array.isArray(payload?.rows) ||
    payload.rows.length !== 3 ||
    !Array.isArray(payload?.cols) ||
    payload.cols.length !== 3 ||
    !payload.validPlayers ||
    typeof payload.validPlayers !== "object"
  ) {
    return false;
  }

  return getCellKeys().every((key) => {
    const players = payload.validPlayers[key];

    return (
      Array.isArray(players) &&
      players.some((player) => Boolean(getPlayerId(player)))
    );
  });
}

/* =========================================================
   DISTINCT SOLUTION
========================================================= */

/**
 * Construye una asignación de jugadores distintos para las casillas.
 *
 * Respeta:
 * - Los candidatos válidos de cada casilla.
 * - Los jugadores excluidos.
 * - La unicidad de los jugadores asignados.
 * - La popularidad como criterio de optimización.
 *
 * Devuelve null si no existe una asignación completa.
 *
 * Esta función mantiene la unicidad durante la partida.
 * La revisión final utiliza getReviewOptions y no necesita
 * una asignación global de jugadores distintos.
 */
function buildDistinctSolutionMap(
  validPlayersMap,
  excludedIds = new Set(),
  requestedCellKeys = getCellKeys(),
) {
  const cellKeys = [...requestedCellKeys];

  if (cellKeys.length === 0) return {};

  const excluded = new Set([...excludedIds].map(normalizeId).filter(Boolean));

  const candidatesByCell = new Map();
  const playersById = new Map();

  for (const key of cellKeys) {
    const validPlayers = validPlayersMap?.[key];

    if (!Array.isArray(validPlayers) || validPlayers.length === 0) {
      return null;
    }

    const candidates = new Map();

    for (const player of validPlayers) {
      const id = getPlayerId(player);

      if (!id || excluded.has(id)) continue;

      const previous = candidates.get(id);

      if (!previous || getPopularity(player) > getPopularity(previous)) {
        candidates.set(id, player);
      }

      const previousGlobal = playersById.get(id);

      if (
        !previousGlobal ||
        getPopularity(player) > getPopularity(previousGlobal)
      ) {
        playersById.set(id, player);
      }
    }

    if (candidates.size === 0) return null;

    candidatesByCell.set(key, candidates);
  }

  const players = [...playersById.entries()].map(([id, player]) => ({
    id,
    popularity: getPopularity(player),
  }));

  const cellCount = cellKeys.length;
  const playerCount = players.length;

  if (playerCount < cellCount) return null;

  const maxPopularity = Math.max(
    0,
    ...players.map((player) => player.popularity),
  );

  const FORBIDDEN_COST = 1e12;

  const costs = cellKeys.map((key) => {
    const candidates = candidatesByCell.get(key);

    return players.map((player) => {
      const candidate = candidates.get(player.id);

      if (!candidate) return FORBIDDEN_COST;

      return maxPopularity - getPopularity(candidate);
    });
  });

  /*
   * Algoritmo húngaro:
   * filas = casillas;
   * columnas = jugadores.
   */
  const u = Array(cellCount + 1).fill(0);
  const v = Array(playerCount + 1).fill(0);
  const p = Array(playerCount + 1).fill(0);
  const way = Array(playerCount + 1).fill(0);

  for (let i = 1; i <= cellCount; i++) {
    p[0] = i;

    let j0 = 0;

    const minv = Array(playerCount + 1).fill(Infinity);
    const used = Array(playerCount + 1).fill(false);

    do {
      used[j0] = true;

      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;

      for (let j = 1; j <= playerCount; j++) {
        if (used[j]) continue;

        const current = costs[i0 - 1][j - 1] - u[i0] - v[j];

        if (current < minv[j]) {
          minv[j] = current;
          way[j] = j0;
        }

        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }

      if (!Number.isFinite(delta)) return null;

      for (let j = 0; j <= playerCount; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else if (j > 0) {
          minv[j] -= delta;
        }
      }

      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];

      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const solutionMap = {};

  for (let j = 1; j <= playerCount; j++) {
    if (p[j] === 0) continue;

    const cellIndex = p[j] - 1;
    const playerIndex = j - 1;

    const key = cellKeys[cellIndex];
    const playerId = players[playerIndex].id;
    const cost = costs[cellIndex][playerIndex];

    if (cost >= FORBIDDEN_COST) return null;

    const candidate = candidatesByCell.get(key)?.get(playerId);

    if (!candidate) return null;

    solutionMap[key] = candidate;
  }

  if (cellKeys.some((key) => !solutionMap[key])) {
    return null;
  }

  const assignedIds = cellKeys.map((key) => getPlayerId(solutionMap[key]));

  if (
    assignedIds.some((id) => !id || excluded.has(id)) ||
    new Set(assignedIds).size !== cellCount
  ) {
    return null;
  }

  for (const key of cellKeys) {
    const id = getPlayerId(solutionMap[key]);

    const isValid = (validPlayersMap[key] || []).some(
      (player) => getPlayerId(player) === id,
    );

    if (!isValid) return null;
  }

  return solutionMap;
}

/* =========================================================
   REMAINING CELLS
========================================================= */

function getRemainingCellKeys(state) {
  const keys = [];

  for (let row = 0; row < (state?.grid || []).length; row++) {
    for (let col = 0; col < (state.grid[row] || []).length; col++) {
      if (state.grid[row][col]?.player) continue;

      keys.push(getCellKey(row, col));
    }
  }

  return keys;
}

function getRemainingValidPlayersMap(state, cellKeys) {
  const map = {};

  for (const key of cellKeys) {
    const position = parseCellKey(key);

    if (!position) {
      map[key] = [];
      continue;
    }

    const { row, col } = position;

    map[key] = Array.isArray(state.grid?.[row]?.[col]?.validPlayers)
      ? state.grid[row][col].validPlayers
      : [];
  }

  return map;
}

/* =========================================================
   FORCED PLACEMENT
========================================================= */

/**
 * Normaliza las casillas posibles.
 *
 * Admite:
 * - ["0-1", "1-2"]
 * - [{ row: 0, col: 1 }, { row: 1, col: 2 }]
 *
 * Devuelve posiciones { row, col } sin duplicados.
 */
function normalizePossibleCells(possibleCells) {
  const result = [];
  const seen = new Set();

  for (const cell of Array.isArray(possibleCells) ? possibleCells : []) {
    let position = null;

    if (typeof cell === "string") {
      position = parseCellKey(cell);
    } else if (Number.isInteger(cell?.row) && Number.isInteger(cell?.col)) {
      position = {
        row: cell.row,
        col: cell.col,
      };
    }

    if (!position) continue;

    const { row, col } = position;

    if (row < 0 || row > 2 || col < 0 || col > 2) continue;

    const key = getCellKey(row, col);

    if (seen.has(key)) continue;

    seen.add(key);
    result.push({ row, col });
  }

  return result;
}

/**
 * Determina si un jugador debe colocarse automáticamente.
 *
 * Reglas:
 * 1. Si solo tiene una casilla válida, esa casilla es obligatoria.
 * 2. Si una casilla pendiente tiene un único candidato disponible y
 *    ese candidato es el jugador seleccionado, esa casilla es obligatoria.
 * 3. Comprueba si cada ubicación posible permite completar las casillas
 *    restantes con jugadores distintos.
 * 4. Si solo una ubicación permite completar la grilla, la fuerza.
 * 5. Si hay varias ubicaciones viables, devuelve null para permitir elegir.
 */
export function getForcedPlacement(player, possibleCells, state) {
  const playerId = getPlayerId(player);

  if (!playerId || !state?.grid) return null;

  const usedIds = getUsedPlayerIds(state);

  if (usedIds.has(playerId)) return null;

  const possible = normalizePossibleCells(possibleCells).filter(
    ({ row, col }) => {
      const cell = state.grid?.[row]?.[col];

      if (!cell || cell.player) return false;

      return (cell.validPlayers || []).some(
        (candidate) => getPlayerId(candidate) === playerId,
      );
    },
  );

  if (possible.length === 0) return null;

  // Primera regla: solo hay una casilla válida para el jugador.
  if (possible.length === 1) {
    return possible[0];
  }

  /*
   * Sin respuestas precalculadas no se puede comprobar globalmente
   * la asignación de los candidatos de todas las casillas.
   */
  if (!state.hasPrecomputedAnswers) {
    return null;
  }

  const remainingCellKeys = getRemainingCellKeys(state);

  const validPlayersMap = getRemainingValidPlayersMap(state, remainingCellKeys);

  /*
   * Segunda regla: buscamos casillas con exactamente un candidato
   * disponible después de excluir a los jugadores ya utilizados.
   */
  const singletonCells = [];

  for (const key of remainingCellKeys) {
    const available = getUniquePlayersByPopularity(
      (validPlayersMap[key] || []).filter((candidate) => {
        const candidateId = getPlayerId(candidate);

        return candidateId && !usedIds.has(candidateId);
      }),
    );

    if (available.length === 1) {
      singletonCells.push({
        key,
        playerId: getPlayerId(available[0]),
      });
    }
  }

  const forcedSingletons = singletonCells.filter(
    (cell) => cell.playerId === playerId,
  );

  if (forcedSingletons.length === 1) {
    const forcedPosition = parseCellKey(forcedSingletons[0].key);

    if (
      forcedPosition &&
      possible.some(
        (cell) =>
          cell.row === forcedPosition.row && cell.col === forcedPosition.col,
      )
    ) {
      return forcedPosition;
    }
  }

  /*
   * Tercera regla: comprobación global.
   *
   * Para cada ubicación posible del jugador seleccionado:
   * - Reservamos esa casilla.
   * - Excluimos al jugador de las demás.
   * - Comprobamos si el resto puede completarse con jugadores distintos.
   */
  const viablePlacements = [];

  for (const placement of possible) {
    const placementKey = getCellKey(placement.row, placement.col);

    const remainingAfterPlacement = remainingCellKeys.filter(
      (key) => key !== placementKey,
    );

    const excludedAfterPlacement = new Set([...usedIds, playerId]);

    const solution = buildDistinctSolutionMap(
      validPlayersMap,
      excludedAfterPlacement,
      remainingAfterPlacement,
    );

    if (solution) {
      viablePlacements.push(placement);
    }
  }

  if (viablePlacements.length === 1) {
    return viablePlacements[0];
  }

  return null;
}

/* =========================================================
   FINAL REVIEW: TWO BEST OPTIONS PER CELL
========================================================= */

/**
 * Calcula las dos opciones que se mostrarán al finalizar.
 *
 * Casilla ocupada:
 * - Principal: el jugador elegido por el usuario.
 * - Alternativa: el jugador válido con mayor popularidad que sea distinto.
 *
 * Casilla vacía:
 * - Principal: el candidato válido con mayor popularidad.
 * - Alternativa: el segundo candidato válido con mayor popularidad.
 *
 * Importante: no se excluyen jugadores utilizados en otros cuadrantes.
 * Cada casilla se evalúa de manera independiente.
 */
function getReviewOptions(cell) {
  const candidates = getUniquePlayersByPopularity(cell?.validPlayers);

  const placedPlayer = cell?.player || null;
  const placedPlayerId = getPlayerId(placedPlayer);

  if (placedPlayer) {
    const alternativePlayer =
      candidates.find(
        (candidate) => getPlayerId(candidate) !== placedPlayerId,
      ) || null;

    return {
      reviewPlayer: placedPlayer,
      alternativePlayer,
      reviewOptions: [placedPlayer, alternativePlayer].filter(Boolean),
    };
  }

  // Si hay candidatos válidos, estos siempre tienen prioridad.
  // solutionPlayer queda como fallback para datos incompletos.
  const primaryPlayer = candidates[0] || cell?.solutionPlayer || null;

  const primaryPlayerId = getPlayerId(primaryPlayer);

  const alternativePlayer =
    candidates.find(
      (candidate) => getPlayerId(candidate) !== primaryPlayerId,
    ) || null;

  return {
    reviewPlayer: primaryPlayer,
    alternativePlayer,
    reviewOptions: [primaryPlayer, alternativePlayer].filter(Boolean),
  };
}

/**
 * Construye la grilla final sin imponer unicidad entre cuadrantes.
 *
 * No modifica cell.player ni cell.validPlayers.
 */
function buildFinalReviewGrid(state) {
  return (state.grid || []).map((row) =>
    row.map((cell) => ({
      ...cell,
      ...getReviewOptions(cell),
    })),
  );
}

/* =========================================================
   REBUILD SOLUTION ON LOSS
========================================================= */

function rebuildRemainingSolutions(state) {
  if (!state?.hasPrecomputedAnswers || !Array.isArray(state.grid)) {
    return state;
  }

  const remainingCellKeys = getRemainingCellKeys(state);

  const validPlayersMap = getRemainingValidPlayersMap(state, remainingCellKeys);

  const excludedIds = getUsedPlayerIds(state);

  if (remainingCellKeys.length === 0) return state;

  const remainingSolutionMap = buildDistinctSolutionMap(
    validPlayersMap,
    excludedIds,
    remainingCellKeys,
  );

  const newGrid = state.grid.map((row) => row.map((cell) => ({ ...cell })));

  if (remainingSolutionMap) {
    for (const key of remainingCellKeys) {
      const position = parseCellKey(key);

      if (!position) continue;

      const { row, col } = position;

      newGrid[row][col] = {
        ...newGrid[row][col],
        solutionPlayer: remainingSolutionMap[key],
      };
    }
  } else {
    console.warn(
      "[Grid] No se pudo reconstruir una solución completa para las casillas pendientes.",
    );
  }

  return {
    ...state,
    grid: newGrid,
  };
}

/* =========================================================
   GRID BUILDERS
========================================================= */

function getGameType(gameDefinition) {
  return (
    gameDefinition?.entityType ||
    (gameDefinition?.gameType === "grid-mixed"
      ? "mixed"
      : gameDefinition?.gameType === "grid-leagues"
        ? "competitions"
        : "clubs")
  );
}

function buildGrid(solutionMap, validPlayersMap = null) {
  const grid = createEmptyGrid(3);

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const key = getCellKey(row, col);

      const validPlayers = Array.isArray(validPlayersMap?.[key])
        ? validPlayersMap[key]
        : [];

      grid[row][col] = {
        ...grid[row][col],
        solutionPlayer: solutionMap?.[key] || validPlayers[0] || null,
        validPlayers,
        alternativePlayer: null,
        reviewPlayer: null,
        reviewOptions: [],
      };
    }
  }

  return grid;
}

function buildEndResult({ state, win }) {
  /*
   * Al perder, reconstruimos una solución válida para las casillas
   * pendientes. Al ganar, preservamos el estado resuelto.
   *
   * La revisión final se construye en ambos casos de la misma manera.
   */
  const finalState = win ? state : rebuildRemainingSolutions(state);

  const reviewGrid = buildFinalReviewGrid(finalState);

  return {
    win,
    errors: finalState.errors || 0,
    gameData: {
      ...finalState,
      grid: reviewGrid,
      reviewEnabled: true,
    },
  };
}

/* =========================================================
   VALIDATION HELPERS
========================================================= */

function isValidPlayerForCell({ player, row, col, state, context }) {
  const playerId = getPlayerId(player);

  if (!playerId) return false;

  const cell = state.grid?.[row]?.[col];

  if (!cell || cell.player) return false;

  if (context?.hasPrecomputedAnswers) {
    return (cell.validPlayers || []).some(
      (validPlayer) => getPlayerId(validPlayer) === playerId,
    );
  }

  const strategy = getStrategy(getGameType(context?.gameDefinition));

  return strategy.validate(
    player,
    state.rows[row],
    state.cols[col],
    context?.datasets || {},
  );
}

function getPossibleCellsForPlayer(player, state, context) {
  const possible = [];

  for (let row = 0; row < (state?.grid || []).length; row++) {
    for (let col = 0; col < (state.grid[row] || []).length; col++) {
      if (
        isValidPlayerForCell({
          player,
          row,
          col,
          state,
          context,
        })
      ) {
        possible.push({ row, col });
      }
    }
  }

  return possible;
}

/* =========================================================
   GRID LOGIC
========================================================= */

export const gridLogic = {
  setup({ datasets, gameDefinition, mode, content, scope }) {
    const players = datasets?.players || [];

    const gameType = getGameType(gameDefinition);

    const scopeContext = getScopeContext({
      datasets,
      scope,
      gameDefinition,
      content,
    });

    const isClubScope = scopeContext === "club";

    const hasPrecomputedAnswers = hasValidPrecomputedContent(content);

    let rows;
    let cols;
    let solutionMap;
    let validPlayersMap = null;

    if (!isClubScope && hasPrecomputedAnswers) {
      const payload = unwrapContent(content).payload;

      rows = payload.rows;
      cols = payload.cols;
      validPlayersMap = payload.validPlayers;

      solutionMap = buildDistinctSolutionMap(validPlayersMap);

      if (!solutionMap) {
        throw new Error(
          "No se pudo construir una solución con nueve jugadores distintos.",
        );
      }
    } else if (isClubScope) {
      const result = generateGrid({
        players,
        datasets,
        gameType,
      });

      if (!result?.solutionMap) {
        throw new Error("No se pudo generar la grilla.");
      }

      rows = result.rows;
      cols = result.cols;
      solutionMap = result.solutionMap;
    } else {
      throw new Error(
        "Este scope necesita una grilla del backend con respuestas válidas.",
      );
    }

    const initialLives = mode?.type === "lives" ? (mode.baseValue ?? 3) : 3;

    return {
      state: {
        grid: buildGrid(solutionMap, validPlayersMap),
        rows,
        cols,
        usedPlayers: [],
        errors: 0,
        lives: initialLives,
        maxLives: initialLives,
        startedAt: now(),
        finishedAt: null,
        duration: 0,
        input: "",
        hasPrecomputedAnswers,
        placementWarning: null,
        reviewEnabled: false,
      },

      context: {
        mode,
        gameDefinition,
        datasets,
        scopeContext,
        isClubScope,
        hasPrecomputedAnswers,
      },
    };
  },

  resolver({ action, state, context }) {
    if (action.type === "TIME_END") {
      const endedAt = now();

      const finalState = {
        ...state,
        finishedAt: endedAt,
        duration: Math.floor((endedAt - state.startedAt) / 1000),
      };

      return {
        phase: "END",
        result: buildEndResult({
          state: finalState,
          win: false,
        }),
      };
    }

    if (action.type !== "SUBMIT_PLAYER") {
      return { state, context };
    }

    const payload = action.payload || {};

    const player = payload.player;
    let { row, col } = payload;

    const { forceFail } = payload;

    if (state.lives <= 0) {
      return {
        phase: "END",
        result: buildEndResult({
          state,
          win: false,
        }),
      };
    }

    const loseLife = (draft) => {
      const lives = Math.max(0, (draft.lives ?? 3) - 1);

      const currentTime = now();

      const nextState = {
        ...draft,
        errors: (draft.errors ?? 0) + 1,
        lives,
        placementWarning: null,
        duration: Math.floor((currentTime - draft.startedAt) / 1000),
      };

      if (lives <= 0) {
        return {
          phase: "END",
          result: buildEndResult({
            state: {
              ...nextState,
              finishedAt: currentTime,
            },
            win: false,
          }),
        };
      }

      return {
        state: nextState,
        context,
      };
    };

    if (forceFail) {
      return loseLife(state);
    }

    const playerId = getPlayerId(player);

    if (!playerId) {
      return loseLife(state);
    }

    const usedPlayerIds = getUsedPlayerIds(state);

    // La unicidad se mantiene durante la partida.
    if (usedPlayerIds.has(playerId)) {
      return { state, context };
    }

    /*
     * Primero comprobamos si existe una colocación forzada,
     * incluso cuando la interfaz ya envió row/col.
     */
    const possibleCells = getPossibleCellsForPlayer(player, state, context);

    const forcedPlacement = getForcedPlacement(player, possibleCells, state);

    if (forcedPlacement) {
      row = forcedPlacement.row;
      col = forcedPlacement.col;
    } else if (!Number.isInteger(row) || !Number.isInteger(col)) {
      return {
        state: {
          ...state,
          placementWarning:
            "Este jugador puede colocarse en varias casillas. Elegí una.",
        },
        context,
      };
    }

    if (
      !Number.isInteger(row) ||
      !Number.isInteger(col) ||
      !state.grid?.[row]?.[col]
    ) {
      return loseLife(state);
    }

    const requestedCell = state.grid[row][col];

    if (requestedCell.player) {
      return { state, context };
    }

    /*
     * Validamos la casilla final después de resolver la colocación.
     * Nunca asignamos un jugador a una casilla no válida.
     */
    const valid = isValidPlayerForCell({
      player,
      row,
      col,
      state,
      context,
    });

    if (!valid) {
      return loseLife(state);
    }

    const newGrid = state.grid.map((gridRow) =>
      gridRow.map((cell) => ({ ...cell })),
    );

    newGrid[row][col] = {
      ...newGrid[row][col],
      player,
    };

    const completed = newGrid.flat().filter((cell) => cell.player).length;

    const total = newGrid.flat().length;
    const isWin = completed === total;

    const currentTime = now();

    const nextState = {
      ...state,
      grid: newGrid,
      usedPlayers: [...(state.usedPlayers || []), playerId],
      placementWarning: null,
      duration: Math.floor((currentTime - state.startedAt) / 1000),
    };

    if (isWin) {
      return {
        phase: "END",
        result: buildEndResult({
          state: {
            ...nextState,
            finishedAt: currentTime,
          },
          win: true,
        }),
      };
    }

    return {
      state: nextState,
      context,
    };
  },
};
