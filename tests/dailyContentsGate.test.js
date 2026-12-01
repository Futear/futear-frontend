/**
 * Contrato de dailyContentsGate:
 *   - retryAt (1 h) protege la carga AUTOMATICA del mismo dia
 *   - el reintento MANUAL la bypassa SIEMPRE (no espera 1 h)
 *   - el gate de secuencia descarta respuestas obsoletas entre
 *     reintentos / cambios de dia / desmontaje
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  createDailyContentsRequestGate,
  DAILY_CONTENTS_RATE_LIMITED_CODE,
  DAILY_CONTENTS_RATE_LIMIT_MAX_AUTO_RECOVERIES,
  getDailyContentsRetryDelayMs,
  isDailyContentRetryAtBlocking,
  isDailyContentsRecoveryExhausted,
  isSameDailyContentsError,
  resolveDailyContentsRecoveryPlan,
  scheduleDailyContentsRecovery,
} from "@/lib/game-content/dailyContentsGate";

const DAY = "2026-11-09";
const NOW = Date.UTC(2026, 10, 9, 12, 0, 0);
const RETRY_AT = NOW + 60 * 60 * 1000; // 1 hora en el futuro

/* =========================================================
   RETRYAT vs REINTENTO MANUAL
   ========================================================= */

test("carga automatica bloqueada por retryAt vigente del mismo dia", () => {
  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope: { day: DAY, retryAt: RETRY_AT },
      localDay: DAY,
      now: NOW,
    }),
    true,
  );
});

test("reintento manual no espera la hora (retryAt sin efecto)", () => {
  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope: { day: DAY, retryAt: RETRY_AT },
      localDay: DAY,
      now: NOW,
      manualRetry: true,
    }),
    false,
  );
});

test("sin bloqueo cuando no hay error, el dia cambio o el retryAt vencio", () => {
  assert.equal(
    isDailyContentRetryAtBlocking({ errorScope: null, localDay: DAY, now: NOW }),
    false,
  );

  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope: { day: DAY, retryAt: RETRY_AT },
      localDay: "2026-11-10",
      now: NOW,
    }),
    false,
  );

  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope: { day: DAY, retryAt: NOW - 1 },
      localDay: DAY,
      now: NOW,
    }),
    false,
  );

  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope: { day: DAY },
      localDay: DAY,
      now: NOW,
    }),
    false,
  );
});

/* =========================================================
   GATE DE SECUENCIA: respuestas obsoletas NO se aplican
   ========================================================= */

test("dos reintentos consecutivos: la respuesta del intento anterior queda obsoleta", () => {
  const gate = createDailyContentsRequestGate();

  const intentoA = gate.start();

  assert.equal(gate.isCurrent(intentoA), true);

  /* El usuario reintenta (intento B) antes de que la respuesta
     A tarde: A queda obsoleta, B es vigente. */
  const intentoB = gate.start();

  assert.equal(gate.isCurrent(intentoA), false, "A es obsoleta: no aplica");
  assert.equal(gate.isCurrent(intentoB), true, "B es vigente: aplica");
});

test("cambio de dia: toda respuesta previa queda obsoleta", () => {
  const gate = createDailyContentsRequestGate();

  const respuestaDia1 = gate.start();

  gate.start();

  assert.equal(gate.isCurrent(respuestaDia1), false);
});

test("un intento vigente sin sucesor sigue siendo actual", () => {
  const gate = createDailyContentsRequestGate();

  const intento = gate.start();

  assert.equal(gate.isCurrent(intento), true);
  assert.equal(gate.isCurrent(intento), true, "repetible sin efecto secundario");
});

/* =========================================================
   429: BLOQUEO CORTO CON VENCIMIENTO FIJO + TIMER CONTROLADO
   ========================================================= */

test("429: retryAt corto bloquea solo hasta vencer y NO se extiende", () => {
  const retryAt = NOW + 60_000;
  const errorScope = { day: DAY, code: "rate_limited", retryAt };

  assert.equal(
    isDailyContentRetryAtBlocking({ errorScope, localDay: DAY, now: NOW }),
    true,
  );

  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope,
      localDay: DAY,
      now: retryAt - 1,
    }),
    true,
  );

  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope,
      localDay: DAY,
      now: retryAt,
    }),
    false,
    "vencido: la carga automatica vuelve a intentar",
  );

  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope,
      localDay: DAY,
      now: retryAt + 5 * 60_000,
    }),
    false,
    "el vencimiento es fijo: no se desplaza en el tiempo",
  );
});

test("reintento manual tras 429: ignora el retryAt corto", () => {
  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope: { day: DAY, code: "rate_limited", retryAt: NOW + 60_000 },
      localDay: DAY,
      now: NOW,
      manualRetry: true,
    }),
    false,
  );
});

