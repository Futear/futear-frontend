"use client";

import { useState, useCallback, useMemo } from "react";

import {
  Shield,
  Trophy,
  Flag,
  Goal,
  Handshake,
  Shirt,
  MapPinned,
} from "lucide-react";

import GameModeIndicator from "@/components/GameModeIndicator";
import PlayerAutocomplete from "@/components/player-autocomplete";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/* =========================================================
   NORMALIZE ID
========================================================= */

function normalizeId(id) {
  if (id === null || id === undefined || id === "") return null;

  if (typeof id === "string") {
    return id.trim().toLowerCase();
  }

  if (typeof id === "number") {
    return String(id);
  }

  if (typeof id === "object") {
    const raw =
      id._id ??
      id.id ??
      id.value ??
      id.$oid ??
      (typeof id.toHexString === "function" ? id.toHexString() : null);

    if (raw != null) return normalizeId(raw);

    if (typeof id.toString === "function") {
      const result = id.toString();

      if (result && result !== "[object Object]") {
        return result.trim().toLowerCase();
      }
    }

    return null;
  }

  return String(id).trim().toLowerCase();
}

/* =========================================================
   HELPERS
========================================================= */

function unique(arr = []) {
  return [...new Set(arr.filter(Boolean))];
}

function normalizeSearchText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function getPlayerId(player) {
  if (player == null) return null;

  if (typeof player !== "object") {
    return normalizeId(player);
  }

  return normalizeId(player._id ?? player.id);
}

function getUsedPlayerIds(state) {
  const used = new Set(
    (state?.usedPlayers || []).map(normalizeId).filter(Boolean),
  );

  for (const row of state?.grid || []) {
    for (const cell of row || []) {
      const playerId = getPlayerId(cell?.player);

      if (playerId) used.add(playerId);
    }
  }

  return used;
}

/**
 * Prioriza la probabilidad específica del candidato.
 * Usa popularityScore/popularity como fallback.
 */
function getPlayerPopularity(player) {
  if (!player || typeof player !== "object") return null;

  const possibleValues = [
    player.probability,
    player.popularityProbability,
    player.popularityScore,
    player.popularity?.score,
    player.popularity,
  ];

  for (const value of possibleValues) {
    if (value === null || value === undefined || value === "") continue;

    const parsed = Number(value);

    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }

  return null;
}

/**
 * Obtiene los candidatos de una casilla, sin duplicados por ID.
 * Si un jugador está repetido, conserva el objeto con mayor probabilidad.
 */
function getCellValidPlayers(cell) {
  if (!Array.isArray(cell?.validPlayers)) return [];

  const result = new Map();

  for (const player of cell.validPlayers) {
    const playerId = getPlayerId(player);

    if (!playerId) continue;

    const normalizedPlayer =
      typeof player === "object" ? player : { _id: playerId };

    const previous = result.get(playerId);

    const currentPopularity = getPlayerPopularity(normalizedPlayer);
    const previousPopularity = getPlayerPopularity(previous);

    if (!previous || (currentPopularity ?? -1) > (previousPopularity ?? -1)) {
      result.set(playerId, normalizedPlayer);
    }
  }

  return [...result.entries()].map(([id, player]) => ({
    id,
    player,
  }));
}

/**
 * Orden determinista de mayor a menor probabilidad.
 * Los candidatos sin una probabilidad numérica quedan al final.
 */
function sortPlayersByPopularity(players) {
  return [...players].sort((a, b) => {
    const popularityA = getPlayerPopularity(a);
    const popularityB = getPlayerPopularity(b);

    if (popularityA === null && popularityB === null) {
      return String(getPlayerId(a)).localeCompare(String(getPlayerId(b)));
    }

    if (popularityA === null) return 1;
    if (popularityB === null) return -1;

    if (popularityA !== popularityB) {
      return popularityB - popularityA;
    }

    return String(getPlayerId(a)).localeCompare(String(getPlayerId(b)));
  });
}

/* =========================================================
   FINAL REVIEW
========================================================= */

/**
 * Devuelve las dos opciones finales de cada casilla.
 *
 * CASILLA OCUPADA:
 * - Principal: el jugador que colocó el usuario.
 * - Alternativa: el candidato válido más popular que sea distinto.
 *
 * CASILLA VACÍA:
 * - Principal: el candidato válido más popular.
 * - Alternativa: el segundo candidato válido más popular.
 *
 * Cada casilla se procesa de manera independiente.
 * No se excluyen jugadores por aparecer en otro cuadrante.
 *
 * No se confía en alternativePlayer almacenado previamente porque
 * puede estar desactualizado o no ser la alternativa más popular.
 */
