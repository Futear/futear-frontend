import { now } from "@/lib/date/now";
import { isAchievementsEnabled } from "@/lib/gameFeatures";

const GRID_SIZE = 3;
const TOTAL_CELLS = GRID_SIZE * GRID_SIZE;
const DEFAULT_TIME = 90;
const MAX_PLAYER_POOL_SIZE = 100;

function normalizeId(value) {
  if (value == null) return "";

  if (typeof value === "object") {
    if (typeof value.toHexString === "function") {
      return value.toHexString().trim().toLowerCase();
    }

    const raw =
      value._id ??
      value.id ??
      value.value ??
      value.$oid ??
      value.playerId ??
      value.clubId ??
      value.competitionId ??
      value.entityId;

    if (raw != null && raw !== value) {
      return normalizeId(raw);
    }

    if (typeof value.toString === "function") {
      const result = value.toString();

      if (result && result !== "[object Object]") {
        return result.trim().toLowerCase();
      }
    }

    return "";
  }

  return String(value).trim().toLowerCase();
}

function getPlayerId(player) {
  if (player == null) return "";
  if (typeof player !== "object") return normalizeId(player);

  return normalizeId(player._id ?? player.id ?? player.playerId);
}

function getEntityId(entity) {
  if (entity == null) return "";
  if (typeof entity !== "object") return normalizeId(entity);

  return normalizeId(
    entity._id ??
      entity.id ??
      entity.value ??
      entity.clubId ??
      entity.competitionId ??
      entity.entityId,
  );
}

function getEntityName(entity, fallback = "Objetivo") {
  if (typeof entity === "string") return entity;

  return (
    entity?.name ??
    entity?.shortName ??
    entity?.title ??
    entity?.short_name ??
    entity?.label ??
    fallback
  );
}

function getEntityLogo(entity) {
  return (
    entity?.logoUrl ??
    entity?.logo ??
    entity?.image ??
    entity?.crest ??
    entity?.badge ??
    null
  );
}

function hasProfileImage(player) {
  return (
    typeof player?.profileImage === "string" &&
    player.profileImage.trim().length > 0
  );
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value == null) return [];
  if (typeof value === "object") return Object.values(value);

  return [];
}

function unwrapContent(content) {
  if (!content) return null;

  if (content.payload && typeof content.payload === "object") {
    return content;
  }

  if (content.data?.payload) {
    return content.data;
  }

  if (content.objectives || content.playerPool || content.validPlayers) {
    return { payload: content };
  }

  if (
    content.data?.objectives ||
    content.data?.playerPool ||
    content.data?.validPlayers
  ) {
    return { payload: content.data };
  }

  return null;
}

