/* =========================================================
   DATE HELPERS
========================================================= */

function parseDayKey(dayKey) {
  if (!dayKey) {
    return new Date();
  }

  const date = new Date(`${dayKey}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return new Date();
  }

  return date;
}

function normalizeDate(date) {
  const result = new Date(date);

  result.setHours(0, 0, 0, 0);

  return result;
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
  dayKey,
  wrap = true,
}) {
  if (!gamesLength) {
    return -1;
  }

  if (!startDate) {
    return 0;
  }

  const start = normalizeDate(new Date(`${startDate}T00:00:00`));

  if (Number.isNaN(start.getTime())) {
    return 0;
  }

  const current = normalizeDate(parseDayKey(dayKey));

  const diffDays = Math.floor((current.getTime() - start.getTime()) / 86400000);

  /*
   * La rotación todavía no empezó.
   */

  if (diffDays < 0) {
    return -1;
  }

  const excluded = normalizeExcludedDays(excludedDays);

  /*
   * Caso normal.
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

    date.setDate(date.getDate() + offset);

    const dayOfWeek = date.getDay();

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
   RESOLVE ROTATING GAME
========================================================= */

/**
 * Resuelve el juego correspondiente a un día concreto.
 *
 * IMPORTANTE:
 *
 * dayKey viene del CLIENTE:
 *
 * getLocalDayKey()
 *
 * Ejemplo:
 *
 * 2026-08-13
 *
 * Esto evita que la rotación dependa de la timezone
 * del servidor.
 */
export function resolveRotatingGame(rotationConfig, dayKey = null) {
  if (!rotationConfig) {
    return null;
  }

  const {
    poolGames = [],
    gamesPerDay = 1,
    startDate,
    excludedDays = [],
    wrap = true,
  } = rotationConfig;

  if (!poolGames.length) {
    return null;
  }

  const safeGamesPerDay = Math.max(1, Number(gamesPerDay) || 1);

  /*
   * =======================================================
   * 1 GAME PER DAY
   * =======================================================
   */

  if (safeGamesPerDay === 1) {
    const todayIndex = getRotationIndex({
      startDate,
      gamesLength: poolGames.length,
      excludedDays,
      dayKey,
      wrap,
    });

    if (todayIndex < 0) {
      return null;
    }

    const currentIndex = todayIndex % poolGames.length;

    const nextIndex = wrap
      ? (currentIndex + 1) % poolGames.length
      : Math.min(currentIndex + 1, poolGames.length - 1);

    const currentGame = poolGames[currentIndex];

    const tomorrowGame = poolGames[nextIndex];

    if (!currentGame?.active) {
      return null;
    }

    return {
      currentGame,

      tomorrowGame,

      todayGameType: currentGame.gameType,

      tomorrowGameType: tomorrowGame?.gameType,

      rotationIndex: currentIndex,
    };
  }

  /*
   * =======================================================
   * MULTIPLE GAMES PER DAY
   * =======================================================
   */

  const totalDays = Math.ceil(poolGames.length / safeGamesPerDay);

  const dayIndex = getRotationIndex({
    startDate,
    gamesLength: totalDays,
    excludedDays,
    dayKey,
    wrap,
  });

  if (dayIndex < 0) {
    return null;
  }

  const startIndex = dayIndex * safeGamesPerDay;

  let dailyGames = poolGames.slice(startIndex, startIndex + safeGamesPerDay);

  /*
   * Si estamos fuera del pool y wrap está activo,
   * reconstruimos desde el principio.
   */

  if (!dailyGames.length && wrap) {
    const wrappedIndex = startIndex % poolGames.length;

    dailyGames = [poolGames[wrappedIndex]];
  }

  if (!dailyGames.length) {
    return null;
  }

  const currentGame = dailyGames[0];

  if (!currentGame?.active) {
    return null;
  }

  const nextStart = startIndex + safeGamesPerDay;

  const tomorrowIndex = wrap
    ? nextStart % poolGames.length
    : Math.min(nextStart, poolGames.length - 1);

  const tomorrowGame = poolGames[tomorrowIndex];

  return {
    currentGame,

    tomorrowGame,

    dailyGames,

    todayGameType: currentGame.gameType,

    tomorrowGameType: tomorrowGame?.gameType,

    rotationIndex: startIndex % poolGames.length,
  };
}