function getCellReviewPlayers(cell, isGameFinished) {
  if (!isGameFinished) {
    return {
      primaryPlayer: cell?.player || null,
      alternativePlayer: null,
    };
  }

  const candidates = sortPlayersByPopularity(
    getCellValidPlayers(cell).map(({ player }) => player),
  );

  const placedPlayer = cell?.player || null;

  // Si el usuario colocó un jugador, siempre se conserva como principal.
  if (placedPlayer) {
    const placedId = getPlayerId(placedPlayer);

    const alternativePlayer =
      candidates.find((candidate) => getPlayerId(candidate) !== placedId) ||
      null;

    return {
      primaryPlayer: placedPlayer,
      alternativePlayer,
    };
  }

  /*
   * Casilla vacía: los dos primeros candidatos válidos ordenados
   * por popularidad. No se usa solutionPlayer para desplazar al
   * candidato más popular.
   */
  if (candidates.length > 0) {
    return {
      primaryPlayer: candidates[0],
      alternativePlayer: candidates[1] || null,
    };
  }

  /*
   * Fallback para grillas que no traen validPlayers.
   * En ese caso no se pueden inventar alternativas: mostramos la
   * solución disponible si existe, pero sin una segunda opción falsa.
   */
  return {
    primaryPlayer: cell?.reviewPlayer || cell?.solutionPlayer || null,
    alternativePlayer: null,
  };
}

/* =========================================================
   FORCED PLACEMENT
========================================================= */

/**
 * Normaliza una entrada de casilla.
 *
 * Se aceptan tanto casillas simples como entradas con estructura:
 * { key, r, c, cell }.
 */
function normalizeCellEntry(entry, index = 0) {
  if (!entry) return null;

  const cell = entry.cell || entry;
  const r = Number.isInteger(entry.r) ? entry.r : null;
  const c = Number.isInteger(entry.c) ? entry.c : null;

  const key =
    entry.key ?? (r !== null && c !== null ? `${r}-${c}` : `cell-${index}`);

  return {
    ...entry,
    key,
    r,
    c,
    cell,
  };
}

/**
 * Comprueba si las casillas pendientes pueden recibir jugadores distintos.
 *
 * - Cada casilla debe tener candidatos disponibles.
 * - Un mismo jugador no puede cubrir dos casillas durante la partida.
 * - Los jugadores excluidos no se pueden asignar.
 */
function hasDistinctCompletion(cells, excludedIds = new Set()) {
  if (!Array.isArray(cells) || cells.length === 0) return true;

  const normalizedExcludedIds = new Set(
    [...excludedIds].map(normalizeId).filter(Boolean),
  );

  const candidatesByCell = new Map();
  const normalizedCells = [];

  for (let index = 0; index < cells.length; index++) {
    const entry = normalizeCellEntry(cells[index], index);

    if (!entry) return false;

    const candidates = new Set(
      getCellValidPlayers(entry.cell)
        .map(({ id }) => normalizeId(id))
        .filter((id) => id && !normalizedExcludedIds.has(id)),
    );

    if (candidates.size === 0) return false;

    candidatesByCell.set(entry.key, candidates);
    normalizedCells.push(entry);
  }

  // Procesar primero las casillas con menos candidatos.
  const orderedCells = [...normalizedCells].sort(
    (a, b) =>
      candidatesByCell.get(a.key).size - candidatesByCell.get(b.key).size,
  );

  // playerId -> key de la casilla que tiene asignada.
  const assignedPlayerToCell = new Map();

  function tryAssign(cellKey, visitedPlayers) {
    const candidates = candidatesByCell.get(cellKey);

    if (!candidates) return false;

    for (const playerId of candidates) {
      if (visitedPlayers.has(playerId)) continue;

      visitedPlayers.add(playerId);

      const previousCell = assignedPlayerToCell.get(playerId);

      if (!previousCell || tryAssign(previousCell, visitedPlayers)) {
        assignedPlayerToCell.set(playerId, cellKey);
        return true;
      }
    }

    return false;
  }

  for (const entry of orderedCells) {
    if (!tryAssign(entry.key, new Set())) {
      return false;
    }
  }

  return true;
}

/**
 * Devuelve { r, c } solamente cuando existe una ubicación obligatoria.
 *
 * Sin respuestas precalculadas, solo fuerza el caso de una única
 * casilla válida.
 */
function getForcedPlacementForUI(player, possibleCells, state) {
  const playerId = getPlayerId(player);

  if (
    !playerId ||
    !Array.isArray(possibleCells) ||
    !Array.isArray(state?.grid)
  ) {
    return null;
  }

  const usedIds = getUsedPlayerIds(state);

  if (usedIds.has(playerId)) return null;

  const normalizedPossible = possibleCells.filter(({ r, c }) => {
    const cell = state?.grid?.[r]?.[c];

    if (!cell || cell.player) return false;

    if (!state.hasPrecomputedAnswers) return true;

    return getCellValidPlayers(cell).some(({ id }) => id === playerId);
  });

  if (normalizedPossible.length === 0) return null;

  if (normalizedPossible.length === 1) {
    return normalizedPossible[0];
  }

  if (!state.hasPrecomputedAnswers) {
    return null;
  }

  const remainingCells = [];

  for (let r = 0; r < state.grid.length; r++) {
    for (let c = 0; c < (state.grid[r] || []).length; c++) {
      const cell = state.grid[r][c];

      if (!cell || cell.player) continue;

      remainingCells.push({
        key: `${r}-${c}`,
        r,
        c,
        cell,
      });
    }
  }

  /*
   * Si el jugador es el único candidato disponible para una casilla,
   * no debemos gastarlo en otro cuadrante.
   */
  const forcedBySingleton = remainingCells.filter((entry) => {
    const availableCandidates = getCellValidPlayers(entry.cell).filter(
      ({ id }) => !usedIds.has(id),
    );

    return (
      availableCandidates.length === 1 && availableCandidates[0].id === playerId
    );
  });

  if (forcedBySingleton.length > 0) {
    const matchingForcedCells = forcedBySingleton.filter((entry) =>
      normalizedPossible.some(
        (possible) => possible.r === entry.r && possible.c === entry.c,
      ),
    );

    if (matchingForcedCells.length === 1) {
      return {
        r: matchingForcedCells[0].r,
        c: matchingForcedCells[0].c,
      };
    }
  }

  /*
   * Probamos cada ubicación y verificamos si el resto de las casillas
   * puede completarse con jugadores distintos.
   */
  const viablePlacements = [];

  for (const placement of normalizedPossible) {
    const placementKey = `${placement.r}-${placement.c}`;

    const remainingAfterPlacement = remainingCells.filter(
      (entry) => entry.key !== placementKey,
    );

    const excludedAfterPlacement = new Set([...usedIds, playerId]);

    if (
      hasDistinctCompletion(remainingAfterPlacement, excludedAfterPlacement)
    ) {
      viablePlacements.push(placement);
    }
  }

  if (viablePlacements.length === 1) {
    return viablePlacements[0];
  }

  return null;
}

