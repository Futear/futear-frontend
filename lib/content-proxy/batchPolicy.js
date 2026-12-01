/*
 * Futear — Politica de validacion del batch de contenidos
 * diarios (C2B Parte 1).
 *
 * Validacion PURA de una solicitud GET del endpoint
 * /api/game-contents/batch tal como la produce el frontend:
 *
 *   context, day, games=[{gameType, source}...],
 *   scopeId (club/competition), entityId (opcional)
 *
 * La usara el Route Handler proxy de Vercel Preview
 * (app/api/content/batch, C2B Parte 2) para rechazar en el
 * borde todo lo que el frontend real NO puede producir:
 * scopes ficticios, juegos no habilitados, fechas fuera de
 * ventana y payloads malformados. Asi se limita la
 * generacion accidental o abusiva de contenido en MongoDB
 * (cada identidad generated sin snapshot dispara generacion
 * y persistencia en GameContentDay).
 *
 * REUTILIZACION (sin listas duplicadas): los juegos
 * permitidos por scope/dia se calculan con EXACTAMENTE las
 * mismas funciones que usa el producto:
 *
 *   - getAllScopes()          config/scopes/** (ya filtra
 *                             enabled === true y
 *                             visibility === "public")
 *   - resolveGamesForScope()  scheduler (fixedGames + events
 *                             + placeholder de rotacion)
 *   - resolveRotatingGame()   juego rotativo del dia civil
 *   - gameUsesContent()       content.enabled + content.scopes
 *   - isCalendarDayKey()      formato YYYY-MM-DD real
 *
 * El mapeo replica contentGames de useGameContents (y el
 * manifiesto daily-content-manifest) SIN el filtro final de
 * generated: un batch legitimo incluye manuales y generated.
 *
 * VENTANA DE DIAS: el backend la impone con
 * src/services/gameContent/daily/dayWindow.js (futear-backend,
 * repo separado: no importable). La funcion
 * isDayKeyWithinContentWindow() es una COPIA COMPATIBLE del
 * mismo algoritmo: dia civil via Date.UTC de los campos del
 * string (DST-safe), referencia "hoy" via Intl en la TZ
 * America/Argentina/Buenos_Aires, defaults [hoy-1, hoy+2].
 * Si el backend cambiara la ventana o la TZ, esta copia debe
 * actualizarse (pinned por tests).
 *
 * Sin I/O de red ni base de datos. La unica lectura es la
 * config local JSON ya cacheada que usan los modulos de
 * config del propio frontend.
 */

import { getAllScopes } from "@/lib/getScopes";
import { resolveGamesForScope } from "@/lib/resolveGames";
import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";
import { gameUsesContent } from "@/lib/gameContent";
import { isCalendarDayKey } from "@/lib/date/dayKey";

/* =========================================================
   LIMITES Y CONTRATOS
======================================================== */

/* Contextos realmente soportados por el backend
   (gameContentController: ["global", "club", "competition"]). */
export const BATCH_CONTEXTS = ["global", "club", "competition"];

/* Espejo del backend: MAX_BATCH_GAMES = 32. Sin cap, cada
   batch de longitud creciente seria un MISS garantizado del
   cache del worker y trabajo de resolucion sin limite. */
export const MAX_BATCH_GAMES = 32;

/* Espejo del Content Worker: el param games no puede superar
   12000 caracteres (parseBatchRequest). */
export const MAX_GAMES_PARAM_LENGTH = 12000;

/* Parametros permitidos. Cualquier otro (o repetido) es
   rechazado: el proxy NO es un passthrough generico. */
export const ALLOWED_PARAMS = [
  "context",
  "day",
  "games",
  "scopeId",
  "entityId",
  /* Version de features (ach0/ach1) del frontend: solo
     distingue la URL en las caches HTTP (edge/CDN) al
     flippear config/gameFeatures.json; el backend la ignora. */
  "fv",
];

/* El backend solo distingue source === "generated" (el resto
   entra a la fase manual). El frontend real solo envia
   "manual" o "generated" (contentGames del hook). */
export const ALLOWED_SOURCES = ["manual", "generated"];

/* Ventana de dias (espejo de dayWindow.js del backend). */
export const CONTENT_DAY_WINDOW_TIME_ZONE =
  "America/Argentina/Buenos_Aires";

export const DEFAULT_PAST_DAYS = 1;
export const DEFAULT_FUTURE_DAYS = 2;

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/* =========================================================
   VENTANA DE DIAS (copia compatible de dayWindow.js)
======================================================== */

/* Numerador civil: dias absolutos desde epoch para un
   dayKey YYYY-MM-DD. Formato invalido -> null. */
function dayKeyToCivilDayNum(dayKey) {
  if (typeof dayKey !== "string" || !DAY_KEY_RE.test(dayKey)) {
    return null;
  }

  return (
    Date.UTC(
      Number(dayKey.slice(0, 4)),
      Number(dayKey.slice(5, 7)) - 1,
      Number(dayKey.slice(8, 10)),
    ) / 86400000
  );
}

/* Dia civil YYYY-MM-DD del instante nowMs en timeZone.
   Independiente del huso horario del servidor. */
