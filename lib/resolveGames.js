import fs from "fs";
import path from "path";
import { cache } from "react";

import { getScopeBySlug } from "./getScopes";
import { getPoolBySlug } from "./getPools";

/* =========================================================
   PATHS
========================================================= */

const GAMES_DIR = path.join(process.cwd(), "config/games");

/* =========================================================
   HELPERS
========================================================= */

function readJSON(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    console.error("JSON read error:", filePath, err);

    return null;
  }
}

const getGameDefinition = cache((gameType) => {
  if (!gameType) {
    return null;
  }

  const filePath = path.join(GAMES_DIR, `${gameType}.json`);

  if (!fs.existsSync(filePath)) {
    return null;
  }

  return readJSON(filePath);
});

function resolveHref(def, basePath) {
  if (def.href) {
    return def.href;
  }

  return `${basePath}/${def.gameType}`;
}

/* =========================================================
   DATE HELPERS
========================================================= */

function parseDateKey(dateKey) {
  if (!dateKey) {
    return new Date();
  }

  const date = new Date(`${dateKey}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return new Date();
  }

  return date;
}

function normalizeDate(date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/* =========================================================
   EXCLUDED DAYS
========================================================= */

function normalizeExcludedDays(excludedDays = []) {
  const map = {
    sunday: 0,
    sun: 0,

    monday: 1,
    mon: 1,

    tuesday: 2,
    tue: 2,
    tues: 2,

    wednesday: 3,
    wed: 3,

    thursday: 4,
    thu: 4,
    thurs: 4,

    friday: 5,
    fri: 5,

    saturday: 6,
    sat: 6,
  };

  const result = new Set();

  for (const day of excludedDays) {
    if (typeof day === "number" && day >= 0 && day <= 6) {
      result.add(day);
      continue;
    }

    if (typeof day !== "string") {
      continue;
    }

    const normalized = day.trim().toLowerCase();

    if (/^[0-6]$/.test(normalized)) {
      result.add(Number(normalized));
      continue;
    }

    if (map[normalized] !== undefined) {
      result.add(map[normalized]);
    }
  }

  return result;
}

/* =========================================================
   ROTATION INDEX
========================================================= */

function getRotationIndex({
  startDate,
  gamesLength,
  excludedDays = [],
  currentDate = new Date(),
  wrap = true,
}) {
  if (!gamesLength) {
    return -1;
  }

  /*
   * Si no hay fecha configurada no bloqueamos
   * la rotación.
   */
  if (!startDate) {
    return 0;
  }

  const start = new Date(`${startDate}T00:00:00Z`);

  if (Number.isNaN(start.getTime())) {
    return 0;
  }

  const current = normalizeDate(currentDate);

  const diffDays = Math.floor((current.getTime() - start.getTime()) / 86400000);

  /*
   * Todavía no comenzó la rotación.
   */
  if (diffDays < 0) {
    return -1;
  }

  const excluded = normalizeExcludedDays(excludedDays);

  /*
   * Caso simple.
   */
  if (!excluded.size) {
    if (wrap) {
      return diffDays % gamesLength;
    }

    return diffDays < gamesLength ? diffDays : -1;
  }

  /*
   * Caso con días excluidos.
   */
  let validDays = 0;

  for (let offset = 0; offset <= diffDays; offset++) {
    const date = new Date(start);

    date.setUTCDate(date.getUTCDate() + offset);

    const dayOfWeek = date.getUTCDay();

    if (excluded.has(dayOfWeek)) {
      continue;
    }

    if (offset === diffDays) {
      if (wrap) {
        return validDays % gamesLength;
      }

      return validDays < gamesLength ? validDays : -1;
    }

    validDays += 1;
  }

  return -1;
}

/* =========================================================
   ROTATION CONFIG
========================================================= */

export const resolveRotationForScope = cache((scopeSlug) => {
  const scope = getScopeBySlug(scopeSlug);

  if (!scope?.scheduler) {
    return null;
  }

  const rotating = scope.scheduler.rotating;

  if (!rotating?.enabled || !rotating?.poolId) {
    return null;
  }

  const pool = getPoolBySlug(rotating.poolId);

  if (!pool?.active) {
    return null;
  }

  const isGlobal = scope.slug === "global";

  const basePath = isGlobal ? "/games" : `/${scope.slug}`;

  const poolGames = (pool.games || [])
    .map((gameType) => {
      const def = getGameDefinition(gameType);

      if (!def?.active) {
        return null;
      }

      return {
        ...def,

        href: resolveHref(def, basePath),

        source: "rotating",

        scopeSlug: isGlobal ? null : scope.slug,

        groupType: "pool",

        groupKey: `${scope.slug}-pool-${pool.slug}`,
      };
    })
    .filter(Boolean);

  if (!poolGames.length) {
    return null;
  }

  /*
   * =====================================================
   * START DATE
   * =====================================================
   *
   * El scope puede tener:
   *
   * startDate: ""
   *
   * y el pool:
   *
   * rotation.startDate
   *
   * Por eso usamos ||.
   */

  const startDate = rotating.startDate || pool.rotation?.startDate || null;

  const gamesPerDay =
    Number(rotating.gamesPerDay) || Number(pool.rotation?.gamesPerDay) || 1;

  const excludedDays =
    Array.isArray(rotating.excludedDays) && rotating.excludedDays.length
      ? rotating.excludedDays
      : pool.rotation?.excludedDays || [];

  const wrap =
    rotating.wrap !== undefined ? rotating.wrap : pool.rotation?.wrap !== false;

  const avoidRepeats =
    rotating.avoidRepeats !== undefined
      ? rotating.avoidRepeats
      : pool.rotation?.avoidRepeats !== false;

  return {
    poolSlug: pool.slug,

    poolGames,

    gamesPerDay: Math.max(1, gamesPerDay),

    startDate,

    excludedDays,

    wrap,

    avoidRepeats,
  };
});

/* =========================================================
   ROTATING GAME FOR DATE
========================================================= */

export const resolveRotatingGameForScope = cache(
  (scopeSlug, currentDateKey = null) => {
    const rotation = resolveRotationForScope(scopeSlug);

    if (!rotation) {
      return null;
    }

    const currentDate = currentDateKey
      ? parseDateKey(currentDateKey)
      : new Date();

    const gamesPerDay = Math.max(1, Number(rotation.gamesPerDay) || 1);

    const totalGames = rotation.poolGames.length;

    if (!totalGames) {
      return null;
    }

    /*
     * ===================================================
     * gamesPerDay = 1
     * ===================================================
     */

    if (gamesPerDay === 1) {
      const index = getRotationIndex({
        startDate: rotation.startDate,

        gamesLength: totalGames,

        excludedDays: rotation.excludedDays,

        currentDate,

        wrap: rotation.wrap,
      });

      if (index < 0) {
        return null;
      }

      const game = rotation.poolGames[index];

      if (!game) {
        return null;
      }

      return {
        ...game,

        source: "rotating",

        scopeSlug: scopeSlug === "global" ? null : scopeSlug,

        groupType: "pool",

        groupKey: `${scopeSlug}-pool-${rotation.poolSlug}`,

        rotationConfig: rotation,

        rotationIndex: index,

        isToday: true,
      };
    }

    /*
     * ===================================================
     * gamesPerDay > 1
     * ===================================================
     */

    const totalDays = Math.ceil(totalGames / gamesPerDay);

    const dayIndex = getRotationIndex({
      startDate: rotation.startDate,

      gamesLength: totalDays,

      excludedDays: rotation.excludedDays,

      currentDate,

      wrap: rotation.wrap,
    });

    if (dayIndex < 0) {
      return null;
    }

    const startIndex = dayIndex * gamesPerDay;

    const dailyGames = rotation.poolGames.slice(
      startIndex,
      startIndex + gamesPerDay,
    );

    if (!dailyGames.length) {
      if (!rotation.wrap) {
        return null;
      }

      const wrappedIndex = startIndex % totalGames;

      const game = rotation.poolGames[wrappedIndex];

      if (!game) {
        return null;
      }

      return {
        ...game,

        source: "rotating",

        scopeSlug: scopeSlug === "global" ? null : scopeSlug,

        groupType: "pool",

        groupKey: `${scopeSlug}-pool-${rotation.poolSlug}`,

        rotationConfig: rotation,

        rotationIndex: wrappedIndex,

        dailyGames: [game],

        isToday: true,
      };
    }

    const game = dailyGames[0];

    return {
      ...game,

      source: "rotating",

      scopeSlug: scopeSlug === "global" ? null : scopeSlug,

      groupType: "pool",

      groupKey: `${scopeSlug}-pool-${rotation.poolSlug}`,

      rotationConfig: rotation,

      rotationIndex: startIndex % totalGames,

      dailyGames,

      isToday: true,
    };
  },
);

/* =========================================================
   RESOLVE ROTATING GAME BY SLUG
========================================================= */

/**
 * Busca un juego concreto dentro del pool.
 *
 * IMPORTANTE:
 *
 * Esta función NO pregunta si el juego es el de hoy.
 *
 * Ejemplo:
 *
 * pool:
 *   wordle-player
 *   career
 *   shirt
 *   connections
 *
 * Si hoy toca connections:
 *
 * resolveRotatingGameBySlug("career")
 *
 * sigue devolviendo career.
 */
export const resolveRotatingGameBySlug = cache((scopeSlug, gameSlug) => {
  if (!scopeSlug || !gameSlug) {
    return null;
  }

  const rotation = resolveRotationForScope(scopeSlug);

  if (!rotation) {
    return null;
  }

  const game = rotation.poolGames.find((item) => item.gameType === gameSlug);

  if (!game?.active) {
    return null;
  }

  return {
    ...game,

    source: "rotating",

    scopeSlug: scopeSlug === "global" ? null : scopeSlug,

    groupType: "pool",

    groupKey: `${scopeSlug}-pool-${rotation.poolSlug}`,

    rotationConfig: rotation,

    /*
     * Esto NO significa que sea el juego
     * de hoy.
     *
     * Es solamente información útil para
     * el cliente.
     */
    isToday: false,
  };
});

/* =========================================================
   RESOLVE CONCRETE GAME
========================================================= */

/**
 * Resuelve un juego concreto de una URL.
 *
 * FIXED / EVENT:
 *   Se devuelve directamente.
 *
 * ROTATING:
 *   Se busca dentro del pool por gameType.
 *
 * IMPORTANTE:
 *   NO se compara contra el juego del día.
 *
 * Por eso:
 *
 * /futcuervo/career
 *
 * devuelve 200 aunque hoy toque:
 *
 * connections
 */
export const resolveGameForScope = cache(
  (scopeSlug, gameSlug, currentDateKey = null) => {
    if (!scopeSlug || !gameSlug) {
      return null;
    }

    /*
     * =====================================================
     * FIXED / EVENTS
     * =====================================================
     */

    const games = resolveGamesForScope(scopeSlug);

    const directGame = games.find(
      (game) => game.gameType === gameSlug && game.source !== "rotating",
    );

    if (directGame?.active) {
      return directGame;
    }

    /*
     * =====================================================
     * ROTATING POOL
     * =====================================================
     *
     * Buscamos por slug, NO por fecha.
     */

    const rotatingGame = resolveRotatingGameBySlug(scopeSlug, gameSlug);

    if (rotatingGame?.active) {
      return rotatingGame;
    }

    /*
     * =====================================================
     * NO EXISTE
     * =====================================================
     */

    return null;
  },
);

/* =========================================================
   ALL GAMES FOR SCOPE
========================================================= */

export const resolveGamesForScope = cache((scopeSlug) => {
  const scope = getScopeBySlug(scopeSlug);

  if (!scope?.scheduler) {
    return [];
  }

  const resolved = [];

  const isGlobal = scope.slug === "global";

  const basePath = isGlobal ? "/games" : `/${scope.slug}`;

  /*
   * =====================================================
   * FIXED
   * =====================================================
   */

  const fixedGames = [...(scope.scheduler.fixedGames || [])].sort(
    (a, b) => a.order - b.order,
  );

  for (const fixed of fixedGames) {
    const def = getGameDefinition(fixed.gameType);

    if (!def?.active) {
      continue;
    }

    resolved.push({
      ...def,

      href: resolveHref(def, basePath),

      source: "fixed",

      scopeSlug: isGlobal ? null : scope.slug,

      groupType: "fixed",

      groupKey: `${scope.slug}-fixed-${def.gameType}`,
    });
  }

  /*
   * =====================================================
   * EVENTS
   * =====================================================
   */

  const events = [...(scope.scheduler.events || [])].sort(
    (a, b) => a.order - b.order,
  );

  for (const event of events) {
    const def = getGameDefinition(event.gameType);

    if (!def?.active) {
      continue;
    }

    resolved.push({
      ...def,

      href: resolveHref(def, basePath),

      source: "event",

      scopeSlug: isGlobal ? null : scope.slug,

      groupType: "event",

      groupKey: `${scope.slug}-event-${def.gameType}`,
    });
  }

  /*
   * =====================================================
   * ROTATING PLACEHOLDER
   * =====================================================
   *
   * No agregamos acá el juego de hoy.
   *
   * Agregamos el pool como configuración.
   *
   * Esto permite que:
   *
   * - generateStaticParams()
   * - Home
   * - resolver de URL
   *
   * trabajen sobre la misma fuente.
   */

  const rotation = resolveRotationForScope(scopeSlug);

  if (rotation) {
    resolved.push({
      gameType: "__rotating__",

      source: "rotating",

      scopeSlug: isGlobal ? null : scope.slug,

      groupType: "pool",

      groupKey: `${scope.slug}-pool-${rotation.poolSlug}`,

      rotationConfig: rotation,
    });
  }

  return resolved;
});