/* =========================================================
   NATIONALITY
========================================================= */

function getNationalityData(constraint) {
  return {
    name:
      constraint?.label || constraint?.name || constraint?.country || "Unknown",
    flagImage:
      constraint?.flagImage || constraint?.logoUrl || constraint?.flag || null,
  };
}

/* =========================================================
   ENTITY EXTRACTORS
========================================================= */

function extractClubIds(player) {
  const direct = (player?.clubs || []).map((club) =>
    normalizeId(
      typeof club === "object"
        ? club._id || club.id || club.clubId || club.value
        : club,
    ),
  );

  const validDirect = unique(direct);

  if (validDirect.length > 0) {
    return validDirect;
  }

  const fromCareer = [];

  for (const item of player?.careerHistory || []) {
    if (item?.clubId) {
      fromCareer.push(normalizeId(item.clubId));
    }
  }

  return unique(fromCareer);
}

function extractLeagueIds(player) {
  const direct = [
    ...(player?.leagues || []),
    ...(player?.competitions || []),
  ].map((competition) =>
    normalizeId(
      typeof competition === "object"
        ? competition._id ||
            competition.id ||
            competition.competitionId ||
            competition.leagueId ||
            competition.value
        : competition,
    ),
  );

  const validDirect = unique(direct);

  if (validDirect.length > 0) {
    return validDirect;
  }

  const fromCareer = [];

  for (const item of player?.careerHistory || []) {
    if (item?.leagueId) {
      fromCareer.push(normalizeId(item.leagueId));
    }

    if (item?.competitionId) {
      fromCareer.push(normalizeId(item.competitionId));
    }
  }

  return unique(fromCareer);
}

function extractPositionIds(player) {
  return unique(
    (player?.positions || [])
      .map((position) =>
        normalizeId(
          typeof position === "object"
            ? position._id || position.id || position.name || position.value
            : position,
        ),
      )
      .filter(Boolean),
  );
}

function extractNationalityIds(player) {
  const nationalities = [
    ...(player?.nationalities || []),
    ...(player?.nationality ? [player.nationality] : []),
  ];

  return unique(
    nationalities
      .map((nationality) =>
        normalizeId(
          typeof nationality === "string"
            ? nationality
            : nationality?.name ||
                nationality?.country ||
                nationality?._id ||
                nationality?.id,
        ),
      )
      .filter(Boolean),
  );
}

function extractTrophyIds(player) {
  return unique(
    (player?.trophies || [])
      .map((trophy) =>
        normalizeId(
          typeof trophy === "string"
            ? trophy
            : trophy?.name || trophy?._id || trophy?.id || trophy?.value,
        ),
      )
      .filter(Boolean),
  );
}

/* =========================================================
   CLUB STATS
========================================================= */

function normalizeClubStats(player) {
  const raw = player?.clubStats;

  if (!raw) return [];

  if (!Array.isArray(raw) && typeof raw === "object") {
    return Object.values(raw).filter(Boolean);
  }

  if (Array.isArray(raw)) {
    return raw.filter(Boolean);
  }

  return [];
}

function extractClubStatsIds(player) {
  const stats = normalizeClubStats(player);
  const ids = [];

  for (const stat of stats) {
    if (!stat) continue;

    const clubId = normalizeId(stat.clubId || stat.club?._id || stat.club?.id);

    if (!clubId) continue;

    const goals = Number(stat.goals) || 0;
    const assists = Number(stat.assists) || 0;
    const matches = Number(stat.matches ?? stat.appearances) || 0;

    const addStat = (statType, threshold) => {
      ids.push(`clubstat:${clubId}:${statType}:${threshold}`);
    };

    if (goals >= 10) addStat("goals", 10);
    if (goals >= 25) addStat("goals", 25);
    if (goals >= 50) addStat("goals", 50);

    if (assists >= 10) addStat("assists", 10);
    if (assists >= 25) addStat("assists", 25);

    if (matches >= 50) addStat("apps", 50);
    if (matches >= 100) addStat("apps", 100);
    if (matches >= 200) addStat("apps", 200);
  }

  return unique(ids);
}

