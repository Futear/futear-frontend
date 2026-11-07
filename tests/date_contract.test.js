/**
 * Contrato de dayKey (YYYY-MM-DD) — día local por usuario.
 *
 * Valores esperados de fuentes independientes:
 *   - offsets fijos conocidos (BA, Tokio y Santiago fuera de
 *     transiciones; NY fuera de transición),
 *   - reglas USA estables para los límites de DST de NY,
 *   - aritmética civil para rachas/años bisiestos.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  getLocalDayKey,
  getYesterdayKey,
  addDaysToDayKey,
  dayKeyToDayNum,
  dayNumToDayKey,
  isCalendarDayKey,
  parseDayKey,
} from "@/lib/date/dayKey";

const BA = "America/Argentina/Buenos_Aires";
const TOKYO = "Asia/Tokyo";
const NY = "America/New_York";
const SANTIAGO = "America/Santiago";

/* =========================================================
   1) Misma selección (ya inscrita): día por zona
   ========================================================= */

test("instante 2026-11-06T02:30Z por zona (offsets fijos conocidos)", () => {
  const t = Date.parse("2026-11-06T02:30:00Z");

  /* UTC-3 (sin DST): 23:30 del 5 en Buenos Aires */
  assert.equal(getLocalDayKey(t, { timeZone: BA }), "2026-11-05");

  /* UTC+9: 11:30 del 6 en Tokio */
  assert.equal(getLocalDayKey(t, { timeZone: TOKYO }), "2026-11-06");

  /* EST UTC-5 (DST terminó el 2026-11-01): 21:30 del 5 en NY */
  assert.equal(getLocalDayKey(t, { timeZone: NY }), "2026-11-05");

  /* Chile veranal UTC-3 (DST activo en verano austral): 23:30 del 5 */
  assert.equal(getLocalDayKey(t, { timeZone: SANTIAGO }), "2026-11-05");
});

test("instante 2026-11-06T05:00Z (distintas fechas por zona)", () => {
  const t = Date.parse("2026-11-06T05:00:00Z");

  assert.equal(getLocalDayKey(t, { timeZone: TOKYO }), "2026-11-06"); // 14:00
  assert.equal(getLocalDayKey(t, { timeZone: BA }), "2026-11-06"); // 02:00
  assert.equal(getLocalDayKey(t, { timeZone: NY }), "2026-11-06"); // 00:00 EDT->EST? Nov 6 es EST: 00:00 6
});

/* cc: mismo instante, GMT+13 (Kiribati/NZ summer zone) llega primero el día */
test("23:59 -> 00:00 local en Tokio (cruce de día y de año)", () => {
  const beforeMidnight = Date.parse("2026-12-31T14:59:00Z"); // 23:59 Tokio 31/12
  const afterMidnight = Date.parse("2026-12-31T15:00:00Z"); // 00:00 Tokio 01/01

  assert.equal(getLocalDayKey(beforeMidnight, { timeZone: TOKYO }), "2026-12-31");
  assert.equal(getLocalDayKey(afterMidnight, { timeZone: TOKYO }), "2027-01-01");
});

test("23:59 -> 00:00 en Buenos Aires (UTC-3 fijo)", () => {
  const before = Date.parse("2026-11-06T02:59:00Z"); // 23:59 BA 5/11
  const after = Date.parse("2026-11-06T03:00:00Z"); // 00:00 BA 6/11

  assert.equal(getLocalDayKey(before, { timeZone: BA }), "2026-11-05");
  assert.equal(getLocalDayKey(after, { timeZone: BA }), "2026-11-06");
});

test("23:59 -> 00:00 en Nueva York", () => {
  const before = Date.parse("2026-11-04T04:59:00Z"); // 23:59 NY 3/11 (EST)
  const after = Date.parse("2026-11-04T05:00:00Z"); // 00:00 NY 4/11

  assert.equal(getLocalDayKey(before, { timeZone: NY }), "2026-11-03");
  assert.equal(getLocalDayKey(after, { timeZone: NY }), "2026-11-04");
});

/* =========================================================
   2) DST: Nueva York (reglas EE.UU.: empieza 2do domingo de
      marzo, termina 1er domingo de noviembre)
   ========================================================= */

