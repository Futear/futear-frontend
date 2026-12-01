/**
 * Auto-retry ACOTADO del ciclo de contenidos diarios
 * (runDailyContentsLoad, delays/sleep inyectados):
 *
 *   - transitorios (502/503/504, timeout, incomplete) -> hasta
 *     2 reintentos del MISMO ciclo, secuenciales, conservando
 *     el estado de carga y SIN errorScope prematuro.
 *   - permanentes (400/401/403/404, invalid, network) -> sin
 *     reintentos: errorScope inmediato.
 *   - cancelaciones (dia nuevo/supersede, desmontaje) durante
 *     la espera -> cero peticiones nuevas y cero escrituras.
 *   - agotado -> pantalla de error (errorScope) y el reintento
 *     manual posterior funciona con un ciclo nuevo.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DAILY_CONTENTS_RETRY_AFTER_MS,
  resolveDailyContentsErrorRetry,
  runDailyContentsLoad,
} from "@/lib/game-content/dailyContentsLoadCycle";
import {
  createDailyContentsRequestGate,
  DAILY_CONTENTS_RATE_LIMITED_CODE,
  DAILY_CONTENTS_RATE_LIMIT_MAX_AUTO_RECOVERIES,
  isDailyContentRetryAtBlocking,
  isDailyContentsRecoveryExhausted,
  isTransientDailyContentsError,
  resolveDailyContentsRecoveryPlan,
} from "@/lib/game-content/dailyContentsGate";

const DAY = "2026-11-11";
const NOW = Date.UTC(2026, 10, 11, 12, 0, 0);
const URL_OK = "https://worker.example/api/game-contents/batch?day=x";

const httpError = (status, headers = null) => ({
  ok: false,
  status,
  ...(headers
    ? { headers: { get: (name) => headers[name.toLowerCase()] ?? null } }
    : {}),
});

const okResponse = (data) => ({
  ok: true,
  status: 200,
  json: async () => ({ version: DAY, data }),
});

/* fetchImpl por COLA de respuestas: registra las llamadas. */
function fetchQueue(responses) {
  const calls = [];

  return {
    calls,
    fetchImpl: async () => {
      const index = calls.length;

      calls.push(index);

      const next = responses[index];

      if (!next) {
        throw new Error("peticion inesperada del ciclo");
      }

      if (next.hang) {
        return next.hang();
      }

      return next.response;
    },
  };
}

function makeHarness({ gate, scopeKey = "scope-1" } = {}) {
  const loading = { current: false };
  const inFlightDay = { current: null };
  const loadingCalls = [];
  const writes = [];
  const errorsSet = [];
  const cleared = [];

  return {
    loading,
    inFlightDay,
    loadingCalls,
    writes,
    errorsSet,
    cleared,
    scopeKey,
    handlers: {
      setLoadingScope: (key, value) => loadingCalls.push(value),
      setScopeContents: (key, payload) => writes.push(payload),
      clearErrorScope: (key) => cleared.push(key),
      setErrorScope: (key, value) => errorsSet.push(value),
    },
  };
}

/* =========================================================
   1. EXITO AUTOMATICO: 504 -> 200
   ========================================================= */

test("504 -> 200: reintento automatico exitoso, sin errorScope y sin pantalla de error", async () => {
  const gate = createDailyContentsRequestGate();
  const queue = fetchQueue([
    { response: httpError(504) },
    { response: okResponse({ bingo: { seed: "v1" } }) },
  ]);
  const harness = makeHarness({ gate });

  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    requiredGeneratedGameTypes: ["bingo"],
    retryDelaysMs: [1, 1],
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl: queue.fetchImpl,
  });

  assert.deepEqual(queue.calls, [0, 1], "exactamente 2 solicitudes secuenciales");
  assert.deepEqual(harness.writes, [
    { version: DAY, data: { bingo: { seed: "v1" } } },
  ]);
  assert.deepEqual(harness.errorsSet, [], "NUNCA errorScope prematuro");
  assert.deepEqual(harness.cleared, ["scope-1"]);
  assert.deepEqual(harness.loadingCalls, [true, false]);
  assert.equal(harness.loading.current, false);
  assert.equal(harness.inFlightDay.current, null);
});

