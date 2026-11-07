/* =========================================================
   DATE HELPERS (calendario civil, DST-safe)
========================================================= */

/*
 * Aritmetica de CALENDARIO (dia civil), no de instantes:
 *
 *   civilDayNum = Date.UTC(year, month, day) / 86400000
 *
 * La version anterior parseaba los dayKeys como medianoches
 * LOCALES del navegador y dividia por 86400000. Cruces de DST
 * (ej. America/New_York 2026-03-08, dia de 23h) producian un
 * desvio de 1 dia: 7.958 dias -> floor 7.
 *
 * Con civilDayNum, "2026-02-28" -> "2026-03-01" son SIEMPRE 1
 * dia civil, independiente del huso horario del navegador.
 *
 * Una fecha calendario "YYYY-MM-DD" tiene un unico dia de la
 * semana y una unica posicion civil: weekday via getUTCDay()
 * del instante media-noche-UTC del dia civil es el weekday del
 * calendario (identico en cualquier zona).
 */

const CIVIL_DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function civilDayNumFromDayKey(dayKey) {
  const year = Number(dayKey.slice(0, 4));
  const month = Number(dayKey.slice(5, 7));
  const day = Number(dayKey.slice(8, 10));

  return Date.UTC(year, month - 1, day) / 86400000;
}

/*
 * Fallback (contrato previo conservado): dayKey ausente o
 * invalido -> "hoy" del dispositivo, como dia civil.
 */
function localNowDayNum() {
  const now = new Date();

  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
}

function resolveCurrentDayNum(dayKey) {
  if (typeof dayKey === "string" && CIVIL_DAY_KEY_RE.test(dayKey)) {
    return civilDayNumFromDayKey(dayKey);
  }

  return localNowDayNum();
}

function isValidStartDayKey(startDate) {
  return typeof startDate === "string" && CIVIL_DAY_KEY_RE.test(startDate);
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

  if (!isValidStartDayKey(startDate)) {
    return 0;
  }

  const startDayNum = civilDayNumFromDayKey(startDate);

  const currentDayNum = resolveCurrentDayNum(dayKey);

  const diffDays = currentDayNum - startDayNum;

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
    /*
     * Weekday del dia CIVIL (startDayNum + offset dias):
     * independiente del huso horario y de DST.
     */
    const civilDate = new Date((startDayNum + offset) * 86400000);

    const dayOfWeek = civilDate.getUTCDay();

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