export function getZoneDayKey(nowMs, timeZone = CONTENT_DAY_WINDOW_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(nowMs));

  const get = (type) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${get("year")}-${get("month")}-${get("day")}`;
}

/* true solo si dayKey esta dentro de la ventana civil
   [hoy - pastDays, hoy + futureDays] en timeZone. */
export function isDayKeyWithinContentWindow(
  dayKey,
  nowMs,
  {
    pastDays = DEFAULT_PAST_DAYS,
    futureDays = DEFAULT_FUTURE_DAYS,
    timeZone = CONTENT_DAY_WINDOW_TIME_ZONE,
  } = {},
) {
  const dayNum = dayKeyToCivilDayNum(dayKey);

  if (dayNum === null) {
    return false;
  }

  const todayNum = dayKeyToCivilDayNum(getZoneDayKey(nowMs, timeZone));

  if (todayNum === null) {
    return false;
  }

  const diff = dayNum - todayNum;

  return diff >= -pastDays && diff <= futureDays;
}

/* =========================================================
   SCOPES PUBLICOS (fuente de verdad: config/scopes/**)
======================================================== */

/* Scope publico habilitado por context (+ scopeId si
   corresponde). global.json no tiene _id: global se
   identifica por contexto y NO envia scopeId. */
export function findPublicScope({ context, scopeId = null }) {
  const wanted = scopeId === null ? null : String(scopeId);

  return (
    getAllScopes().find(
      (scope) =>
        scope.context === context &&
        (wanted === null || String(scope._id || "") === wanted),
    ) || null
  );
}

/* =========================================================
   JUEGOS PERMITIDOS POR SCOPE Y DIA
======================================================== */

/* Clave de un juego dentro del set permitido. */
function gameKey(game) {
  return `${game.gameType}|${game.source}`;
}

/* Mismo mapeo que contentGames de useGameContents (y el
   manifiesto), SIN el filtro final de generated: el batch
   legitimo lleva manuales y generated.
   dayKey debe venir ya validado como dia calendario. */
export function getAllowedContentGames({ context, slug, dayKey }) {
  return resolveGamesForScope(slug)
    .map((game) => {
      if (game.source !== "rotating") {
        return game;
      }

      /* Igual que el hook: el placeholder "__rotating__" se
         resuelve al juego real del dia civil solicitado. */
      const resolved = resolveRotatingGame(game.rotationConfig, dayKey);

      return resolved?.currentGame || null;
    })
    .filter(Boolean)
    .filter((game) => gameUsesContent(game, context))
    .map((game) => ({
      gameType: String(game.gameType).trim().toLowerCase(),
      source: game.content?.source || "manual",
    }))
    .filter((game) => game.gameType !== "");
}

/* =========================================================
   VALIDACION PRINCIPAL
======================================================== */

function fail(message) {
  return {
    ok: false,
    error: "invalid_batch_request",
    message,
  };
}

/* Acepta un URLSearchParams real o una lista de pares
   [key, value] (tests). Normaliza y detecta keys
   desconocidas o repetidas. */
function normalizeQueryEntries(params) {
  let entries;

  /* Array primero: los arrays TAMBIEN tienen .entries()
     (Array.prototype.entries -> [indice, valor]) y causaria
     pares con key numerica. */
  if (Array.isArray(params)) {
    entries = params;
  } else if (typeof params?.entries === "function") {
    entries = [...params.entries()];
  } else {
    return null;
  }

  const seen = new Set();
  const values = new Map();

  for (const entry of entries) {
    if (!Array.isArray(entry) || entry.length !== 2) {
      return null;
    }

    const [key, raw] = entry;
    const value = typeof raw === "string" ? raw : String(raw ?? "");

    if (!ALLOWED_PARAMS.includes(key)) {
      return { unknownParam: key };
    }

    if (seen.has(key)) {
      return { duplicateParam: key };
    }

    seen.add(key);
    values.set(key, value);
  }

  return values;
}

/* Devuelve:
 *
 *   { ok: true, batch: { context, day, scopeId, entityId,
 *                        games: [{gameType, source}] } }
 *
 * o { ok: false, error, message }.
 *
 * nowMs permite inyectar el instante de referencia de la
 * ventana de dias (tests; default Date.now()).
 * resolveAllowedGames permite inyectar el resolver de juegos
 * permitidos (tests; default: pipeline real de config). */
export function validateBatchQuery(
  params,
  {
    nowMs = Date.now(),
    pastDays = DEFAULT_PAST_DAYS,
    futureDays = DEFAULT_FUTURE_DAYS,
    resolveAllowedGames = null,
  } = {},
) {
  /* -------------------------------------------------------
     1) PARAMETROS
  ------------------------------------------------------- */

  const normalized = normalizeQueryEntries(params);

  if (normalized === null) {
    return fail("Query inválida");
  }

  if (normalized.unknownParam) {
    return fail(`Parámetro desconocido: ${normalized.unknownParam}`);
  }

  if (normalized.duplicateParam) {
    return fail(`Parámetro repetido: ${normalized.duplicateParam}`);
  }

  const values = normalized;

  /* -------------------------------------------------------
     2) CONTEXT
  ------------------------------------------------------- */

  const context = (values.get("context") || "").trim().toLowerCase();

  if (!context) {
    return fail("Missing context");
  }

  if (!BATCH_CONTEXTS.includes(context)) {
    return fail("Invalid context");
  }

  /* -------------------------------------------------------
     3) DAY (formato + ventana civil)
  ------------------------------------------------------- */

  const day = (values.get("day") || "").trim();

  if (!day) {
    return fail("Missing day");
  }

  if (!isCalendarDayKey(day)) {
    return fail("Invalid day");
  }

  if (!isDayKeyWithinContentWindow(day, nowMs, { pastDays, futureDays })) {
    return fail("Day outside allowed window");
  }

  /* -------------------------------------------------------
     4) GAMES (tamaño, parse, forma, cap)
  ------------------------------------------------------- */

  const rawGames = values.get("games");

  if (!rawGames) {
    return fail("Missing games");
  }

  if (rawGames.length > MAX_GAMES_PARAM_LENGTH) {
    return fail("Games payload too large");
  }

  let parsedGames;

  try {
    parsedGames = JSON.parse(rawGames);
  } catch {
    return fail("Invalid games payload");
  }

  if (!Array.isArray(parsedGames)) {
    return fail("Games must be an array");
  }

  if (parsedGames.length === 0) {
    return fail("Games must not be empty");
  }

  if (parsedGames.length > MAX_BATCH_GAMES) {
    return fail("Too many games");
  }

  /* Forma de cada entrada: el backend ignora entradas sin
     gameType; el proxy las RECHAZA como malformadas (el
     frontend real nunca las envia). */
  const games = [];

  for (const entry of parsedGames) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      return fail("Invalid games payload");
    }

    const gameType =
      typeof entry.gameType === "string"
        ? entry.gameType.trim().toLowerCase()
        : "";

    if (!gameType) {
      return fail("Invalid games payload");
    }

    const source =
      entry.source === undefined || entry.source === null
        ? "manual" /* default del backend */
        : entry.source;

    if (!ALLOWED_SOURCES.includes(source)) {
      return fail(`Invalid game source: ${String(source)}`);
    }

    games.push({ gameType, source });
  }

  /* -------------------------------------------------------
     5) SCOPE (whitelist de config/scopes/**)
  ------------------------------------------------------- */

  const scopeId = (values.get("scopeId") || "").trim();
  const entityId = (values.get("entityId") || "").trim();

  let scope = null;

  if (context === "global") {
    /* Contrato del hook y del backend: global no envia
       scopeId ni entityId (global.json no tiene _id). */
    if (scopeId) {
      return fail("Invalid scopeId for global");
    }

    if (entityId) {
      return fail("Invalid entityId for global");
    }
  } else {
    if (!scopeId) {
      return fail("Missing scopeId");
    }

    scope = findPublicScope({ context, scopeId });

    if (!scope) {
      return fail("Unknown scopeId");
    }

    /* Binding estricto: el frontend solo envia
       scope?.entityId de la MISMA config publica. */
    if (entityId) {
      if (String(scope.entityId || "") !== entityId) {
        return fail("Invalid entityId");
      }
    } else if (
      games.some(
        (game) =>
          game.source === "generated" &&
          game.gameType.startsWith("more-or-less-"),
      )
    ) {
      /* Espejo del backend ("Missing entityId for More or
         Less"): el flujo normal del hook SIEMPRE envia el
         entityId del scope cuando existe; si falta con
         more-or-less generated el backend igual rechazaria. */
      return fail("Missing entityId for More or Less");
    }
  }

  /* -------------------------------------------------------
     6) JUEGOS PERMITIDOS PARA EL SCOPE Y DIA
  ------------------------------------------------------- */

  const slug = context === "global" ? "global" : scope.slug;

  const allowedGames =
    resolveAllowedGames !== null
      ? resolveAllowedGames({ context, slug, dayKey: day })
      : getAllowedContentGames({ context, slug, dayKey: day });

  const allowedSet = new Set(allowedGames.map(gameKey));
  const requestedKeys = new Set();

  for (const game of games) {
    const key = gameKey(game);

    if (!allowedSet.has(key)) {
      return fail(`Juego no habilitado para este scope y dia: ${key}`);
    }

    if (requestedKeys.has(key)) {
      return fail(`Juego duplicado en el batch: ${key}`);
    }

    requestedKeys.add(key);
  }

  /* -------------------------------------------------------
     7) FV (version de features, opcional)
  ------------------------------------------------------- */

  const fv = (values.get("fv") || "").trim();

  if (fv && !/^ach\d+$/.test(fv)) {
    return fail("Invalid fv");
  }

  return {
    ok: true,
    batch: {
      context,
      day,
      scopeId: scopeId || null,
      entityId: entityId || null,
      games,
      /* Solo se agrega cuando el caller lo envia: el shape
         sin fv (flujos y tests previos) queda identico. */
      ...(fv ? { fv } : {}),
    },
  };
}