/* =========================================================
   2. EXITO DENTRO DEL LIMITE: 503 -> 503 -> 200
   ========================================================= */

test("503 -> 503 -> 200: exito en el segundo reintento (3 solicitudes en total)", async () => {
  const gate = createDailyContentsRequestGate();
  const queue = fetchQueue([
    { response: httpError(503) },
    { response: httpError(503) },
    { response: okResponse({ bingo: { seed: "v2" } }) },
  ]);
  const harness = makeHarness({ gate });

  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    requiredGeneratedGameTypes: ["bingo"],
    retryDelaysMs: [1, 1],
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl: queue.fetchImpl,
  });

  assert.deepEqual(queue.calls, [0, 1, 2]);
  assert.equal(harness.writes.length, 1);
  assert.deepEqual(harness.errorsSet, []);
});

/* =========================================================
   3. AGOTAMIENTO: 504 x3 -> errorScope UNA vez
   ========================================================= */

test("504 x3: reintentos agotados -> errorScope del dia con retryAt (pantalla de error)", async () => {
  const gate = createDailyContentsRequestGate();
  const queue = fetchQueue([
    { response: httpError(504) },
    { response: httpError(504) },
    { response: httpError(504) },
  ]);
  const harness = makeHarness({ gate });
  const before = Date.now();

  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    requiredGeneratedGameTypes: ["bingo"],
    retryDelaysMs: [0, 0],
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl: queue.fetchImpl,
  });

  assert.deepEqual(queue.calls, [0, 1, 2], "3 solicitudes como maximo");
  assert.equal(harness.writes.length, 0);
  assert.equal(harness.errorsSet.length, 1);
  assert.equal(harness.errorsSet[0].day, DAY);
  assert.equal(harness.errorsSet[0].code, "http");
  assert.ok(
    harness.errorsSet[0].retryAt >= before + DAILY_CONTENTS_RETRY_AFTER_MS - 5,
  );
  assert.equal(harness.loading.current, false);
  assert.equal(harness.inFlightDay.current, null);
});

/* =========================================================
   4. PERMANENTES: SIN REINTENTOS
   ========================================================= */

test("HTTP 400: cero reintentos automaticos", async () => {
  const gate = createDailyContentsRequestGate();
  const queue = fetchQueue([{ response: httpError(400) }]);
  const harness = makeHarness({ gate });

  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    retryDelaysMs: [1, 1],
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl: queue.fetchImpl,
  });

  assert.deepEqual(queue.calls, [0], "una unica solicitud");
  assert.equal(harness.errorsSet.length, 1);
  assert.equal(harness.writes.length, 0);
});

test("JSON invalido (code invalid): cero reintentos automaticos", async () => {
  const gate = createDailyContentsRequestGate();
  const queue = fetchQueue([
    {
      response: {
        ok: true,
        status: 200,
        json: async () => ({ version: "otro-dia", data: {} }),
      },
    },
  ]);
  const harness = makeHarness({ gate });

  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    retryDelaysMs: [1, 1],
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl: queue.fetchImpl,
  });

  assert.deepEqual(queue.calls, [0]);
  assert.equal(harness.errorsSet.length, 1);
});

/* =========================================================
   5. INCOMPLETE: REINTENTO ACOTADO (validacion generated)
   ========================================================= */

test("batch incomplete -> reintento automatico -> snapshot completo", async () => {
  const gate = createDailyContentsRequestGate();
  const queue = fetchQueue([
    { response: okResponse({}) },
    { response: okResponse({ bingo: { seed: "completo" } }) },
  ]);
  const harness = makeHarness({ gate });

  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    requiredGeneratedGameTypes: ["bingo"],
    retryDelaysMs: [1, 1],
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl: queue.fetchImpl,
  });

  assert.deepEqual(queue.calls, [0, 1]);
  assert.deepEqual(harness.writes, [
    { version: DAY, data: { bingo: { seed: "completo" } } },
  ]);
  assert.deepEqual(harness.errorsSet, []);
});