test("getDailyContentsRetryDelayMs: restante del bloqueo o null", () => {
  const retryAt = NOW + 90_000;
  const errorScope = { day: DAY, retryAt };

  assert.equal(
    getDailyContentsRetryDelayMs({ errorScope, localDay: DAY, now: NOW }),
    90_000,
  );

  assert.equal(
    getDailyContentsRetryDelayMs({ errorScope, localDay: DAY, now: retryAt }),
    null,
  );

  assert.equal(
    getDailyContentsRetryDelayMs({
      errorScope,
      localDay: "2026-11-10",
      now: NOW,
    }),
    null,
  );

  assert.equal(
    getDailyContentsRetryDelayMs({ errorScope: null, localDay: DAY, now: NOW }),
    null,
  );

  assert.equal(
    getDailyContentsRetryDelayMs({
      errorScope: { day: DAY, retryAt: "no-numero" },
      localDay: DAY,
      now: NOW,
    }),
    null,
  );
});

test("isSameDailyContentsError: solo el MISMO error del dia (sin exigir vencimiento)", () => {
  const retryAt = NOW + 60_000;
  const errorScope = { day: DAY, code: "rate_limited", retryAt };

  assert.equal(
    isSameDailyContentsError({
      errorScope,
      expectedRetryAt: retryAt,
      localDay: DAY,
    }),
    true,
    "mismo error: el timer puede re-armarse aunque aun no venza",
  );

  assert.equal(
    isSameDailyContentsError({
      errorScope: undefined,
      expectedRetryAt: retryAt,
      localDay: DAY,
    }),
    false,
    "reintento manual exitoso: errorScope ya limpiado",
  );

  assert.equal(
    isSameDailyContentsError({
      errorScope: { day: DAY, retryAt: retryAt + 30_000 },
      expectedRetryAt: retryAt,
      localDay: DAY,
    }),
    false,
    "un 429 nuevo programo su propio timer",
  );

  assert.equal(
    isSameDailyContentsError({
      errorScope,
      expectedRetryAt: retryAt,
      localDay: "2026-11-10",
    }),
    false,
    "cambio de dia",
  );
});

/* =========================================================
   EPISODIO 429 AGOTADO: RECUPERACION SOLO MANUAL
   ========================================================= */

test("isDailyContentsRecoveryExhausted: solo 429 con autoRetries >= 2", () => {
  const max = DAILY_CONTENTS_RATE_LIMIT_MAX_AUTO_RECOVERIES;

  assert.equal(max, 2, "tope: 2 recuperaciones automaticas por episodio");

  assert.equal(
    isDailyContentsRecoveryExhausted({
      code: DAILY_CONTENTS_RATE_LIMITED_CODE,
      autoRetries: max - 1,
    }),
    false,
    "queda 1 recuperacion",
  );

  assert.equal(
    isDailyContentsRecoveryExhausted({
      code: DAILY_CONTENTS_RATE_LIMITED_CODE,
      autoRetries: max,
    }),
    true,
    "episodio agotado",
  );

  assert.equal(
    isDailyContentsRecoveryExhausted({
      code: DAILY_CONTENTS_RATE_LIMITED_CODE,
      autoRetries: max + 1,
    }),
    true,
    "por encima del tope sigue agotado",
  );

  assert.equal(
    isDailyContentsRecoveryExhausted({
      code: DAILY_CONTENTS_RATE_LIMITED_CODE,
    }),
    false,
    "sin contador = episodio nuevo (autoRetries ausente)",
  );

  assert.equal(
    isDailyContentsRecoveryExhausted({
      code: "http",
      autoRetries: max,
    }),
    false,
    "otros errores no usan el contador",
  );

  assert.equal(isDailyContentsRecoveryExhausted(null), false);
});

test("429 agotado: la carga automatica queda bloqueada aunque el retryAt vencio", () => {
  const errorScope = {
    day: DAY,
    code: DAILY_CONTENTS_RATE_LIMITED_CODE,
    retryAt: NOW - 1,
    autoRetries: DAILY_CONTENTS_RATE_LIMIT_MAX_AUTO_RECOVERIES,
  };

  assert.equal(
    isDailyContentRetryAtBlocking({ errorScope, localDay: DAY, now: NOW }),
    true,
    "sin reintento automatico por render ni cambio de dependencias",
  );

  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope,
      localDay: DAY,
      now: NOW + 10 * 60 * 60 * 1000,
    }),
    true,
    "el estado es MANUAL: no depende del tiempo (sin bloqueo de 1 h)",
  );
});

test("429 agotado: el reintento manual bypasea el episodio", () => {
  assert.equal(
    isDailyContentRetryAtBlocking({
      errorScope: {
        day: DAY,
        code: DAILY_CONTENTS_RATE_LIMITED_CODE,
        retryAt: NOW - 1,
        autoRetries: DAILY_CONTENTS_RATE_LIMIT_MAX_AUTO_RECOVERIES,
      },
      localDay: DAY,
      now: NOW,
      manualRetry: true,
    }),
    false,
    "el usuario puede reintentar sin esperar",
  );
});