test("NY: cruce de medianoche local vs transición DST primavera 2026-03-08", () => {
  /* 2026-03-08: 00:00 EST (05:00Z) -> key 03-08 */
  assert.equal(
    getLocalDayKey(Date.parse("2026-03-08T05:00:00Z"), { timeZone: NY }),
    "2026-03-08",
  );
  /* 23:59:59 EST del 07 (04:59:59Z) -> key 03-07 */
  assert.equal(
    getLocalDayKey(Date.parse("2026-03-08T04:59:59Z"), { timeZone: NY }),
    "2026-03-07",
  );
  /* En la propia transición (01:59:59 EST -> 03:00:00 EDT) el dayKey
     calendario sigue siendo 08 (el día 'se salta' 02:00, no la fecha). */
  assert.equal(
    getLocalDayKey(Date.parse("2026-03-08T06:59:59Z"), { timeZone: NY }),
    "2026-03-08",
  );
  assert.equal(
    getLocalDayKey(Date.parse("2026-03-08T07:00:00Z"), { timeZone: NY }),
    "2026-03-08",
  );
});

test("NY: día de 23h no descalza yesterday (addDaysToDayKey civil)", () => {
  assert.equal(getYesterdayKey("2026-03-09", { timeZone: NY }), "2026-03-08");
  assert.equal(getYesterdayKey("2026-03-08", { timeZone: NY }), "2026-03-07");
});

test("NY: transición DST otoño 2026-11-01 (día de 25h)", () => {
  /* 00:00 EDT (04:00Z) -> 01:00 EDT; la fecha calendario es 11-01 */
  assert.equal(
    getLocalDayKey(Date.parse("2026-11-01T04:00:00Z"), { timeZone: NY }),
    "2026-11-01",
  );
  /* 01:00 EST (06:00Z) tras atrasar el reloj: MISMA fecha 11-01 */
  assert.equal(
    getLocalDayKey(Date.parse("2026-11-01T06:00:00Z"), { timeZone: NY }),
    "2026-11-01",
  );
  /* 23:59:59 EDT del 31 de octubre (03:59:59Z) -> 10-31 */
  assert.equal(
    getLocalDayKey(Date.parse("2026-11-01T03:59:59Z"), { timeZone: NY }),
    "2026-10-31",
  );
});

/* =========================================================
   3) Santiago de Chile (DST austral)

   Fuera de las ventanas de transición los offsets son fijos:
   verano (aprox. sep-mar) UTC-3, invierno (abr-sep) UTC-4.
   ========================================================= */

test("Santiago: offsets de verano e invierno (lejos de transiciones)", () => {
  /* Mediados de enero: DST activa (UTC-3) */
  const summer = Date.parse("2026-01-15T10:00:00Z"); // 07:00 BA
  assert.equal(getLocalDayKey(summer, { timeZone: SANTIAGO }), "2026-01-15");

  /* Mediados de junio: hora oficial (UTC-4) */
  const winter = Date.parse("2026-06-15T10:00:00Z"); // 06:00
  assert.equal(getLocalDayKey(winter, { timeZone: SANTIAGO }), "2026-06-15");
});

test("Santiago: la aritmética de racha es civil, independiente de DST", () => {
  assert.equal(getYesterdayKey("2026-04-05", { timeZone: SANTIAGO }), "2026-04-04");
  assert.equal(getYesterdayKey("2026-09-07", { timeZone: SANTIAGO }), "2026-09-06");
});

/* =========================================================
   4) Cambio de mes y año, calendario puro
   ========================================================= */

test("addDaysToDayKey cruza meses y años correctamente", () => {
  assert.equal(addDaysToDayKey("2026-01-01", -1), "2025-12-31");
  assert.equal(addDaysToDayKey("2026-03-01", -1), "2026-02-28"); // 2026 NO bisiesto
  assert.equal(addDaysToDayKey("2028-03-01", -1), "2028-02-29"); // 2028 bisiesto
  assert.equal(addDaysToDayKey("2026-11-06", 7), "2026-11-13");
  assert.equal(addDaysToDayKey("2026-12-31", 1), "2027-01-01");
});