function extractMixedIds(player) {
  return unique([
    ...extractClubIds(player),
    ...extractLeagueIds(player),
    ...extractPositionIds(player),
    ...extractNationalityIds(player),
    ...extractTrophyIds(player),
    ...extractClubStatsIds(player),
  ]);
}

/* =========================================================
   GET IDS BY TYPE
========================================================= */

function getPlayerEntityIds(player, entityType = "clubs") {
  switch (entityType) {
    case "competitions":
    case "leagues":
      return extractLeagueIds(player);

    case "mixed":
      return extractMixedIds(player);

    case "clubs":
    default:
      return extractClubIds(player);
  }
}

/* =========================================================
   MATCH ENTITY
========================================================= */

function matchesMixedCell(playerIds, rowId, colId) {
  if (!rowId || !colId) return false;

  if (playerIds.includes(rowId) && playerIds.includes(colId)) {
    return true;
  }

  for (const id of playerIds) {
    const match = id.match(/^clubstat:([^:]+):(goals|assists|apps):(\d+)$/i);

    if (!match) continue;

    const clubId = normalizeId(match[1]);

    if (
      (rowId === clubId && colId === id) ||
      (colId === clubId && rowId === id)
    ) {
      return true;
    }
  }

  return false;
}

/* =========================================================
   PRECOMPUTED CELL VALIDATION
========================================================= */

function isPlayerValidForCell({
  player,
  cell,
  row,
  col,
  state,
  entityType,
  playerEntities,
}) {
  if (!player || !cell) return false;

  if (state?.hasPrecomputedAnswers) {
    const playerId = getPlayerId(player);

    if (!playerId) return false;

    const validPlayers = Array.isArray(cell.validPlayers)
      ? cell.validPlayers
      : [];

    return validPlayers.some(
      (validPlayer) => getPlayerId(validPlayer) === playerId,
    );
  }

  const rowId = normalizeId(state?.rows?.[row]?.value);
  const colId = normalizeId(state?.cols?.[col]?.value);

  if (!rowId || !colId) return false;

  if (entityType === "mixed") {
    return matchesMixedCell(playerEntities, rowId, colId);
  }

  return playerEntities.includes(rowId) && playerEntities.includes(colId);
}

/* =========================================================
   CONSTRAINT UI
========================================================= */

function parseClubStat(constraint) {
  if (!constraint) return null;

  if (constraint.type === "clubStat" && constraint.clubId) {
    const statType = String(constraint.statType || "").toLowerCase();
    const threshold = Number(constraint.threshold);
    const clubId = normalizeId(constraint.clubId);

    if (
      clubId &&
      ["goals", "assists", "apps"].includes(statType) &&
      Number.isFinite(threshold) &&
      threshold > 0
    ) {
      return { clubId, statType, threshold };
    }
  }

  const raw = String(constraint._id ?? constraint.value ?? "").trim();

  if (!raw) return null;

  const currentMatch = raw.match(
    /^clubstat:([^:]+):(goals|assists|apps):(\d+)$/i,
  );

  if (currentMatch) {
    return {
      clubId: normalizeId(currentMatch[1]),
      statType: currentMatch[2].toLowerCase(),
      threshold: Number(currentMatch[3]),
    };
  }

  const legacyMatch = raw.match(/^(.+)-(goals|assists|apps)-(\d+)$/i);

  if (legacyMatch) {
    return {
      clubId: normalizeId(legacyMatch[1]),
      statType: legacyMatch[2].toLowerCase(),
      threshold: Number(legacyMatch[3]),
    };
  }

  return null;
}

/* =========================================================
   CLUB STAT DISPLAY
========================================================= */

function getClubStatDisplay(statType, threshold) {
  const config = {
    goals: {
      name: "Goles",
      short: "goles",
      color: "text-amber-300",
      tooltipName: "Goles",
    },
    assists: {
      name: "Asistencias",
      short: "asist.",
      color: "text-sky-300",
      tooltipName: "Asistencias",
    },
    apps: {
      name: "Partidos",
      short: "part.",
      color: "text-emerald-300",
      tooltipName: "Partidos",
    },
  };

  const stat = config[statType];

  if (!stat) return null;

  return {
    ...stat,
    threshold,
    label: `${threshold}+ ${stat.short}`,
    tooltipLabel: `${stat.tooltipName}: ${threshold}+ en el club`,
  };
}