/* =========================================================
   PLAN Y TIMER DE RECUPERACION (solo 429, tope incluido)
   ========================================================= */

test("resolveDailyContentsRecoveryPlan: plan unico para 429 vigente del dia", () => {
  assert.deepEqual(
    resolveDailyContentsRecoveryPlan({
      errorScope: {
        day: DAY,
        code: DAILY_CONTENTS_RATE_LIMITED_CODE,
        retryAt: NOW + 60_000,
        autoRetries: 0,
      },
      localDay: DAY,
      now: NOW,
    }),
    { delayMs: 60_000 },
  );

  assert.equal(
    resolveDailyContentsRecoveryPlan({
      errorScope: {
        day: DAY,
        code: "http",
        retryAt: NOW + 60 * 60 * 1000,
      },
      localDay: DAY,
      now: NOW,
    }),
    null,
    "H2: otros errores NO tienen recuperacion automatica",
  );

  assert.equal(
    resolveDailyContentsRecoveryPlan({
      errorScope: {
        day: DAY,
        code: DAILY_CONTENTS_RATE_LIMITED_CODE,
        retryAt: NOW + 60_000,
        autoRetries: DAILY_CONTENTS_RATE_LIMIT_MAX_AUTO_RECOVERIES,
      },
      localDay: DAY,
      now: NOW,
    }),
    null,
    "episodio agotado: sin timer",
  );

  assert.equal(
    resolveDailyContentsRecoveryPlan({
      errorScope: {
        day: DAY,
        code: DAILY_CONTENTS_RATE_LIMITED_CODE,
        retryAt: NOW + 60_000,
      },
      localDay: "2026-11-10",
      now: NOW,
    }),
    null,
    "cambio de dia",
  );

  assert.equal(
    resolveDailyContentsRecoveryPlan({
      errorScope: {
        day: DAY,
        code: DAILY_CONTENTS_RATE_LIMITED_CODE,
        retryAt: NOW - 1,
      },
      localDay: DAY,
      now: NOW,
    }),
    null,
    "vencido: la carga la decide el efecto de carga, no el timer",
  );

  assert.equal(
    resolveDailyContentsRecoveryPlan({ errorScope: null, localDay: DAY, now: NOW }),
    null,
    "exito: errorScope limpiado",
  );
});

test("scheduleDailyContentsRecovery: programa delay + margen y la limpieza cancela", () => {
  const scheduled = [];
  const cleared = [];
  let fired = 0;

  const cancel = scheduleDailyContentsRecovery({
    errorScope: {
      day: DAY,
      code: DAILY_CONTENTS_RATE_LIMITED_CODE,
      retryAt: NOW + 60_000,
      autoRetries: 0,
    },
    localDay: DAY,
    now: NOW,
    onFire: () => {
      fired += 1;
    },
    setTimeoutImpl: (fn, ms) => {
      scheduled.push({ ms, fn });

      return 1234;
    },
    clearTimeoutImpl: (id) => {
      cleared.push(id);
    },
  });

  assert.deepEqual(
    scheduled.map((entry) => entry.ms),
    [60_000 + 250],
    "timer = restante + margen de 250 ms",
  );

  assert.equal(typeof cancel, "function", "devuelve la funcion de limpieza");

  /* El callback invocado por el timer ejecuta onFire. */
  scheduled[0].fn();
  assert.equal(fired, 1);

  /* Limpieza (desmontaje, cambio de scope/dia/error). */
  cancel();
  assert.deepEqual(cleared, [1234], "clearTimeout con el id del timer");
});

test("scheduleDailyContentsRecovery: sin plan no programa nada (devuelve null)", () => {
  const scheduled = [];
  const setTimeoutImpl = (fn, ms) => {
    scheduled.push(ms);

    return 1;
  };
  const clearTimeoutImpl = () => {};

  const cancel = scheduleDailyContentsRecovery({
    errorScope: {
      day: DAY,
      code: DAILY_CONTENTS_RATE_LIMITED_CODE,
      retryAt: NOW + 60_000,
      autoRetries: DAILY_CONTENTS_RATE_LIMIT_MAX_AUTO_RECOVERIES,
    },
    localDay: DAY,
    now: NOW,
    onFire: () => {},
    setTimeoutImpl,
    clearTimeoutImpl,
  });

  assert.equal(cancel, null, "episodio agotado: nada que programar");
  assert.deepEqual(scheduled, [], "cero timers");

  const cancelOtherError = scheduleDailyContentsRecovery({
    errorScope: { day: DAY, code: "http", retryAt: NOW + 60 * 60 * 1000 },
    localDay: DAY,
    now: NOW,
    onFire: () => {},
    setTimeoutImpl,
    clearTimeoutImpl,
  });

  assert.equal(cancelOtherError, null, "H2: sin timer para no-429");
  assert.deepEqual(scheduled, []);
});