test("batch incomplete x3: agotamiento con errorScope (nunca exito parcial)", async () => {
  const gate = createDailyContentsRequestGate();
  const queue = fetchQueue([
    { response: okResponse({}) },
    { response: okResponse({}) },
    { response: okResponse({}) },
  ]);
  const harness = makeHarness({ gate });

  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    requiredGeneratedGameTypes: ["bingo"],
    retryDelaysMs: [0, 0],
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl: queue.fetchImpl,
  });

  assert.deepEqual(queue.calls, [0, 1, 2]);
  assert.equal(harness.writes.length, 0, "NUNCA se aplica batch parcial");
  assert.equal(harness.errorsSet.length, 1);
});

/* =========================================================
   6. EXITO INMEDIATO: NINGUN REINTENTO PROGRAMADO
   ========================================================= */

test("exito inmediato: una unica solicitud, sin esperas ni reintentos", async () => {
  const gate = createDailyContentsRequestGate();
  const queue = fetchQueue([{ response: okResponse({ bingo: { seed: "ok" } }) }]);
  const harness = makeHarness({ gate });

  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    requiredGeneratedGameTypes: ["bingo"],
    retryDelaysMs: [1, 1],
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl: queue.fetchImpl,
  });

  assert.deepEqual(queue.calls, [0]);
  assert.equal(harness.writes.length, 1);
  assert.deepEqual(harness.errorsSet, []);
});

/* =========================================================
   7. CLASIFICADOR PURO (casos limite)
   ========================================================= */

test("isTransientDailyContentsError: 502/503/504/timeout/incomplete SI; 400/401/404/invalid/network NO", () => {
  assert.equal(isTransientDailyContentsError({ code: "http", status: 502 }), true);
  assert.equal(isTransientDailyContentsError({ code: "http", status: 503 }), true);
  assert.equal(isTransientDailyContentsError({ code: "http", status: 504 }), true);
  assert.equal(isTransientDailyContentsError({ code: "timeout" }), true);
  assert.equal(isTransientDailyContentsError({ code: "incomplete" }), true);

  assert.equal(isTransientDailyContentsError({ code: "http", status: 400 }), false);
  assert.equal(isTransientDailyContentsError({ code: "http", status: 401 }), false);
  assert.equal(isTransientDailyContentsError({ code: "http", status: 404 }), false);
  assert.equal(isTransientDailyContentsError({ code: "http", status: 429 }), false);
  assert.equal(isTransientDailyContentsError({ code: "http", status: 500 }), false);
  assert.equal(isTransientDailyContentsError({ code: "invalid" }), false);
  assert.equal(isTransientDailyContentsError({ code: "network" }), false);
  assert.equal(isTransientDailyContentsError(null), false);
  assert.equal(isTransientDailyContentsError(undefined), false);
  assert.equal(isTransientDailyContentsError({}), false);
});

/* =========================================================
   8. CAMBIO DE DIA DURANTE LA ESPERA: NINGUNA PETICION
      OBSOLETA
   ========================================================= */

test("supersede durante la espera: el ciclo viejo cancela sin segundo intento ni escrituras", async () => {
  const gate = createDailyContentsRequestGate();
  let calls = 0;
  let writes = 0;
  let errors = 0;

  const promiseOld = runDailyContentsLoad({
    gate,
    loadingRef: { current: false },
    inFlightDayRef: { current: null },
    localDay: "2026-11-10",
    scopeKey: "scope-1",
    url: URL_OK,
    retryDelaysMs: [200, 250],
    setLoadingScope: () => {},
    setScopeContents: () => {
      writes += 1;
    },
    clearErrorScope: () => {},
    setErrorScope: () => {
      errors += 1;
    },
    isMounted: () => true,
    fetchImpl: async () => {
      calls += 1;

      if (calls === 1) {
        /* Durante la espera arranca el ciclo del dia nuevo
           (mismo gesto del hook: gate.start() del nuevo ciclo). */
        setTimeout(() => gate.start(), 10);

        return httpError(504);
      }

      throw new Error("el ciclo obsoleto NO debe repetir la peticion");
    },
  });

  await promiseOld;

  assert.equal(calls, 1, "cero peticiones obsoletas");
  assert.equal(writes, 0);
  assert.equal(errors, 0);
});