function getConstraintMeta(constraint) {
  const type = constraint?.type;

  if (type === "club") {
    return {
      icon: <Shield size={18} />,
      label: "Club",
    };
  }

  if (type === "competition") {
    return {
      icon: <Trophy size={18} />,
      label: "Competición",
    };
  }

  if (type === "nationality") {
    return {
      icon: <Flag size={18} />,
      label: "Nacionalidad",
    };
  }

  if (type === "position") {
    return {
      icon: <MapPinned size={18} />,
      label: "Posición",
    };
  }

  if (type === "trophy") {
    return {
      icon: <Trophy size={18} />,
      label: "Trofeo",
    };
  }

  if (type === "clubStat") {
    const parsed = parseClubStat(constraint);

    const stat = parsed
      ? getClubStatDisplay(parsed.statType, parsed.threshold)
      : null;

    if (!stat) {
      return {
        icon: <Shield size={18} />,
        label: "Estadística",
      };
    }

    return {
      icon:
        parsed.statType === "goals" ? (
          <Goal size={18} />
        ) : parsed.statType === "assists" ? (
          <Handshake size={18} />
        ) : (
          <Shirt size={18} />
        ),
      label: stat.tooltipLabel,
    };
  }

  return {
    icon: <Shield size={18} />,
    label: "Entidad",
  };
}

/* =========================================================
   PLAYER TOOLTIP
========================================================= */