test("dayNum round-trip estable", () => {
  assert.equal(dayNumToDayKey(dayKeyToDayNum("2026-11-06")), "2026-11-06");
  assert.equal(dayNumToDayKey(dayKeyToDayNum("2026-11-06") - 7), "2026-10-30");
});

/* =========================================================
   5) Fechas inválidas y bisiestos
   ========================================================= */

test("isCalendarDayKey rechaza fechas inexistentes", () => {
  assert.equal(isCalendarDayKey("2026-02-30"), false);
  assert.equal(isCalendarDayKey("2025-02-29"), false); // 2025 no bisiesto
  assert.equal(isCalendarDayKey("2028-02-29"), true); // 2028 bisiesto
  assert.equal(isCalendarDayKey("2026-13-01"), false);
  assert.equal(isCalendarDayKey("2026-00-10"), false);
  assert.equal(isCalendarDayKey("2026-00-32"), false);
  assert.equal(isCalendarDayKey("2026-11-6"), false); // sin padding
  assert.equal(isCalendarDayKey("2026-1-06"), false);
  assert.equal(isCalendarDayKey("garbage"), false);
  assert.equal(isCalendarDayKey(""), false);
  assert.equal(isCalendarDayKey(null), false);
  assert.equal(isCalendarDayKey("2026-11-06"), true);
});

test("getLocalDayKey devuelve null para entradas inválidas", () => {
  assert.equal(getLocalDayKey("no-es-fecha"), null);
  assert.equal(getLocalDayKey(new Date("no-es-fecha")), null);
  assert.equal(getYesterdayKey("no-es-fecha"), null);
});

test("parseDayKey: idempotente", () => {
  const key = "2026-11-06";
  const parsed = parseDayKey(key);
  assert.ok(parsed instanceof Date);
  /* idempotente: parsear y volver a formatear conserva el día civil */
  assert.equal(getLocalDayKey(parsed), key);
});

/* =========================================================
   6) Inputs: número (ms) y Date directo
   ========================================================= */

test("getLocalDayKey acepta Date y ms deterministamente", () => {
  const ms = Date.parse("2027-01-15T20:00:00Z");

  /* 17:00 en Buenos Aires (UTC-3) */
  assert.equal(getLocalDayKey(ms, { timeZone: BA }), "2027-01-15");
  assert.equal(getLocalDayKey(new Date(ms), { timeZone: BA }), "2027-01-15");
});

/* =========================================================
   7) String civil + timeZone explicito (UTC+13 / UTC+14)
   ========================================================= */

test("string YYYY-MM-DD con timeZone: la fecha NO cambia (UTC+13/UTC+14)", () => {
  /* Pacific/Kiritimati = UTC+14, Auckland verano = UTC+13.
     Un mediodia UTC re-derivado caeria al dia SIGUIENTE en
     esas zonas; el string directo debe preservarse. */
  assert.equal(getLocalDayKey("2026-03-09", { timeZone: "Pacific/Kiritimati" }), "2026-03-09");
  assert.equal(getLocalDayKey("2026-03-09", { timeZone: "Pacific/Auckland" }), "2026-03-09");
  assert.equal(getLocalDayKey("2026-03-09", { timeZone: NY }), "2026-03-09");
  assert.equal(getLocalDayKey("2026-03-09", { timeZone: TOKYO }), "2026-03-09");
});

test("instante vs civil: para probar que la regla importa en UTC+14", () => {
  /* El MISMO dia D dandole como INSTANTE (mediodia UTC del D)
     SÍ cambia en UTC+14 (02:00 del D+1): por eso el string no
     debe pasar por el instante. */
  const noonUtc = Date.parse("2026-03-09T12:00:00Z");

  assert.equal(getLocalDayKey(noonUtc, { timeZone: "Pacific/Kiritimati" }), "2026-03-10");
  assert.equal(getLocalDayKey("2026-03-09", { timeZone: "Pacific/Kiritimati" }), "2026-03-09");
});

test("string civil inválido: null sin roll-over (con y sin timeZone)", () => {
  assert.equal(getLocalDayKey("2026-02-30"), null);
  assert.equal(getLocalDayKey("2026-02-30", { timeZone: NY }), null);
  assert.equal(getLocalDayKey("2025-02-29", { timeZone: TOKYO }), null);
});