/* =========================================================
   9. DESMONTAJE DURANTE LA ESPERA: ESPERA CANCELADA, TIMERS
      SIN EFECTO, SIN ESCRITURAS
   ========================================================= */

test("desmontaje durante la espera: sin nuevas peticiones ni estados obsoletos", async () => {
  const gate = createDailyContentsRequestGate();
  let mounted = true;
  let calls = 0;
  let writes = 0;
  let errors = 0;
  const loading = { current: false };

  await runDailyContentsLoad({
    gate,
    loadingRef: loading,
    inFlightDayRef: { current: null },
    localDay: DAY,
    scopeKey: "scope-2",
    url: URL_OK,
    retryDelaysMs: [200, 250],
    setLoadingScope: () => {},
    setScopeContents: () => {
      writes += 1;
    },
    clearErrorScope: () => {},
    setErrorScope: () => {
      errors += 1;
    },
    isMounted: () => mounted,
    fetchImpl: async () => {
      calls += 1;

      if (calls === 1) {
        setTimeout(() => {
          mounted = false;
        }, 10);

        return httpError(504);
      }

      throw new Error("el ciclo desmontado NO debe repetir la peticion");
    },
  });

  assert.equal(calls, 1);
  assert.equal(writes, 0);
  assert.equal(errors, 0);
  assert.equal(loading.current, false, "limpieza del finally del ciclo vigente");
});

/* =========================================================
   10. REINTENTO MANUAL DESPUES DE AGOTAR LOS AUTOMATICOS
   ========================================================= */

test("reintento manual tras agotamiento: ciclo nuevo con gate.start() y exito", async () => {
  const gate = createDailyContentsRequestGate();
  const harness = makeHarness({ gate });
  let calls = 0;

  const fetchImpl = async () => {
    const index = calls;

    calls += 1;

    if (index < 3) {
      return httpError(504);
    }

    return okResponse({ bingo: { seed: "manual-ok" } });
  };

  /* Ciclo 1: agotamiento (errorScope). */
  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    requiredGeneratedGameTypes: ["bingo"],
    retryDelaysMs: [0, 0],
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl,
  });

  assert.equal(harness.errorsSet.length, 1);

  /* Ciclo 2 (reintento manual del usuario): el hook re-ejecuta
     el efecto y el nuevo ciclo toma gate.start(). */
  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    requiredGeneratedGameTypes: ["bingo"],
    retryDelaysMs: [0, 0],
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl,
  });

  assert.equal(calls, 4, "3 agotados + 1 del manual");
  assert.deepEqual(harness.writes, [
    { version: DAY, data: { bingo: { seed: "manual-ok" } } },
  ]);
  assert.deepEqual(harness.cleared, ["scope-1"], "errorScope limpiado al exito");
});

/* =========================================================
   11. RESPUESTA ANTIGUA DEL CICLO SUPERSEDED: NUNCA PISA EL
       CONTENIDO VIGENTE (ni sesiones: solo su scopeKey)
   ========================================================= */

