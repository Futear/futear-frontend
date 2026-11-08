/**
 * Contrato del helper de reintentos de datasets:
 *   - exito (datos o []) -> no reintento
 *   - null (error real)  -> maximo 1 reintento automatico
 *   - cancelacion        -> corta la espera sin fetch extra
 * y la deduplicacion de solicitudes simultaneas.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DATASET_MAX_AUTO_RETRIES,
  DATASET_RETRY_DELAY_MS,
  fetchDatasetWithRetry,
} from "@/lib/datasets/fetchDatasetRetry";

import { fetchDatasetShared } from "@/hooks/useGameDatasets";

/* =========================================================
   1-2. EXITO (con datos y [] legitimo)
   ========================================================= */

test("exito con datos: resultado directo, sin reintentos", async () => {
  let calls = 0;

  const result = await fetchDatasetWithRetry({
    params: { dataset: "clubs", context: "global" },
    fetchDatasetFn: () => {
      calls += 1;
      return Promise.resolve([{ id: "x" }]);
    },
    sleep: async () => {
      throw new Error("NO debe esperar ante exito");
    },
  });

  assert.equal(calls, 1);
  assert.deepEqual(result, [{ id: "x" }]);
});

test("exito con [] legitimo: sin reintento", async () => {
  let calls = 0;

  const result = await fetchDatasetWithRetry({
    params: { dataset: "players", context: "club", entityId: "1" },
    fetchDatasetFn: () => {
      calls += 1;
      return Promise.resolve([]);
    },
    sleep: async () => {
      throw new Error("[] es exito, no error");
    },
  });

  assert.equal(calls, 1);
  assert.deepEqual(result, []);
});

/* =========================================================
   7-8. ERROR -> REINTENTO / ERROR PERSISTENTE
   ========================================================= */

test("error inicial + reintento exitoso", async () => {
  const sleeps = [];
  let calls = 0;

  const result = await fetchDatasetWithRetry({
    params: { dataset: "clubs", context: "global" },
    fetchDatasetFn: () => {
      calls += 1;
      /* intento 1: fallo (timeout/HTTP). intento 2: exito. */
      return calls === 1 ? Promise.resolve(null) : Promise.resolve(["ok"]);
    },
    sleep: async (ms) => sleeps.push(ms),
  });

  assert.equal(calls, 2);
  assert.deepEqual(sleeps, [DATASET_RETRY_DELAY_MS]);
  assert.deepEqual(result, ["ok"]);
});

test("error persistente: devuelve null tras el maximo de intentos", async () => {
  let calls = 0;

  const result = await fetchDatasetWithRetry({
    params: { dataset: "clubs", context: "global" },
    fetchDatasetFn: () => {
      calls += 1;
      return Promise.resolve(null);
    },
    sleep: async () => {},
  });

  assert.equal(calls, 1 + DATASET_MAX_AUTO_RETRIES);
  assert.equal(result, null);
});

test("null es la senal de error, nunca []", async () => {
  const result = await fetchDatasetWithRetry({
    params: { dataset: "competitions", context: "global" },
    fetchDatasetFn: () => Promise.resolve(null),
    sleep: async () => {},
    retries: 0,
  });

  assert.equal(result, null);
});

/* =========================================================
   10. CANCELACION
   ========================================================= */

test("cancelado durante la espera: no reintenta ni fetch extra", async () => {
  let calls = 0;

  const result = await fetchDatasetWithRetry({
    params: { dataset: "players", context: "club", entityId: "2" },
    fetchDatasetFn: () => {
      calls += 1;
      return Promise.resolve(null);
    },
    sleep: async () => {},
    shouldContinue: () => false,
  });

  assert.equal(calls, 1);
  assert.equal(result, null);
});

test("cancelado antes de la segunda espera: corta sin segunda llamada", async () => {
  let calls = 0;
  let continueFlag = true;

  const result = await fetchDatasetWithRetry({
    params: { dataset: "coaches", context: "club", entityId: "3" },
    fetchDatasetFn: () => {
      calls += 1;
      return Promise.resolve(null);
    },
    sleep: async () => {
      continueFlag = false;
    },
    shouldContinue: () => continueFlag,
  });

  assert.equal(calls, 1);
  assert.equal(result, null);
});

/* =========================================================
   6/12 (store): sin exito falso tras error se verifica a
   nivel hook (React) — ver guia de validacion manual.
   ========================================================= */

/* =========================================================
   DUPLICADOS: fetchDatasetShared
   ========================================================= */

test("fetches concurrentes de la misma clave comparten promesa", async () => {
  let calls = 0;

  const slowFetch = () =>
    new Promise((resolve) => {
      calls += 1;
      setTimeout(() => resolve(["c1"]), 10);
    });

  const p1 = fetchDatasetShared(
    { dataset: "players", context: "club", entityId: "9" },
    slowFetch,
  );
  const p2 = fetchDatasetShared(
    { dataset: "players", context: "club", entityId: "9" },
    slowFetch,
  );
  const p3 = fetchDatasetShared(
    { dataset: "players", context: "club", entityId: "9" },
    slowFetch,
  );

  const [r1, r2, r3] = await Promise.all([p1, p2, p3]);

  assert.equal(calls, 1);
  assert.deepEqual(r1, ["c1"]);
  assert.deepEqual(r2, ["c1"]);
  assert.deepEqual(r3, ["c1"]);
});

test("claves distintas NO comparten promesa", async () => {
  let calls = 0;

  const fetchFn = () => {
    calls += 1;
    return Promise.resolve([]);
  };

  await Promise.all([
    fetchDatasetShared({ dataset: "players", context: "club", entityId: "a" }, fetchFn),
    fetchDatasetShared({ dataset: "coaches", context: "club", entityId: "a" }, fetchFn),
    fetchDatasetShared({ dataset: "players", context: "competition", entityId: "a" }, fetchFn),
  ]);

  assert.equal(calls, 3);
});

test("tras finalizar la promesa viva, una nueva llamada refetch", async () => {
  let calls = 0;

  const fetchFn = () => {
    calls += 1;
    return Promise.resolve(["settle"]);
  };

  await fetchDatasetShared({ dataset: "clubs", context: "global" }, fetchFn);
  await fetchDatasetShared({ dataset: "clubs", context: "global" }, fetchFn);

  assert.equal(calls, 2);
});
