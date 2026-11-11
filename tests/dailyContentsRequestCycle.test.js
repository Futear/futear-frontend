/**
 * Ciclo REAL de la peticion de contenidos diarios
 * (runDailyContentsLoad, extraido tal cual del hook):
 *
 *   1. exito aplicado una unica vez (sin autocancelacion por
 *      el flip de isLoading del propio loading)
 *   2. dos peticiones superpuestas (cambio de dia a mitad de
 *      fetch): la respuesta antigua NO aplica NADA y NO pisa
 *      el estado de carga del intento vigente
 *   3. desmontaje: la respuesta no aplica y el estado queda
 *      limpio (limpieza de SIEMPRE del dueno vigente)
 *   4. error: setErrorScope una unica vez, sin escrito del store
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DAILY_CONTENTS_RETRY_AFTER_MS,
  runDailyContentsLoad,
} from "@/lib/game-content/dailyContentsLoadCycle";

import { createDailyContentsRequestGate } from "@/lib/game-content/dailyContentsGate";

const DAY = "2026-11-09";
const URL_OK = "https://worker.example/api/game-contents/batch?day=x";

function okResponse(data) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ version: DAY, data }),
  };
}

/* =========================================================
   1. EXITO SIN AUTO-CANCELACION (isLoading flip del propio
      loading no invalida el intento activo)
   ========================================================= */

test("exito: la respuesta del intento activo se aplica UNA vez (sin autocancelacion)", async () => {
  const gate = createDailyContentsRequestGate();
  const loading = { current: false };
  const inFlightDay = { current: null };
  const loadingCalls = [];
  const writes = [];
  const errorsCleared = [];

  await runDailyContentsLoad({
    gate,
    loadingRef: loading,
    inFlightDayRef: inFlightDay,
    localDay: DAY,
    scopeKey: "scope-1",
    url: URL_OK,
    setLoadingScope: (key, value) => loadingCalls.push(value),
    setScopeContents: (key, payload) => writes.push(payload),
    clearErrorScope: (key) => errorsCleared.push(key),
    setErrorScope: () => {
      throw new Error("exito no debe escribir error");
    },
    isMounted: () => true,
    fetchImpl: async () => okResponse({ bingo: { seed: "v1" } }),
  });

  assert.deepEqual(loadingCalls, [true, false], "sin flip repetido");
  assert.equal(writes.length, 1, "el exito se aplica exactamente una vez");
  assert.deepEqual(writes[0], { version: DAY, data: { bingo: { seed: "v1" } } });
  assert.deepEqual(errorsCleared, ["scope-1"]);
  assert.equal(loading.current, false);
  assert.equal(inFlightDay.current, null);
});

/* =========================================================
   2. DOS PETICIONES SUPERPUESTAS (cambio de dia en vuelo)
   ========================================================= */

