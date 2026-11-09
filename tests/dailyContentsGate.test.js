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
  isDailyContentRetryAtBlocking,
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