function shuffle(values = []) {
  const result = [...values];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

function uniquePlayers(players = []) {
  const seen = new Set();

  return asArray(players).filter((player) => {
    if (!player || typeof player !== "object") return false;
    if (!hasProfileImage(player)) return false;

    const id = getPlayerId(player);

    if (!id || seen.has(id)) return false;

    seen.add(id);
    return true;
  });
}

function getArrayIds(values = []) {
  return asArray(values)
    .map((value) => {
      if (typeof value === "string" || typeof value === "number") {
        return normalizeId(value);
      }

      return normalizeId(
        value?._id ??
          value?.id ??
          value?.value ??
          value?.clubId ??
          value?.competitionId ??
          value?.entityId,
      );
    })
    .filter(Boolean);
}

function normalizeIdList(values = []) {
  const result = new Set();

  for (const value of asArray(values)) {
    const id =
      typeof value === "object" && value !== null
        ? getPlayerId(value)
        : normalizeId(value);

    if (id) result.add(id);
  }

  return [...result];
}

function normalizeClubStats(player) {
  const stats = player?.clubStats;

  if (Array.isArray(stats)) {
    return stats.filter(Boolean);
  }

  if (stats && typeof stats === "object") {
    return Object.values(stats).filter(Boolean);
  }

  return [];
}

function normalizeCompetitionStats(player) {
  const stats = player?.competitionStats;

  if (Array.isArray(stats)) {
    return stats.filter(Boolean);
  }

  if (stats && typeof stats === "object") {
    return Object.values(stats).filter(Boolean);
  }

  return [];
}

function getPlayerClubIds(player) {
  const ids = [
    ...getArrayIds(player?.clubs),
    ...getArrayIds(player?.clubIds),
    ...getArrayIds(player?.teams),
  ];

  for (const stat of normalizeClubStats(player)) {
    const clubId = normalizeId(
      stat?.clubId ??
        stat?.club?._id ??
        stat?.club?.id ??
        stat?.teamId ??
        stat?.team?._id ??
        stat?.team?.id,
    );

    if (clubId) ids.push(clubId);
  }

  for (const item of asArray(player?.careerHistory)) {
    const clubId = normalizeId(
      item?.clubId ??
        item?.club?._id ??
        item?.club?.id ??
        item?.teamId ??
        item?.team?._id ??
        item?.team?.id,
    );

    if (clubId) ids.push(clubId);
  }

  return [...new Set(ids)];
}

function getPlayerCompetitionIds(player) {
  const ids = [
    ...getArrayIds(player?.leagues),
    ...getArrayIds(player?.competitions),
    ...getArrayIds(player?.competitionIds),
  ];

  for (const stat of normalizeCompetitionStats(player)) {
    const competitionId = normalizeId(
      stat?.competitionId ??
        stat?.competition?._id ??
        stat?.competition?.id ??
        stat?.leagueId ??
        stat?.league?._id ??
        stat?.league?.id,
    );

    if (competitionId) ids.push(competitionId);
  }

  for (const item of asArray(player?.careerHistory)) {
    const competitionId = normalizeId(
      item?.competitionId ??
        item?.leagueId ??
        item?.competition?._id ??
        item?.league?._id,
    );

    if (competitionId) ids.push(competitionId);
  }

  return [...new Set(ids)];
}

function getPlayerPositionEntries(player) {
  const raw = Array.isArray(player?.positions)
    ? player.positions
    : player?.positions
      ? [player.positions]
      : player?.position
        ? [player.position]
        : [];

  const positions = new Map();

  for (const position of raw) {
    const id =
      typeof position === "string"
        ? normalizeId(position)
        : normalizeId(
            position?._id ??
              position?.id ??
              position?.value ??
              position?.name ??
              position?.shortName,
          );

    if (!id) continue;

    const label =
      typeof position === "string"
        ? position
        : (position?.name ?? position?.shortName ?? id);

    if (!positions.has(id)) {
      positions.set(id, label);
    }
  }

  return [...positions.entries()].map(([id, name]) => ({ id, name }));
}

function getPlayerPositionIds(player) {
  return getPlayerPositionEntries(player).map((position) => position.id);
}

/*
 * Se utiliza la nacionalidad principal.
 * Las banderas se consumen directamente desde los datos disponibles;
 * este archivo no construye URLs de imágenes.
 */
function getPrimaryNationality(player) {
  const raw = Array.isArray(player?.nationalities)
    ? player.nationalities[0]
    : player?.nationality;

  if (!raw) return null;

  const name =
    typeof raw === "string"
      ? raw
      : (raw.name ?? raw.country ?? raw.value ?? "");

  if (!name) return null;

  return {
    name,
    code: typeof raw === "object" ? (raw.code ?? null) : null,
    flagImage:
      typeof raw === "object" && typeof raw.flagImage === "string"
        ? raw.flagImage
        : null,
  };
}

function getPlayerNationalityIds(player) {
  const nationality = getPrimaryNationality(player);

  if (!nationality?.name) return [];

  return [normalizeId(nationality.name)];
}

function getPlayerTrophyIds(player) {
  return [
    ...new Set(
      asArray(player?.trophies)
        .map((trophy) => {
          if (typeof trophy === "string") {
            return normalizeId(trophy);
          }

          return normalizeId(
            trophy?.name ??
              trophy?.title ??
              trophy?.competitionName ??
              trophy?._id ??
              trophy?.id,
          );
        })
        .filter(Boolean),
    ),
  ];
}

/*
 * Calcula estadísticas acumuladas.
 *
 * Para goles, asistencias y partidos compara el total almacenado
 * con la suma de las estadísticas por club. Así un total incompleto
 * no excluye a un jugador que sí alcanza el umbral.
 */
function getPlayerStatTotal(player, field) {
  const aliases = {
    goals: ["goals", "totalGoals"],
    assists: ["assists", "totalAssists"],
    matches: ["matches", "appearances", "apps", "totalMatches"],
    appearances: ["appearances", "matches", "apps", "totalMatches"],
  };

  const keys = aliases[field] ?? [field];
  const totals = player?.totals ?? {};

  let storedTotal = 0;

  for (const key of keys) {
    const value = Number(totals[key]);

    if (Number.isFinite(value) && value > storedTotal) {
      storedTotal = value;
    }
  }

  let clubTotal = 0;

  for (const stat of normalizeClubStats(player)) {
    let value = 0;

    if (field === "matches" || field === "appearances") {
      value = Number(stat?.matches ?? stat?.appearances ?? stat?.apps ?? 0);
    } else {
      value = Number(stat?.[field] ?? 0);
    }

    if (Number.isFinite(value) && value > 0) {
      clubTotal += value;
    }
  }

  return Math.max(storedTotal, clubTotal);
}

function getScopeType(gameDefinition, datasets, context) {
  const rawValues = [
    gameDefinition?.entityType,
    gameDefinition?.scopeType,
    gameDefinition?.scope?.context,
    gameDefinition?.scope?.type,
    gameDefinition?.scope?.entityType,
    gameDefinition?.context,
    context?.scopeType,
    context?.scope?.context,
    context?.scope?.type,
    datasets?.scopeType,
    datasets?.scope?.context,
    datasets?.scope?.type,
    datasets?.context,
  ];

  for (const raw of rawValues) {
    const value = normalizeId(raw);

    if (["club", "clubs", "team", "teams"].includes(value)) {
      return "club";
    }

    if (
      [
        "competition",
        "competitions",
        "league",
        "leagues",
        "tournament",
        "tournaments",
      ].includes(value)
    ) {
      return "competition";
    }
  }

  return "global";
}

/*
 * Nuevo contrato de backend:
 *
 * payload.playerPool = [{ _id, fullName, profileImage, ... }]
 *
 * payload.objectives = [{
 *   id,
 *   title,
 *   validPlayerIds: ["player-id-1", "player-id-2"]
 * }]
 *
 * Compatibilidad heredada:
 * - objective.validPlayers
 * - payload.validPlayers["row-col"]
 *
 * validPlayerIds es la fuente de verdad para validar respuestas.
 */
function getPayloadObjectives(payload, availablePlayers = []) {
  if (!Array.isArray(payload?.objectives)) return [];

  const playerById = new Map();

  for (const player of uniquePlayers(availablePlayers)) {
    const id = getPlayerId(player);

    if (id && !playerById.has(id)) {
      playerById.set(id, player);
    }
  }

  return payload.objectives.map((objective, index) => {
    const key = `${Math.floor(index / GRID_SIZE)}-${index % GRID_SIZE}`;

    const legacyObjectivePlayers = Array.isArray(objective?.validPlayers)
      ? objective.validPlayers
      : [];

    const legacyCellPlayers = Array.isArray(payload?.validPlayers?.[key])
      ? payload.validPlayers[key]
      : [];

    const legacyPlayers = uniquePlayers([
      ...legacyObjectivePlayers,
      ...legacyCellPlayers,
    ]);

    const declaredIds = normalizeIdList(objective?.validPlayerIds ?? []);

    const legacyIds = legacyPlayers.map(getPlayerId).filter(Boolean);

    const validPlayerIds = [...new Set([...declaredIds, ...legacyIds])];

    /*
     * Se resuelven los objetos desde el pool compartido.
     * No hace falta duplicar los objetos dentro de cada objetivo.
     */
    const validPlayers = [];

    for (const id of validPlayerIds) {
      const player = playerById.get(id);

      if (player) {
        validPlayers.push(player);
      }
    }

    /*
     * Si el backend todavía envía objetos completos en el objetivo,
     * los conservamos como fallback.
     */
    for (const player of legacyPlayers) {
      const id = getPlayerId(player);

      if (!id) continue;

      if (!playerById.has(id)) {
        playerById.set(id, player);
      }

      if (!validPlayers.some((item) => getPlayerId(item) === id)) {
        validPlayers.push(player);
      }
    }

    return {
      ...objective,
      id: normalizeId(objective?.id ?? objective?._id),
      name: getEntityName(objective),
      row: Math.floor(index / GRID_SIZE),
      col: index % GRID_SIZE,
      validPlayerIds,
      validPlayers,
    };
  });
}

function hasNineValidObjectives(objectives) {
  return (
    objectives.length === TOTAL_CELLS &&
    objectives.every((objective) => {
      const ids = Array.isArray(objective?.validPlayerIds)
        ? objective.validPlayerIds
        : [];

      const players = Array.isArray(objective?.validPlayers)
        ? objective.validPlayers
        : [];

      return ids.length > 0 || players.length > 0;
    })
  );
}

function addCandidate(candidates, seen, objective) {
  const id = normalizeId(objective?.id);

  const validPlayers = uniquePlayers(objective?.validPlayers ?? []);
  const validPlayerIds = [
    ...new Set([
      ...normalizeIdList(objective?.validPlayerIds ?? []),
      ...validPlayers.map(getPlayerId).filter(Boolean),
    ]),
  ];

  if (!id || validPlayerIds.length === 0) return;

  const type = objective.type ?? "objective";
  const key = `${type}:${id}`;

  if (seen.has(key)) return;

  seen.add(key);

  candidates.push({
    ...objective,
    id,
    name: objective.name ?? "Objetivo",
    type,
    logo: objective.logo ?? null,
    logoUrl: objective.logo ?? null,
    validPlayers,
    validPlayerIds,
  });
}

function createClubCandidates(players, datasets) {
  const candidates = [];
  const seen = new Set();

  for (const club of asArray(datasets?.clubs)) {
    const id = getEntityId(club);

    if (!id) continue;

    const validPlayers = players.filter((player) =>
      getPlayerClubIds(player).includes(id),
    );

    addCandidate(candidates, seen, {
      id,
      name: getEntityName(club, "Club"),
      type: "club",
      logo: getEntityLogo(club),
      probability: Number(club?.probability) || 0,
      validPlayers,
    });
  }

  return candidates;
}

function createCompetitionCandidates(players, datasets) {
  const candidates = [];
  const seen = new Set();

  for (const competition of asArray(datasets?.competitions)) {
    const id = getEntityId(competition);

    if (!id) continue;

    const validPlayers = players.filter((player) =>
      getPlayerCompetitionIds(player).includes(id),
    );

    addCandidate(candidates, seen, {
      id,
      name: getEntityName(competition, "Competición"),
      type: "competition",
      logo: getEntityLogo(competition),
      probability: Number(competition?.probability) || 0,
      validPlayers,
    });
  }

  return candidates;
}

function createAttributeCandidates(players) {
  const candidates = [];
  const seen = new Set();

  const addAttribute = (id, name, type, validPlayers, extra = {}) => {
    addCandidate(candidates, seen, {
      id,
      name,
      type,
      validPlayers,
      ...extra,
    });
  };

  // Posiciones.
  const positionNames = new Map();

  for (const player of players) {
    for (const position of getPlayerPositionEntries(player)) {
      if (!positionNames.has(position.id)) {
        positionNames.set(position.id, position.name);
      }
    }
  }

  for (const [id, name] of positionNames) {
    addAttribute(
      id,
      name,
      "position",
      players.filter((player) => getPlayerPositionIds(player).includes(id)),
      { position: id, positionLabel: name },
    );
  }

  // Nacionalidad principal.
  const nationalityNames = new Map();

  for (const player of players) {
    const nationality = getPrimaryNationality(player);

    if (!nationality?.name) continue;

    const id = normalizeId(nationality.name);

    if (!id || nationalityNames.has(id)) continue;

    nationalityNames.set(id, nationality);
  }

  for (const [id, nationality] of nationalityNames) {
    const validPlayers = players.filter((player) =>
      getPlayerNationalityIds(player).includes(id),
    );

    addAttribute(id, nationality.name, "nationality", validPlayers, {
      nationality,
      nationalityName: nationality.name,
      nationalityCode: nationality.code,
      flagImage: nationality.flagImage,
    });
  }

  // Trofeos disponibles en el dataset.
  //
  // achievements DESACTIVADO (config/gameFeatures.json): no se
  // generan candidatos locales de trofeos (datos incompletos en
  // MongoDB). Los objetivos del PAYLOAD backend no se tocan
  // (contrato de nueve celdas); la invalidacion de versiones
  // (fv/ach0) hace que el backend regenere sin achievements.
  // Los jugadores NUNCA se filtran por logros incompletos.
  if (isAchievementsEnabled()) {
    const trophyNames = new Map();

    for (const player of players) {
      for (const trophy of asArray(player?.trophies)) {
        const id =
          typeof trophy === "string"
            ? normalizeId(trophy)
            : normalizeId(
                trophy?.name ??
                  trophy?.title ??
                  trophy?.competitionName ??
                  trophy?._id ??
                  trophy?.id,
              );

        if (!id || trophyNames.has(id)) continue;

        trophyNames.set(
          id,
          typeof trophy === "string"
            ? trophy
            : (trophy?.name ?? trophy?.title ?? trophy?.competitionName ?? id),
        );
      }
    }

    for (const [id, name] of trophyNames) {
      addAttribute(
        id,
        name,
        "trophy",
        players.filter((player) => getPlayerTrophyIds(player).includes(id)),
      );
    }
  }

  // Estadísticas acumuladas entre clubes.
  const statDefinitions = [
    { field: "goals", label: "Goles", thresholds: [10, 25, 50] },
    { field: "assists", label: "Asistencias", thresholds: [10, 25, 30, 50] },
    { field: "matches", label: "Partidos", thresholds: [50, 100, 200] },
  ];

  for (const definition of statDefinitions) {
    for (const threshold of definition.thresholds) {
      const validPlayers = players.filter(
        (player) => getPlayerStatTotal(player, definition.field) >= threshold,
      );

      addAttribute(
        `${definition.field}-${threshold}`,
        `${definition.label} +${threshold}`,
        "stat",
        validPlayers,
        {
          stat:
            definition.field === "matches" ? "appearances" : definition.field,
          threshold,
          weight: 1,
        },
      );
    }
  }

  return candidates;
}

function getCandidateWeight(candidate) {
  if (candidate.type === "achievement") {
    return Number(candidate.importance) || 0;
  }

  if (candidate.type === "club" || candidate.type === "competition") {
    return Number(candidate.probability) || 1;
  }

  return Number(candidate.weight) || 1;
}

function selectNineObjectives(candidates) {
  if (candidates.length < TOTAL_CELLS) return null;

  const limits = {
    club: 2,
    competition: 2,
    position: 2,
    nationality: 2,
    stat: 3,
    trophy: 2,
  };

  for (let attempt = 0; attempt < 100; attempt++) {
    const ordered = shuffle(candidates).sort(
      (a, b) => getCandidateWeight(b) - getCandidateWeight(a),
    );

    const selected = [];
    const usedPlayerIds = new Set();
    const categoryCounts = new Map();

    for (const objective of ordered) {
      const category = objective.type;
      const count = categoryCounts.get(category) || 0;

      if (count >= (limits[category] ?? 3)) continue;

      const availablePlayer = shuffle(objective.validPlayers).find((player) => {
        const id = getPlayerId(player);

        return id && !usedPlayerIds.has(id);
      });

      if (!availablePlayer) continue;

      selected.push(objective);
      usedPlayerIds.add(getPlayerId(availablePlayer));
      categoryCounts.set(category, count + 1);

      if (selected.length === TOTAL_CELLS) {
        return selected.map((item, index) => ({
          ...item,
          row: Math.floor(index / GRID_SIZE),
          col: index % GRID_SIZE,
          validPlayerIds: [
            ...new Set([
              ...normalizeIdList(item.validPlayerIds),
              ...item.validPlayers.map(getPlayerId).filter(Boolean),
            ]),
          ],
        }));
      }
    }
  }

  return null;
}

function generateObjectivesFromDatasets(datasets = {}, scopeType = "global") {
  const players = uniquePlayers(datasets?.players);

  if (players.length < TOTAL_CELLS) {
    throw new Error(
      `[Bingo] Se necesitan al menos ${TOTAL_CELLS} jugadores únicos con imagen; hay ${players.length}.`,
    );
  }

  const clubCandidates = createClubCandidates(players, datasets);
  const competitionCandidates = createCompetitionCandidates(players, datasets);
  const attributeCandidates = createAttributeCandidates(players);

  let candidates;

  if (scopeType === "club") {
    candidates = clubCandidates;
  } else if (scopeType === "competition") {
    candidates = competitionCandidates;
  } else {
    candidates = [
      ...clubCandidates,
      ...competitionCandidates,
      ...attributeCandidates,
    ];
  }

  let objectives = selectNineObjectives(candidates);

  // Fallback para scopes con pocos clubes o competiciones.
  if (!objectives && scopeType !== "global") {
    objectives = selectNineObjectives(attributeCandidates);
  }

  if (!objectives) {
    throw new Error(
      `[Bingo] No se pudo generar una grilla de nueve objetivos para "${scopeType}". ` +
        `Jugadores: ${players.length}; clubes: ${clubCandidates.length}; ` +
        `competiciones: ${competitionCandidates.length}; candidatos: ${candidates.length}.`,
    );
  }

  return objectives;
}

function getNextPlayer(pool, cursor, usedPlayers) {
  const used = new Set(usedPlayers);

  for (let i = cursor; i < pool.length; i++) {
    const player = pool[i];
    const id = getPlayerId(player);

    if (id && !used.has(id)) {
      return { player, cursor: i + 1 };
    }
  }

  return { player: null, cursor: pool.length };
}

/*
 * Crea un pool compartido de objetos, con un máximo de 100 jugadores.
 *
 * Primero intenta preservar al menos un jugador elegible por objetivo.
 * Después completa el pool con otros jugadores suministrados.
 * El contenido de cada objetivo conserva sus validPlayerIds aunque
 * esos jugadores no estén presentes como objetos en el pool.
 */
function buildPlayerPool(sourcePlayers, objectives, fallbackPlayers = []) {
  const source = uniquePlayers([
    ...asArray(sourcePlayers),
    ...asArray(fallbackPlayers),
  ]);

  const playerById = new Map();

  for (const player of source) {
    const id = getPlayerId(player);

    if (id && !playerById.has(id)) {
      playerById.set(id, player);
    }
  }

  const selected = [];
  const selectedIds = new Set();

  const addPlayer = (player) => {
    const id = getPlayerId(player);

    if (!id || selectedIds.has(id)) return false;
    if (selected.length >= MAX_PLAYER_POOL_SIZE) return false;

    selectedIds.add(id);
    selected.push(player);

    return true;
  };

  // Preserva cobertura de los nueve objetivos cuando los datos lo permiten.
  for (const objective of objectives) {
    const validIds = new Set([
      ...normalizeIdList(objective?.validPlayerIds),
      ...asArray(objective?.validPlayers).map(getPlayerId).filter(Boolean),
    ]);

    const eligible = source.filter((player) =>
      validIds.has(getPlayerId(player)),
    );

    const available = shuffle(eligible).find(
      (player) => !selectedIds.has(getPlayerId(player)),
    );

    if (available) {
      addPlayer(available);
    }
  }

  // Completa el pool sin superar el límite.
  for (const player of shuffle(source)) {
    if (selected.length >= MAX_PLAYER_POOL_SIZE) break;

    addPlayer(player);
  }

  return selected;
}

function buildGeneratedPlayerPool(objectives, datasets) {
  const eligibleIds = new Set(
    objectives.flatMap((objective) => [
      ...normalizeIdList(objective?.validPlayerIds),
      ...asArray(objective?.validPlayers).map(getPlayerId).filter(Boolean),
    ]),
  );

  const eligiblePlayers = uniquePlayers(datasets?.players).filter((player) =>
    eligibleIds.has(getPlayerId(player)),
  );

  return buildPlayerPool(eligiblePlayers, objectives);
}

function buildEndResult(state, win) {
  return {
    win,
    errors: state.errors ?? 0,
    gameData: { ...state },
  };
}

function finishGame(state, win, finishedAt = now()) {
  const nextState = {
    ...state,
    finishedAt,
    timeLeft:
      state.modeType === "time"
        ? Math.max(
            0,
            state.timeLimit - Math.floor((finishedAt - state.startedAt) / 1000),
          )
        : null,
    duration: Math.max(0, Math.floor((finishedAt - state.startedAt) / 1000)),
    status: win ? "won" : "lost",
  };

  return {
    phase: "END",
    result: buildEndResult(nextState, win),
  };
}

function isPlayerValidForObjective(objective, playerId) {
  if (!objective || !playerId) return false;

  const validPlayerIds = normalizeIdList(objective.validPlayerIds);

  if (validPlayerIds.includes(playerId)) {
    return true;
  }

  // Compatibilidad con objetivos antiguos que guardan objetos completos.
  return asArray(objective.validPlayers).some(
    (candidate) => getPlayerId(candidate) === playerId,
  );
}

export const bingoLogic = {
  setup({ datasets = {}, gameDefinition = {}, mode, content, scope }) {
    const unwrapped = unwrapContent(content);
    const payload = unwrapped?.payload ?? {};

    const scopeType = getScopeType(gameDefinition, datasets, {
      scope,
      scopeType:
        content?.scopeType ??
        payload?.scopeType ??
        unwrapped?.context ??
        content?.context,
    });

    const isClubScope = scopeType === "club";

    const datasetPlayers = uniquePlayers(datasets?.players);

    const suppliedPool = uniquePlayers(
      Array.isArray(payload.playerPool) ? payload.playerPool : [],
    );

    /*
     * En context=club, el backend es la fuente de verdad.
     *
     * No mezclar el pool recibido con datasets globales:
     * los jugadores del payload ya fueron filtrados
     * por el entityId del club en el backend.
     */
    const availablePlayers = isClubScope
      ? suppliedPool
      : uniquePlayers([...suppliedPool, ...datasetPlayers]);

    let objectives = getPayloadObjectives(payload, availablePlayers);

    let generatedFromDatasets = false;

    /*
     * En clubes no se permite generar objetivos locales
     * utilizando datasets como fallback.
     */
    if (isClubScope) {
      if (
        !unwrapped ||
        suppliedPool.length < TOTAL_CELLS ||
        !hasNineValidObjectives(objectives)
      ) {
        throw new Error(
          "[Bingo] El contenido del club está incompleto. " +
            "Se necesitan nueve objetivos válidos y " +
            "al menos nueve jugadores del backend.",
        );
      }

      /*
       * Solo pueden ser respuestas válidas jugadores
       * presentes en el pool autorizado del backend.
       *
       * Esta intersección evita que un validPlayerIds
       * heredado incorpore jugadores externos al pool.
       */
      const allowedPlayerIds = new Set(
        suppliedPool.map(getPlayerId).filter(Boolean),
      );

      objectives = objectives.map((objective) => ({
        ...objective,
        validPlayerIds: normalizeIdList(objective.validPlayerIds).filter((id) =>
          allowedPlayerIds.has(id),
        ),
        validPlayers: uniquePlayers(objective.validPlayers).filter((player) =>
          allowedPlayerIds.has(getPlayerId(player)),
        ),
      }));

      if (!hasNineValidObjectives(objectives)) {
        throw new Error(
          "[Bingo] El contenido del club contiene " +
            "objetivos sin jugadores válidos dentro " +
            "del pool autorizado.",
        );
      }
    } else if (!hasNineValidObjectives(objectives)) {
      /*
       * Global y Competition conservan la generación
       * local alternativa que tenían anteriormente.
       */
      console.info(
        "[Bingo] El contenido no trae nueve objetivos válidos; usando datasets.",
        {
          receivedObjectives: objectives.length,
          datasetPlayers: datasetPlayers.length,
          suppliedPoolPlayers: suppliedPool.length,
          scopeType,
        },
      );

      objectives = generateObjectivesFromDatasets(datasets, scopeType);
      generatedFromDatasets = true;
    }

    if (!hasNineValidObjectives(objectives)) {
      throw new Error(
        `[Bingo] La grilla debe tener exactamente ${TOTAL_CELLS} objetivos válidos.`,
      );
    }

    let playerPool;

    /*
     * BINGO — POOL DE JUGADORES POR CONTEXTO
     *
     * GLOBAL:
     * - Utiliza exclusivamente el playerPool generado por el backend.
     * - No incorpora jugadores adicionales desde datasets.players.
     * - Conserva los objetivos globales.
     *
     * CLUB:
     * - Utiliza exclusivamente los jugadores del club correspondiente.
     * - El backend ya filtró los jugadores por entityId.
     * - No incorpora jugadores ajenos al club.
     *
     * COMPETITION:
     * - Respeta el playerPool suministrado por el backend.
     *
     * FALLBACK:
     * - Si Global o Competition necesitan generar objetivos
     *   localmente, utilizan el pool derivado de sus datasets.
     * - Club nunca utiliza fallback local.
     */

    if (generatedFromDatasets) {
      // Fallback local, únicamente para contextos permitidos.
      playerPool = buildGeneratedPlayerPool(objectives, {
        ...datasets,
        players: datasetPlayers,
      });
    } else if (suppliedPool.length > 0) {
      // El backend es la fuente de verdad para el pool generado.
      playerPool = suppliedPool;
    } else {
      // No inventar jugadores cuando falta contenido válido.
      playerPool = [];
    }

    if (playerPool.length === 0) {
      throw new Error(
        "[Bingo] No hay jugadores disponibles para sortear. " +
          "Verificá datasets.players y payload.playerPool.",
      );
    }

    const shuffledPool = shuffle(playerPool);

    const modeType =
      mode?.type === "time" || mode?.key === "time" ? "time" : "normal";

    const configuredTime = Number(mode?.baseValue);

    const timeLimit =
      modeType === "time"
        ? configuredTime > 0
          ? configuredTime
          : DEFAULT_TIME
        : null;

    const first = getNextPlayer(shuffledPool, 0, []);

    console.info("[Bingo] Partida inicializada", {
      scopeType,
      gameType: gameDefinition?.gameType,
      generatedFromDatasets,
      datasetPlayers: datasetPlayers.length,
      suppliedPoolPlayers: suppliedPool.length,
      playerCount: shuffledPool.length,
      maxPlayerPoolSize: MAX_PLAYER_POOL_SIZE,
      objectiveCount: objectives.length,
      modeType,
      objectives: objectives.map((objective) => ({
        id: objective.id,
        name: objective.name,
        type: objective.type,
        validPlayerIds: normalizeIdList(objective.validPlayerIds).length,
        legacyValidPlayers: asArray(objective.validPlayers).length,
      })),
    });

    return {
      state: {
        objectives,
        board: objectives.map((objective) => ({
          objective,
          player: null,
          completed: false,
        })),
        playerPool: shuffledPool,
        poolCursor: first.cursor,
        currentPlayer: first.player,
        usedPlayers: [],
        skippedPlayers: [],
        placedCount: 0,
        skips: 0,
        errors: 0,
        modeType,
        timeLimit,
        timeLeft: timeLimit,
        startedAt: now(),
        finishedAt: null,
        duration: 0,
        status: "playing",
        message: "",
        lastAction: null,
        lastActionIndex: null,
      },
      context: {
        mode,
        gameDefinition,
        datasets,
        scope,
        scopeType,
        generatedFromDatasets,
      },
    };
  },

  resolver({ action, state, context }) {
    if (!action?.type || state?.status !== "playing") {
      return { state, context };
    }

    if (action.type === "TIME_END") {
      if (state.modeType !== "time") {
        return { state, context };
      }

      return finishGame(state, false);
    }

    if (action.type === "CLEAR_MESSAGE") {
      return {
        state: { ...state, message: "" },
        context,
      };
    }

    if (action.type === "SKIP_PLAYER") {
      if (!state.currentPlayer) {
        return { state, context };
      }

      const skippedId = getPlayerId(state.currentPlayer);

      const skippedPlayers = skippedId
        ? [...state.skippedPlayers, skippedId]
        : state.skippedPlayers;

      const next = getNextPlayer(
        state.playerPool,
        state.poolCursor,
        state.usedPlayers,
      );

      if (!next.player) {
        return {
          state: {
            ...state,
            currentPlayer: null,
            skippedPlayers,
            skips: state.skips + 1,
            message: "No quedan más jugadores para sortear.",
            lastAction: "skip",
            lastActionIndex: null,
          },
          context,
        };
      }

      return {
        state: {
          ...state,
          currentPlayer: next.player,
          poolCursor: next.cursor,
          skippedPlayers,
          skips: state.skips + 1,
          message: "",
          lastAction: "skip",
          lastActionIndex: null,
        },
        context,
      };
    }

    if (action.type !== "PLACE_PLAYER") {
      return { state, context };
    }

    const payload = action.payload || {};
    const row = Number(payload.row);
    const col = Number(payload.col);

    const index = Number.isInteger(payload.index)
      ? payload.index
      : row * GRID_SIZE + col;

    const player = payload.player || state.currentPlayer;
    const playerId = getPlayerId(player);
    const currentPlayerId = getPlayerId(state.currentPlayer);

    if (!playerId || !currentPlayerId) {
      return {
        state: {
          ...state,
          message: "No hay un jugador seleccionado.",
        },
        context,
      };
    }

    if (playerId !== currentPlayerId) {
      return {
        state: {
          ...state,
          message: "Colocá el jugador que salió sorteado.",
        },
        context,
      };
    }

    if (!Number.isInteger(index) || index < 0 || index >= TOTAL_CELLS) {
      return {
        state: {
          ...state,
          message: "Seleccioná una casilla válida.",
        },
        context,
      };
    }

    const usedPlayerIds = new Set(normalizeIdList(state.usedPlayers));

    if (usedPlayerIds.has(playerId)) {
      return {
        state: {
          ...state,
          message: "Ya utilizaste este jugador.",
        },
        context,
      };
    }

    const cell = state.board[index];

    if (!cell || cell.player) {
      return {
        state: {
          ...state,
          message: "Esa casilla ya está ocupada.",
        },
        context,
      };
    }

    /*
     * Validación por ID:
     * - funciona con el nuevo validPlayerIds del backend;
     * - conserva compatibilidad con validPlayers antiguos;
     * - no depende de que ambos objetos tengan la misma estructura.
     */
    const valid = isPlayerValidForObjective(cell.objective, playerId);

    if (!valid) {
      console.info("[Bingo] Jugador no válido para objetivo", {
        playerId,
        playerName: player?.fullName ?? player?.name ?? null,
        objectiveId: cell.objective?.id,
        objectiveName: cell.objective?.name,
        objectiveType: cell.objective?.type,
        validPlayerIdsCount: normalizeIdList(cell.objective?.validPlayerIds)
          .length,
        legacyValidPlayersCount: asArray(cell.objective?.validPlayers).length,
      });

      return {
        state: {
          ...state,
          message:
            "Este jugador no cumple ese objetivo. Probá otra casilla o saltalo.",
          errors: state.errors + 1,
          lastAction: "invalid",
          lastActionIndex: index,
        },
        context,
      };
    }

    const board = state.board.map((item, itemIndex) =>
      itemIndex === index ? { ...item, player, completed: true } : item,
    );

    const usedPlayers = [...state.usedPlayers, playerId];
    const placedCount = board.filter((item) => item.player).length;
    const currentTime = now();

    const nextState = {
      ...state,
      board,
      usedPlayers,
      placedCount,
      currentPlayer: null,
      message: "",
      lastAction: "placed",
      lastActionIndex: index,
      duration: Math.max(0, Math.floor((currentTime - state.startedAt) / 1000)),
    };

    if (placedCount === TOTAL_CELLS) {
      return finishGame(nextState, true, currentTime);
    }

    const next = getNextPlayer(state.playerPool, state.poolCursor, usedPlayers);

    return {
      state: {
        ...nextState,
        currentPlayer: next.player,
        poolCursor: next.cursor,
        message: next.player
          ? ""
          : "No quedan jugadores disponibles. Podés terminar la partida.",
      },
      context,
    };
  },
};