test("respuesta antigua tras supersede: cero escritura, el vigente conserva SU snapshot", async () => {
  const gate = createDailyContentsRequestGate();
  let releaseOld;
  const releaseOldPromise = new Promise((resolve) => {
    releaseOld = resolve;
  });
  let oldCalls = 0;
  const writes = [];
  const loading = { current: false };
  const inFlightDay = { current: null };

  const promiseOld = runDailyContentsLoad({
    gate,
    loadingRef: loading,
    inFlightDayRef: inFlightDay,
    localDay: "2026-11-10",
    scopeKey: "scope-shared",
    url: URL_OK,
    retryDelaysMs: [0, 0],
    setLoadingScope: () => {},
    setScopeContents: (key, payload) => writes.push({ key, payload }),
    clearErrorScope: () => {},
    setErrorScope: () => {},
    isMounted: () => true,
    fetchImpl: async () => {
      oldCalls += 1;

      if (oldCalls === 1) {
        await releaseOldPromise;

        return okResponse({ bingo: { seed: "VIEJO" } });
      }

      throw new Error("peticion inesperada del ciclo viejo");
    },
  });

  await new Promise((resolve) => setTimeout(resolve, 0));

  /* El dia cambia: el hook arranca el ciclo nuevo. */
  const promiseNew = runDailyContentsLoad({
    gate,
    loadingRef: loading,
    inFlightDayRef: inFlightDay,
    localDay: DAY,
    scopeKey: "scope-shared",
    url: URL_OK,
    requiredGeneratedGameTypes: ["bingo"],
    retryDelaysMs: [0, 0],
    setLoadingScope: () => {},
    setScopeContents: (key, payload) => writes.push({ key, payload }),
    clearErrorScope: () => {},
    setErrorScope: () => {},
    isMounted: () => true,
    fetchImpl: async () => okResponse({ bingo: { seed: "NUEVO" } }),
  });

  await promiseNew;

  assert.deepEqual(writes, [
    {
      key: "scope-shared",
      payload: { version: DAY, data: { bingo: { seed: "NUEVO" } } },
    },
  ]);

  /* La respuesta vieja llega DESPUES: obsoleta. */
  releaseOld();
  await promiseOld;

  assert.equal(oldCalls, 1);
  assert.equal(writes.length, 1, "el snapshot vigente NO es pisado");
});

/* =========================================================
   12. HTTP 429: SIN REINTENTOS INMEDIATOS Y RETRYAT FIJO CORTO
   ========================================================= */

test("429 con Retry-After: UNA solicitud y retryAt fijo = now + Retry-After", async () => {
  const gate = createDailyContentsRequestGate();
  const queue = fetchQueue([
    { response: httpError(429, { "retry-after": "45" }) },
  ]);
  const harness = makeHarness({ gate });

  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    requiredGeneratedGameTypes: ["bingo"],
    retryDelaysMs: [1, 1],
    nowFn: () => NOW,
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl: queue.fetchImpl,
  });

  assert.deepEqual(queue.calls, [0], "429 NO entra en los reintentos de 1,5/2,5 s");
  assert.equal(harness.writes.length, 0, "nunca contenido tras 429");
  assert.deepEqual(harness.errorsSet, [
    {
      day: DAY,
      code: DAILY_CONTENTS_RATE_LIMITED_CODE,
      retryAt: NOW + 45_000,
      autoRetries: 0,
    },
  ]);
});

test("429 sin Retry-After o invalido: retryAt = now + 60 s (nunca 1 h)", async () => {
  for (const headers of [undefined, { "retry-after": "x" }]) {
    const gate = createDailyContentsRequestGate();
    const queue = fetchQueue([{ response: httpError(429, headers) }]);
    const harness = makeHarness({ gate });

    await runDailyContentsLoad({
      gate,
      loadingRef: harness.loading,
      inFlightDayRef: harness.inFlightDay,
      localDay: DAY,
      scopeKey: harness.scopeKey,
      url: URL_OK,
      retryDelaysMs: [1, 1],
      nowFn: () => NOW,
      ...harness.handlers,
      isMounted: () => true,
      fetchImpl: queue.fetchImpl,
    });

    assert.deepEqual(queue.calls, [0]);
    assert.deepEqual(harness.errorsSet, [
      {
        day: DAY,
        code: DAILY_CONTENTS_RATE_LIMITED_CODE,
        retryAt: NOW + 60_000,
        autoRetries: 0,
      },
    ]);
  }
});

test("429: Retry-After mayor al maximo se guarda acotado a 120 s", async () => {
  const gate = createDailyContentsRequestGate();
  const queue = fetchQueue([
    { response: httpError(429, { "retry-after": "9999" }) },
  ]);
  const harness = makeHarness({ gate });

  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    retryDelaysMs: [0, 0],
    nowFn: () => NOW,
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl: queue.fetchImpl,
  });

  assert.equal(harness.errorsSet[0].retryAt, NOW + 120_000);
});

