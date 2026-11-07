import { getCurrentDate } from "./currentDate";

/* =========================================================
   DAY KEY CONTRACT (YYYY-MM-DD)
   =========================================================
   Unico contrato de dia para juegos diarios:

   - Formato SIEMPRE "YYYY-MM-DD" (clave calendario, no instante).
   - Sin options.timeZone -> zona del navegador/dispositivo
     (mismo comportamiento que tenia la version previa).
   - Con { timeZone: "Area/BuenosAires" } -> zona IANA explicita
     (extension para cuentas futuras: zona persistida por usuario).
   - Aritmetica de calendario pura (dayNum en dias civiles UTC):
    (year/month/day) -> Date.UTC -> restar/agregar dias -> volver a
     YYYY-MM-DD. Es independiente del huso horario del servidor y de
     los cambios DST (dias de 23h/25h).

   Notas:
   - getLocalDayKey() en SSR devuelve la zona del servidor
     (mismo comportamiento previo). Los consumidores que deciden
     "que toca hoy" corren en cliente (GameContainer/RotatingGameCard).
   - date acepta Date | numero(ms) | "YYYY-MM-DD" | fecha parseable.
   ========================================================= */

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/* =========================================================
   FORMATTERS (cache por zona: Intl es caro de crear)
   ========================================================= */

const formatterCache = new Map();

function getDayKeyFormatter(timeZone) {
  const cacheKey = timeZone === undefined ? "__device_local__" : timeZone;

  let formatter = formatterCache.get(cacheKey);

  if (formatter) {
    return formatter;
  }

  const options = {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  };

  if (timeZone !== undefined && timeZone !== null) {
    options.timeZone = timeZone;
  }

  formatter = new Intl.DateTimeFormat("en-CA", options);

  formatterCache.set(cacheKey, formatter);

  return formatter;
}

/* =========================================================
   CIVIL DAY NUMBER (YYYY-MM-DD <-> dias desde epoch)
   =========================================================
   "Dias civiles": solo calendario. Date.UTC se usa como
   util de aritmetica entera (nunca como instante para decidir
   el dia). Imune a DST.
   ========================================================= */

export function dayKeyToDayNum(dayKey) {
  if (typeof dayKey !== "string" || !DAY_KEY_PATTERN.test(dayKey)) {
    return null;
  }

  const year = Number(dayKey.slice(0, 4));
  const month = Number(dayKey.slice(5, 7));
  const day = Number(dayKey.slice(8, 10));

  return Date.UTC(year, month - 1, day) / 86400000;
}

export function dayNumToDayKey(dayNum) {
  if (!Number.isFinite(dayNum)) {
    return null;
  }

  const date = new Date(dayNum * 86400000);

  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function addDaysToDayKey(dayKey, amount) {
  const dayNum = dayKeyToDayNum(dayKey);

  if (dayNum === null) {
    return null;
  }

  return dayNumToDayKey(dayNum + amount);
}

/* =========================================================
   CALENDAR VALIDATOR
   =========================================================
   Regex + existencia real del dia calendario (flags 30/31 feb,
   bisiestos). "2026-02-30" y "2025-02-29" rechazados.
   ========================================================= */

export function isCalendarDayKey(dayKey) {
  if (typeof dayKey !== "string" || !DAY_KEY_PATTERN.test(dayKey)) {
    return false;
  }

  const year = Number(dayKey.slice(0, 4));
  const month = Number(dayKey.slice(5, 7));
  const day = Number(dayKey.slice(8, 10));

  if (month < 1 || month > 12 || day < 1) {
    return false;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));

  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/* =========================================================
   PARSE (compat: strings "YYYY-MM-DD" -> Date local)
   ========================================================= */

export function parseDayKey(dayKey) {
  if (dayKey instanceof Date) {
    return Number.isNaN(dayKey.getTime()) ? null : dayKey;
  }

  if (typeof dayKey === "string" && DAY_KEY_PATTERN.test(dayKey)) {
    const date = new Date(`${dayKey}T00:00:00`);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  if (typeof dayKey === "number") {
    const date = new Date(dayKey);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  return null;
}

/* =========================================================
   LOCAL DAY KEY
   =========================================================
   1) instante (Date | ms) -> clave calendario en la zona
      objetivo (ej. medianoche de Tokio = dia distinto al de BA).
   2) string "YYYY-MM-DD" -> la MISMA clave civil (validada),
      con o sin timeZone. La zona solo transforma instantes:
      nunca re-deriva una fecha calendario (UTC+13/UTC+14 safe).
   ========================================================= */

export function getLocalDayKey(date = null, options = null) {
  const timeZone = options && options.timeZone !== undefined ? options.timeZone : undefined;

  let source = null;

  if (date === null || date === undefined) {
    source = getCurrentDate();
  } else if (date instanceof Date) {
    source = Number.isNaN(date.getTime()) ? null : date;
  } else if (typeof date === "number") {
    source = new Date(date);

    if (Number.isNaN(source.getTime())) {
      source = null;
    }
  } else if (typeof date === "string" && DAY_KEY_PATTERN.test(date)) {
    /*
     * IMPORTANTE (strings "YYYY-MM-DD"):
     *
     * Un string civil YA ES una clave de calendario: devolverla
     * directa (previa validacion de existencia). No se re-deriva
     * por instante: en UTC+13/UTC+14 el mediodia UTC del dia D
     * cae AL DIA SIGUIENTE (UTC-noon + 14h = 02:00 del D+1), lo
     * que cambiaria la fecha accidentalmente.
     *
     * Con timeZone explicito el resultado es el MISMO string:
     * la zona solo aplica a instantes (Date/ms). Fechas
     * inexistentes (2026-02-30) -> null (sin roll-over).
     */
    if (isCalendarDayKey(date)) {
      return date;
    }

    return null;
  } else {
    source = parseDayKey(date);
  }

  if (!source) {
    return null;
  }

  const parts = getDayKeyFormatter(timeZone).formatToParts(source);

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;

  if (!year || !month || !day) {
    return null;
  }

  return `${year}-${month}-${day}`;
}

/* =========================================================
   YESTERDAY (calendario puro, sin DST drift)
   ========================================================= */

export function getYesterdayKey(date = null, options = null) {
  const dayKey = getLocalDayKey(date, options);

  if (!dayKey) {
    return null;
  }

  return addDaysToDayKey(dayKey, -1);
}

export { DAY_KEY_PATTERN as DAY_KEY_RE };