test("peticion del dia viejo superseded: no aplica y NO pisa el estado del intento vigente", async () => {
  const gate = createDailyContentsRequestGate();
  const loading = { current: false };
  const inFlightDay = { current: null };
  const loadingCalls = [];
  const writes = [];
  const storeEvents = [];

  let releaseOld;
  const oldGate = new Promise((resolve) => {
    releaseOld = resolve;
  });

  /* Intento A (dia viejo): fetch colgado hasta que B arranque
     y termine. */
  const promiseOld = runDailyContentsLoad({
    gate,
    loadingRef: loading,
    inFlightDayRef: inFlightDay,
    localDay: "2026-11-08",
    scopeKey: "scope-1",
    url: URL_OK,
    setLoadingScope: (key, value) => loadingCalls.push(value),
    setScopeContents: (key, payload) => writes.push(payload),
    clearErrorScope: (key) => storeEvents.push(["clear", key]),
    setErrorScope: (key, value) => storeEvents.push(["error", key, value.day]),
    isMounted: () => true,
    fetchImpl: async () => {
      await oldGate;
      return okResponse({ bingo: { seed: "VIEJO" } });
    },
  });

  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(inFlightDay.current, "2026-11-08");

  /* El usuario cruza medianoche: el effect re-corrre y arranca
     el intento B (dia nuevo, respuesta rapida). */
  const promiseNew = runDailyContentsLoad({
    gate,
    loadingRef: loading,
    inFlightDayRef: inFlightDay,
    localDay: DAY,
    scopeKey: "scope-1",
    url: URL_OK + "&cambio-de-dia=1",
    setLoadingScope: (key, value) => loadingCalls.push(value),
    setScopeContents: (key, payload) => writes.push(payload),
    clearErrorScope: (key) => storeEvents.push(["clear", key]),
    setErrorScope: (key, value) => storeEvents.push(["error", key, value.day]),
    isMounted: () => true,
    fetchImpl: async () => okResponse({ bingo: { seed: "NUEVO" } }),
  });

  /* B arranco (parte sincronica): B es vigente; A queda
     superseded (gate de secuencia). */
  assert.equal(inFlightDay.current, DAY);

  await promiseNew;

  /* El intento nuevo aplico su snapshot. */
  assert.deepEqual(
    writes,
    [{ version: DAY, data: { bingo: { seed: "NUEVO" } } }],
  );

  /* B termina (vigente) y limpia SU estado. */
  assert.equal(loading.current, false);
  assert.equal(inFlightDay.current, null);
  assert.deepEqual(loadingCalls.slice(-2), [true, false]);

  /* AHORA la respuesta vieja llega: obsoleta. Sin escrito del
     store, sin clear/error, y SIN limpiar refs ajenas
     (mientras el intento vigente ya finalizo, su tail no
     es dueono de nada). */
  releaseOld();
  await promiseOld;

  assert.deepEqual(writes.length, 1, "sobrevive el dia nuevo");
  assert.deepEqual(storeEvents, [["clear", "scope-1"]], "solo el vigente limpia error, nunca el obsoleto en ");
});

/* =========================================================
   3. DESMONTAJE
   ========================================================= */

test("desmontaje: la respuesta no aplica ni escribe error; el estado queda limpio", async () => {
  const gate = createDailyContentsRequestGate();
  const loading = { current: false };
  const inFlightDay = { current: null };
  const loadingCalls = [];
  const touched = [];

  await runDailyContentsLoad({
    gate,
    loadingRef: loading,
    inFlightDayRef: inFlightDay,
    localDay: DAY,
    scopeKey: "scope-2",
    url: URL_OK,
    setLoadingScope: (key, value) => loadingCalls.push(value),
    setScopeContents: () => touched.push("contents"),
    clearErrorScope: () => touched.push("clear"),
    setErrorScope: () => touched.push("error"),
    isMounted: () => false,
    fetchImpl: async () => okResponse({ bingo: { seed: "x" } }),
  });

  assert.deepEqual(touched, [], "ningun aplicado tras desmontaje");
  assert.deepEqual(loadingCalls, [true, false]);
  assert.equal(loading.current, false);
  assert.equal(inFlightDay.current, null);
});

/* =========================================================
   4. ERROR DEL CICLO
   ========================================================= */

test("error: setErrorScope una unica vez con dia y retryAt (1 h), sin escrito de contenido", async () => {
  const gate = createDailyContentsRequestGate();
  const loading = { current: false };
  const inFlightDay = { current: null };
  const errorsSet = [];
  const before = Date.now();

  await runDailyContentsLoad({
    gate,
    loadingRef: loading,
    inFlightDayRef: inFlightDay,
    localDay: DAY,
    scopeKey: "scope-3",
    url: URL_OK,
    setLoadingScope: () => {},
    setScopeContents: () => {
      throw new Error("nunca contenido tras error");
    },
    clearErrorScope: () => {
      throw new Error("sin clearErrorScope tras error");
    },
    setErrorScope: (key, value) => errorsSet.push(value),
    isMounted: () => true,
    /* 503 es TRANSITORIO: el ciclo agota sus 2 reintentos
       (delays cero para no esperar en el test) y recien
       entonces escribe errorScope UNA vez. */
    retryDelaysMs: [0, 0],
    fetchImpl: async () => {
      const error = new Error("HTTP 503");
      error.code = "http";
      error.status = 503;
      throw error;
    },
  });

  assert.equal(errorsSet.length, 1);
  assert.equal(errorsSet[0].day, DAY);
  assert.ok(errorsSet[0].retryAt >= before + DAILY_CONTENTS_RETRY_AFTER_MS - 5);
  assert.equal(loading.current, false);
  assert.equal(inFlightDay.current, null);
});