function PlayerTooltip({ player, children }) {
  if (!player) return children;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>

      <TooltipContent
        side="top"
        className="
          bg-[var(--navbar-tooltip-bg)]
          text-[var(--navbar-tooltip-text)]
          border border-white/10
          rounded-xl
          px-3 py-2
          shadow-2xl
        "
      >
        <div className="flex items-center gap-3 min-w-[180px]">
          <div className="w-12 h-12 rounded-full overflow-hidden bg-neutral-800 shrink-0">
            {player?.profileImage ? (
              <img
                src={player.profileImage}
                alt={player.shortName || player.fullName || "Jugador"}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs">
                ?
              </div>
            )}
          </div>

          <div className="flex flex-col min-w-0">
            <span className="font-semibold text-sm">
              {player?.shortName || player?.fullName || "Jugador"}
            </span>

            {player?.fullName && (
              <span className="text-xs opacity-70">{player.fullName}</span>
            )}
          </div>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

/* =========================================================
   GRID GAME SCREEN
========================================================= */

export default function GridGameScreen({
  state,
  mode,
  game,
  cachedPlayers = [],
  clubs = [],
  fetchPlayers: externalFetchPlayers,
  useGlobalSearch = false,
}) {
  const [playerInput, setPlayerInput] = useState("");
  const [currentPlayer, setCurrentPlayer] = useState(null);

  const rawEntityType = game?.definition?.entityType;

  const entityType =
    rawEntityType === "leagues" ? "competitions" : rawEntityType || "mixed";

  const isGameFinished = Boolean(
    state?.finishedAt || state?.isOver || state?.reviewEnabled,
  );

  const hasPrecomputedAnswers = Boolean(state?.hasPrecomputedAnswers);

  /* =========================================================
     CLUB MAP
  ========================================================= */

  const clubMap = useMemo(() => {
    const map = {};

    for (const club of clubs || []) {
      const id = normalizeId(club?._id || club?.id);

      if (!id) continue;

      map[id] = {
        name: club.name || club.shortName,
        logo: club.logoUrl || club.logo || null,
      };
    }

    return map;
  }, [clubs]);

  /* =========================================================
     PLAYER SEARCH
  ========================================================= */

  const fetchPlayers = useCallback(
    async ({ query } = {}) => {
      const normalizedQuery = normalizeSearchText(query);

      if (!normalizedQuery) return [];

      if (typeof externalFetchPlayers === "function") {
        try {
          const results = await externalFetchPlayers({
            query: normalizedQuery,
          });

          return Array.isArray(results) ? results.slice(0, 8) : [];
        } catch (error) {
          console.error("[Grid] Error buscando jugadores:", error);
          return [];
        }
      }

      const results = [];
      const seen = new Set();

      for (const player of cachedPlayers || []) {
        if (!player) continue;

        const playerId = getPlayerId(player);

        const identity =
          playerId || normalizeSearchText(player.fullName || player.shortName);

        if (!identity || seen.has(identity)) continue;

        const fullName = normalizeSearchText(player.fullName);
        const shortName = normalizeSearchText(player.shortName);
        const name = normalizeSearchText(player.name);

        if (
          fullName.includes(normalizedQuery) ||
          shortName.includes(normalizedQuery) ||
          name.includes(normalizedQuery)
        ) {
          seen.add(identity);
          results.push(player);
        }

        if (results.length >= 8) break;
      }

      return results;
    },
    [externalFetchPlayers, cachedPlayers],
  );

  /* =========================================================
     FIND POSSIBLE CELLS
  ========================================================= */

  const findPossibleCells = useCallback(
    (player) => {
      if (
        !player ||
        !Array.isArray(state?.rows) ||
        !Array.isArray(state?.cols)
      ) {
        return [];
      }

      const playerId = getPlayerId(player);
      const usedPlayers = getUsedPlayerIds(state);

      if (!playerId || usedPlayers.has(playerId)) {
        return [];
      }

      const playerEntities = getPlayerEntityIds(player, entityType)
        .map(normalizeId)
        .filter(Boolean);

      const possible = [];

      for (let row = 0; row < state.rows.length; row++) {
        for (let col = 0; col < state.cols.length; col++) {
          const cell = state.grid?.[row]?.[col];

          if (!cell || cell.player) continue;

          const matches = isPlayerValidForCell({
            player,
            cell,
            row,
            col,
            state,
            entityType,
            playerEntities,
          });

          if (matches) {
            possible.push({ r: row, c: col });
          }
        }
      }

      return possible;
    },
    [state, entityType],
  );

  /* =========================================================
     VALID CELLS
  ========================================================= */

  const validCells = useMemo(() => {
    if (!currentPlayer) return [];

    return findPossibleCells(currentPlayer).map(({ r, c }) => `${r}-${c}`);
  }, [currentPlayer, findPossibleCells]);

  /* =========================================================
     SUBMIT PLAYER
  ========================================================= */

  const submitPlayer = useCallback(
    (player, placement) => {
      if (!player || isGameFinished) return;

      if (!placement) {
        game?.dispatch?.({
          type: "SUBMIT_PLAYER",
          payload: {
            player,
            forceFail: true,
          },
        });
      } else {
        game?.dispatch?.({
          type: "SUBMIT_PLAYER",
          payload: {
            player,
            row: placement.r ?? placement.row,
            col: placement.c ?? placement.col,
          },
        });
      }

      setPlayerInput("");
      setCurrentPlayer(null);
    },
    [game, isGameFinished],
  );

  /* =========================================================
     PLAYER SELECT
  ========================================================= */

  const onPlayerSelect = useCallback(
    (player) => {
      if (!player || isGameFinished) return;

      const playerId = getPlayerId(player);
      const usedPlayers = getUsedPlayerIds(state);

      if (playerId && usedPlayers.has(playerId)) {
        setPlayerInput("");
        setCurrentPlayer(null);
        return;
      }

      const possible = findPossibleCells(player);

      // Sin casillas válidas: registrar el error mediante el motor.
      if (possible.length === 0) {
        submitPlayer(player, null);
        return;
      }

      const forcedPlacement = getForcedPlacementForUI(player, possible, state);

      if (forcedPlacement) {
        submitPlayer(player, forcedPlacement);
        return;
      }

      // Si no existe una ubicación obligatoria, el usuario elige.
      setCurrentPlayer(player);
    },
    [state, isGameFinished, findPossibleCells, submitPlayer],
  );

  /* =========================================================
     CELL CLICK
  ========================================================= */

  const onCellClick = useCallback(
    (row, col) => {
      if (!currentPlayer || isGameFinished) return;

      if (state?.grid?.[row]?.[col]?.player) return;

      const key = `${row}-${col}`;

      if (!validCells.includes(key)) return;

      submitPlayer(currentPlayer, { r: row, c: col });
    },
    [currentPlayer, isGameFinished, state, validCells, submitPlayer],
  );

  /* =========================================================
     ADD PLAYER BUTTON
  ========================================================= */

  const onAddPlayer = useCallback(() => {
    if (!currentPlayer || isGameFinished) return;

    const possible = findPossibleCells(currentPlayer);

    if (possible.length === 0) {
      submitPlayer(currentPlayer, null);
      return;
    }

    const forcedPlacement = getForcedPlacementForUI(
      currentPlayer,
      possible,
      state,
    );

    if (forcedPlacement) {
      submitPlayer(currentPlayer, forcedPlacement);
    }

    // Si no hay colocación forzada, el usuario debe elegir una casilla.
  }, [currentPlayer, isGameFinished, findPossibleCells, state, submitPlayer]);

  /* =========================================================
     TIME END
  ========================================================= */

  const handleTimeEnd = useCallback(() => {
    if (isGameFinished) return;

    game?.dispatch?.({
      type: "TIME_END",
    });
  }, [game, isGameFinished]);

  const hasMultiple = validCells.length > 1;

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <TooltipProvider delayDuration={0}>
      <div className="h-full flex flex-col lg:flex-row">
        <div className="w-full lg:w-1/2 flex items-center justify-center p-4 bg-[var(--background)]">
          <GridBoard
            state={state}
            onCellClick={onCellClick}
            validCells={validCells}
            currentPlayer={currentPlayer}
            clubMap={clubMap}
            isGameFinished={isGameFinished}
          />
        </div>

        <div className="w-full lg:w-1/2 flex flex-col justify-center items-center p-4 bg-[var(--panel-bg)]">
          <div className="w-full max-w-md">
            <h3 className="text-xl font-bold text-center mb-3">
              Grid Challenge
            </h3>

            <div className="flex justify-center mb-4">
              <GameModeIndicator
                mode={mode}
                lives={state?.lives}
                startedAt={state?.startedAt}
                timeLeft={state?.timeLeft}
                onTimeEnd={handleTimeEnd}
              />
            </div>

            {isGameFinished && (
              <div className="mb-3 rounded-xl border border-white/10 bg-[var(--panel-card-bg)] p-3 text-center">
                <p className="text-sm font-semibold">Revisión de la partida</p>

                <p className="mt-1 text-xs opacity-75">
                  En cada casilla se muestran las dos mejores opciones válidas
                  según su popularidad. Si colocaste un jugador, se conserva
                  como respuesta principal y se muestra la alternativa más
                  popular. Un jugador puede repetirse como alternativa en
                  distintos cuadrantes.
                </p>
              </div>
            )}

            {currentPlayer && !isGameFinished && (
              <div className="mb-3 p-3 rounded-xl bg-[var(--panel-card-bg)] flex items-center gap-3">
                <div className="w-10 h-10 rounded-full overflow-hidden bg-neutral-700 shrink-0">
                  {currentPlayer.profileImage ? (
                    <img
                      src={currentPlayer.profileImage}
                      alt={
                        currentPlayer.fullName ||
                        currentPlayer.shortName ||
                        "Jugador"
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs">
                      ?
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="font-bold text-sm">
                    {currentPlayer.shortName ||
                      currentPlayer.fullName ||
                      "Jugador"}
                  </div>

                  <div className="text-xs opacity-70">
                    {hasMultiple
                      ? `Elegí una de las ${validCells.length} casillas resaltadas`
                      : hasPrecomputedAnswers
                        ? "Ubicación disponible"
                        : `${getPlayerEntityIds(currentPlayer, entityType).length} entidades`}
                  </div>
                </div>
              </div>
            )}

            {!isGameFinished && (
              <div className="p-3 rounded-xl bg-[var(--panel-card-bg)]">
                <PlayerAutocomplete
                  value={playerInput}
                  onChange={setPlayerInput}
                  onPlayerSelect={onPlayerSelect}
                  placeholder="Buscar jugador..."
                  cachedPlayers={cachedPlayers}
                  fetchPlayers={fetchPlayers}
                  useGlobalSearch={useGlobalSearch}
                  disabled={isGameFinished}
                />

                <button
                  type="button"
                  onClick={onAddPlayer}
                  className="w-full mt-3 py-2 rounded-lg bg-[var(--panel-button-bg)] text-[var(--panel-button-text)] disabled:opacity-50"
                  disabled={!currentPlayer || isGameFinished}
                >
                  {hasMultiple
                    ? "Elegí una casilla en el tablero"
                    : "Agregar jugador"}
                </button>

                {currentPlayer && hasMultiple && (
                  <p className="mt-2 text-center text-xs opacity-70">
                    Hay {validCells.length} casillas válidas. Si ninguna
                    ubicación es obligatoria, tocá una para confirmar.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}

/* =========================================================
   GRID BOARD
========================================================= */

function GridBoard({
  state,
  onCellClick,
  validCells,
  currentPlayer,
  clubMap,
  isGameFinished,
}) {
  if (!state?.rows || !state?.cols || !state?.grid) {
    return null;
  }

  return (
    <div
      className="grid gap-2"
      style={{
        gridTemplateColumns: "auto repeat(3, 80px)",
        gridTemplateRows: "auto repeat(3, 80px)",
      }}
    >
      <div />

      {state.cols.map((constraint, index) => (
        <ConstraintLabel
          key={`col-${index}`}
          constraint={constraint}
          clubMap={clubMap}
        />
      ))}

      {state.rows.map((rowConstraint, row) => (
        <div key={row} className="contents">
          <ConstraintLabel constraint={rowConstraint} clubMap={clubMap} />

          {(state.grid[row] || []).map((cell, col) => {
            const key = `${row}-${col}`;
            const isValid = validCells.includes(key);

            return (
              <GridCell
                key={key}
                cell={cell}
                row={row}
                col={col}
                isValid={isValid}
                currentPlayer={currentPlayer}
                onClick={onCellClick}
                isGameFinished={isGameFinished}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* =========================================================
   CELL
========================================================= */

function GridCell({
  cell,
  row,
  col,
  isValid,
  currentPlayer,
  onClick,
  isGameFinished,
}) {
  const { primaryPlayer, alternativePlayer } = getCellReviewPlayers(
    cell,
    isGameFinished,
  );

  const hasPrimaryPlayer = Boolean(primaryPlayer);
  const hasAlternativePlayer = Boolean(alternativePlayer);

  const primaryName =
    primaryPlayer?.shortName ||
    primaryPlayer?.fullName ||
    primaryPlayer?.name ||
    "Jugador";

  const alternativeName =
    alternativePlayer?.shortName ||
    alternativePlayer?.fullName ||
    alternativePlayer?.name ||
    "Alternativa";

  const cellLabel = `Casilla ${row + 1}-${col + 1}${
    isValid ? ", válida para el jugador seleccionado" : ""
  }`;

  const handleKeyDown = (event) => {
    if (
      (event.key === "Enter" || event.key === " ") &&
      currentPlayer &&
      isValid &&
      !isGameFinished
    ) {
      event.preventDefault();
      onClick(row, col);
    }
  };

  return (
    <PlayerTooltip player={primaryPlayer}>
      <div
        onClick={() => {
          if (!isGameFinished) onClick(row, col);
        }}
        role="button"
        tabIndex={currentPlayer && isValid && !isGameFinished ? 0 : -1}
        aria-label={
          isGameFinished
            ? `${cellLabel}. Principal: ${primaryName}${
                hasAlternativePlayer ? `. Alternativa: ${alternativeName}` : ""
              }`
            : cellLabel
        }
        onKeyDown={handleKeyDown}
        className={`relative w-16 h-16 rounded-xl overflow-hidden flex items-center justify-center text-xs transition-all duration-200
          ${cell?.player && !isGameFinished ? "bg-green-600" : "bg-neutral-800"}
          ${
            currentPlayer && !isGameFinished
              ? isValid
                ? "ring-2 ring-green-400 scale-105 cursor-pointer"
                : "opacity-30 cursor-not-allowed"
              : ""
          }
          ${isGameFinished && hasPrimaryPlayer ? "ring-1 ring-white/15" : ""}
        `}
      >
        {hasPrimaryPlayer ? (
          primaryPlayer.profileImage ? (
            <img
              src={primaryPlayer.profileImage}
              alt={primaryName}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-[10px] leading-tight text-center px-1">
              {primaryName}
            </span>
          )
        ) : null}

        {isGameFinished && hasAlternativePlayer && (
          <div
            className="absolute right-0.5 bottom-0.5 w-7 h-7 rounded-full border-2 border-white bg-neutral-900 shadow-lg overflow-hidden z-10"
            title={`Alternativa: ${alternativeName}`}
            aria-label={`Alternativa válida: ${alternativeName}`}
          >
            {alternativePlayer.profileImage ? (
              <img
                src={alternativePlayer.profileImage}
                alt={alternativeName}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[7px] font-bold">
                {alternativeName.slice(0, 3)}
              </div>
            )}
          </div>
        )}

        {isGameFinished && hasAlternativePlayer && (
          <span className="absolute left-1 top-1 z-10 rounded bg-black/75 px-1 py-0.5 text-[8px] leading-none text-white">
            +1
          </span>
        )}
      </div>
    </PlayerTooltip>
  );
}

/* =========================================================
   CONSTRAINT LABEL
========================================================= */

function ConstraintLabel({ constraint, clubMap }) {
  const parsedStat = parseClubStat(constraint);

  const isClubStat = constraint?.type === "clubStat" && Boolean(parsedStat);

  const isNationality = constraint?.type === "nationality";

  const constraintValue = normalizeId(
    parsedStat?.clubId ?? constraint?.value ?? constraint?._id,
  );

  const club = clubMap?.[constraintValue];

  const nationality = getNationalityData(constraint);
  const meta = getConstraintMeta(constraint);

  const clubName =
    constraint?.clubName ||
    constraint?.name ||
    constraint?.label ||
    club?.name ||
    (isNationality ? nationality.name : null);

  const logo = isClubStat
    ? constraint?.logoUrl ||
      constraint?.clubLogoUrl ||
      constraint?.clubLogo ||
      constraint?.logo ||
      club?.logo ||
      null
    : constraint?.logoUrl ||
      constraint?.logo ||
      constraint?.flagImage ||
      constraint?.flag ||
      club?.logo ||
      null;

  const statConfig = {
    goals: {
      icon: Goal,
      label: "goles",
      color: "text-amber-300",
    },
    assists: {
      icon: Handshake,
      label: "asist.",
      color: "text-sky-300",
    },
    apps: {
      icon: Shirt,
      label: "part.",
      color: "text-emerald-300",
    },
  };

  const stat = isClubStat ? statConfig[parsedStat.statType] : null;
  const StatIcon = stat?.icon;

  const tooltipText = isClubStat
    ? `${clubName || "Club"} · ${parsedStat.threshold}+ ${
        parsedStat.statType === "goals"
          ? "goles"
          : parsedStat.statType === "assists"
            ? "asistencias"
            : "partidos"
      }`
    : `${meta?.label || "Entidad"}: ${clubName || nationality.name}`;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          className={`relative w-16 h-16 rounded-xl bg-neutral-900 border border-white/10 flex items-center justify-center overflow-hidden transition-all duration-200 hover:scale-105 ${
            isClubStat ? "p-1" : ""
          }`}
        >
          {isClubStat ? (
            <div className="flex flex-col items-center justify-center gap-1 w-full h-full min-w-0">
              {logo ? (
                <img
                  src={logo}
                  alt={clubName || "Club"}
                  className="w-7 h-7 object-contain shrink-0"
                />
              ) : (
                <Shield size={25} className="text-white/70 shrink-0" />
              )}

              <div
                className={`flex items-center justify-center gap-0.5 w-full whitespace-nowrap text-[9px] leading-none font-bold ${
                  stat?.color || "text-white"
                }`}
              >
                {StatIcon ? <StatIcon size={11} strokeWidth={2.5} /> : null}

                <span>
                  {parsedStat.threshold}+ {stat?.label || ""}
                </span>
              </div>
            </div>
          ) : logo ? (
            <img
              src={logo}
              alt={clubName || nationality.name}
              className={`w-10 h-10 object-contain ${
                isNationality ? "rounded-sm" : ""
              }`}
            />
          ) : (
            <span className="text-[9px] text-white/80 text-center px-1 leading-tight">
              {clubName || nationality.name}
            </span>
          )}
        </div>
      </TooltipTrigger>

      <TooltipContent
        side="top"
        className="bg-[var(--navbar-tooltip-bg)] text-[var(--navbar-tooltip-text)] border border-white/10 rounded-xl px-3 py-2 max-w-56 text-center"
      >
        {tooltipText}
      </TooltipContent>
    </Tooltip>
  );
}

export { PlayerTooltip, ConstraintLabel };