test("resolveDailyContentsErrorRetry: 429 corto; 503/504 conservan 1 h", () => {
  assert.deepEqual(
    resolveDailyContentsErrorRetry({
      error: { code: "http", status: 429, retryAfterMs: 30_000 },
      now: NOW,
    }),
    {
      code: DAILY_CONTENTS_RATE_LIMITED_CODE,
      retryAt: NOW + 30_000,
      autoRetries: 0,
    },
  );

  assert.deepEqual(
    resolveDailyContentsErrorRetry({
      error: { code: "http", status: 429 },
      now: NOW,
    }),
    {
      code: DAILY_CONTENTS_RATE_LIMITED_CODE,
      retryAt: NOW + 60_000,
      autoRetries: 0,
    },
  );

  for (const status of [503, 504]) {
    assert.deepEqual(
      resolveDailyContentsErrorRetry({
        error: { code: "http", status },
        now: NOW,
      }),
      { code: "http", retryAt: NOW + DAILY_CONTENTS_RETRY_AFTER_MS },
    );
  }
});

test("reintento manual tras 429: ciclo nuevo con exito y errorScope limpiado", async () => {
  const gate = createDailyContentsRequestGate();
  const harness = makeHarness({ gate });
  let calls = 0;

  const fetchImpl = async () => {
    const index = calls;
    calls += 1;

    if (index === 0) {
      return httpError(429, { "retry-after": "30" });
    }

    return okResponse({ bingo: { seed: "manual-429" } });
  };

  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    requiredGeneratedGameTypes: ["bingo"],
    retryDelaysMs: [0, 0],
    nowFn: () => NOW,
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl,
  });

  assert.equal(calls, 1);
  assert.equal(harness.errorsSet.length, 1);

  /* El boton Reintentar arranca un ciclo nuevo (gate.start) y
     bypasea el retryAt en el hook; aqui se prueba el ciclo. */
  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    requiredGeneratedGameTypes: ["bingo"],
    retryDelaysMs: [0, 0],
    nowFn: () => NOW,
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl,
  });

  assert.equal(calls, 2);
  assert.deepEqual(harness.writes, [
    { version: DAY, data: { bingo: { seed: "manual-429" } } },
  ]);
  assert.deepEqual(harness.cleared, ["scope-1"]);
});

/* =========================================================
   13. EPISODIO 429: TOPE DE DOS RECUPERACIONES AUTOMATICAS
   ========================================================= */

test("429 consecutivos: episodio 0 -> 1 -> 2 y detencion definitiva", async () => {
  const gate = createDailyContentsRequestGate();
  const harness = makeHarness({ gate });
  let prevErrorScope = null;

  for (let i = 0; i < 3; i += 1) {
    const queue = fetchQueue([
      { response: httpError(429, { "retry-after": "30" }) },
    ]);

    await runDailyContentsLoad({
      gate,
      loadingRef: harness.loading,
      inFlightDayRef: harness.inFlightDay,
      localDay: DAY,
      scopeKey: harness.scopeKey,
      url: URL_OK,
      requiredGeneratedGameTypes: ["bingo"],
      retryDelaysMs: [1, 1],
      nowFn: () => NOW,
      ...harness.handlers,
      isMounted: () => true,
      fetchImpl: queue.fetchImpl,
      getPrevErrorScope: () => prevErrorScope,
    });

    assert.deepEqual(queue.calls, [0], "429: UNA solicitud por ciclo");

    prevErrorScope = harness.errorsSet[i];
  }

  assert.deepEqual(
    harness.errorsSet.map((scope) => scope.autoRetries),
    [0, 1, 2],
    "solicitud inicial + maximo 2 recuperaciones",
  );

  assert.equal(
    harness.errorsSet[2].retryAt,
    NOW + 30_000,
    "cada intento respeta Retry-After con vencimiento fijo",
  );

  const exhausted = harness.errorsSet[2];

  assert.equal(isDailyContentsRecoveryExhausted(exhausted), true);

  assert.equal(
    resolveDailyContentsRecoveryPlan({
      errorScope: exhausted,
      localDay: DAY,
      now: NOW,
    }),
    null,
    "sin cuarto intento: no se programa timer",
  );

  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope: exhausted,
      localDay: DAY,
      now: NOW + 10 * 60 * 60 * 1000,
    }),
    true,
    "renders o cambios de dependencias NO emiten pedidos automaticos",
  );

  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope: exhausted,
      localDay: DAY,
      now: NOW,
      manualRetry: true,
    }),
    false,
    "el reintento manual sigue disponible",
  );
});

test("reintento manual tras 429 agotado: resetEpisode reinicia el contador", async () => {
  const gate = createDailyContentsRequestGate();
  const harness = makeHarness({ gate });
  const prevErrorScope = {
    day: DAY,
    code: DAILY_CONTENTS_RATE_LIMITED_CODE,
    retryAt: NOW,
    autoRetries: DAILY_CONTENTS_RATE_LIMIT_MAX_AUTO_RECOVERIES,
  };

  const queue = fetchQueue([
    { response: httpError(429, { "retry-after": "30" }) },
  ]);

  await runDailyContentsLoad({
    gate,
    loadingRef: harness.loading,
    inFlightDayRef: harness.inFlightDay,
    localDay: DAY,
    scopeKey: harness.scopeKey,
    url: URL_OK,
    retryDelaysMs: [1, 1],
    nowFn: () => NOW,
    ...harness.handlers,
    isMounted: () => true,
    fetchImpl: queue.fetchImpl,
    getPrevErrorScope: () => prevErrorScope,
    resetEpisode: true,
  });

  assert.deepEqual(queue.calls, [0]);
  assert.equal(
    harness.errorsSet[0].autoRetries,
    0,
    "episodio nuevo: quedan 2 recuperaciones automaticas",
  );
});

test("episodio de 429: cambio de dia o de code lo reinicia", () => {
  const err429 = { code: "http", status: 429, retryAfterMs: 30_000 };

  assert.equal(
    resolveDailyContentsErrorRetry({
      error: err429,
      now: NOW,
      localDay: "2026-11-12",
      prevErrorScope: {
        day: DAY,
        code: DAILY_CONTENTS_RATE_LIMITED_CODE,
        retryAt: NOW,
        autoRetries: DAILY_CONTENTS_RATE_LIMIT_MAX_AUTO_RECOVERIES,
      },
    }).autoRetries,
    0,
    "cambio de dia: episodio nuevo",
  );

  assert.equal(
    resolveDailyContentsErrorRetry({
      error: err429,
      now: NOW,
      localDay: DAY,
      prevErrorScope: { day: DAY, code: "http", retryAt: NOW },
    }).autoRetries,
    0,
    "el error previo no era 429: episodio nuevo",
  );
});

test("otros errores (400/500/503): sin contador, 1 h y SIN timer automatico", () => {
  for (const status of [400, 500, 503]) {
    const retry = resolveDailyContentsErrorRetry({
      error: { code: "http", status },
      now: NOW,
      localDay: DAY,
      prevErrorScope: {
        day: DAY,
        code: DAILY_CONTENTS_RATE_LIMITED_CODE,
        retryAt: NOW,
        autoRetries: DAILY_CONTENTS_RATE_LIMIT_MAX_AUTO_RECOVERIES,
      },
    });

    assert.equal(retry.code, "http");
    assert.equal(
      retry.retryAt,
      NOW + DAILY_CONTENTS_RETRY_AFTER_MS,
      "comportamiento previo: 1 h",
    );
    assert.equal(retry.autoRetries, undefined, "sin contador para no-429");

    assert.equal(
      resolveDailyContentsRecoveryPlan({
        errorScope: { day: DAY, ...retry },
        localDay: DAY,
        now: NOW,
      }),
      null,
      `H2: sin recuperacion automatica para HTTP ${status}`,
    );
  }
});
