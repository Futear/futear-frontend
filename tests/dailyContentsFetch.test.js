/**
 * Contrato de fetchDailyContents (batch de contenidos diarios):
 *   - exito SOLO con { version: day, data } del dia pedido
 *   - HTTP 503 / 500 -> DailyContentsFetchError code "http"
 *   - fallo de red   -> code "network"
 *   - timeout        -> code "timeout"
 *   - respuesta invalida -> code "invalid"
 *
 * La recuperacion real (boton Reintentar + estados visuales)
 * vive en el hook/contenedor y se valida manualmente; aqui se
 * prueba la unidad testable, igual que en datasetRetry.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DailyContentsFetchError,
  DAILY_CONTENTS_RATE_LIMIT_DEFAULT_MS,
  DAILY_CONTENTS_RATE_LIMIT_MAX_MS,
  DAILY_CONTENTS_RATE_LIMIT_MIN_MS,
  DAILY_CONTENTS_TIMEOUT_MS,
  fetchDailyContents,
  parseRetryAfterMs,
  validateDailyContentsResponse,
} from "@/lib/game-content/fetchDailyContents";

const DAY = "2026-11-09";
const URL_OK =
  "https://content-cache-worker.example/api/game-contents/batch?day=2026-11-09";

function okResponse(body) {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  };
}

function httpError(status) {
  return {
    ok: false,
    status,
    json: async () => ({ error: "boom" }),
  };
}

/* =========================================================
   1. EXITO: batch completo del dia
   ========================================================= */

test("exito: devuelve { version, data } del dia pedido", async () => {
  const data = { bingo: { payload: "x" } };

  const result = await fetchDailyContents({
    url: URL_OK,
    day: DAY,
    fetchImpl: async () => okResponse({ version: DAY, data }),
  });

  assert.deepEqual(result, { version: DAY, data });
});

test("exito: version multilinea se recorta a dayKey civil", async () => {
  const body = { version: "2026-11-09T12:00:00Z", data: {} };

  const result = await fetchDailyContents({
    url: URL_OK,
    day: DAY,
    fetchImpl: async () => okResponse(body),
  });

  assert.equal(result.version, DAY);
});

/* =========================================================
   2. HTTP 503 seguido de reintento exitoso
   ========================================================= */

test("HTTP 503: error code http con status 503; el reintento manual exitoso recupera", async () => {
  let calls = 0;

  const fetchImpl = async () => {
    calls += 1;

    return calls === 1
      ? httpError(503)
      : okResponse({ version: DAY, data: { bingo: { seed: "recovery" } } });
  };

  /* Intento 1 (automatico): 503 no cacheable. */
  await assert.rejects(
    fetchDailyContents({ url: URL_OK, day: DAY, fetchImpl }),
    (err) =>
      err instanceof DailyContentsFetchError &&
      err.code === "http" &&
      err.status === 503,
  );

  /* Intento 2 (reintento manual del usuario): batch completo. */
  const recovered = await fetchDailyContents({
    url: URL_OK,
    day: DAY,
    fetchImpl,
  });

  assert.equal(calls, 2);
  assert.equal(recovered.data.bingo.seed, "recovery");
});

/* =========================================================
   3. HTTP 500: error, nuevo error y posterior recuperacion
   ========================================================= */

test("HTTP 500: dos intentos fallidos dejan de fallar recien cuando el backend recupera", async () => {
  let calls = 0;

  const fetchImpl = async () => {
    calls += 1;

    if (calls <= 2) {
      return httpError(500);
    }

    return okResponse({ version: DAY, data: {} });
  };

  await assert.rejects(
    fetchDailyContents({ url: URL_OK, day: DAY, fetchImpl }),
    (err) => err.code === "http" && err.status === 500,
  );

  await assert.rejects(
    fetchDailyContents({ url: URL_OK, day: DAY, fetchImpl }),
    (err) => err.code === "http" && err.status === 500,
  );

  const recovered = await fetchDailyContents({
    url: URL_OK,
    day: DAY,
    fetchImpl,
  });

  assert.equal(calls, 3);
  assert.deepEqual(recovered, { version: DAY, data: {} });
});

/* =========================================================
   4. ERROR DE RED
   ========================================================= */

test("fallo de red: code network, sin status", async () => {
  await assert.rejects(
    fetchDailyContents({
      url: URL_OK,
      day: DAY,
      fetchImpl: async () => {
        throw new TypeError("fetch failed");
      },
    }),
    (err) => err instanceof DailyContentsFetchError && err.code === "network",
  );
});

/* =========================================================
   5. TIMEOUT DEL CLIENTE
   ========================================================= */

test("timeout: fetch colgado -> abort y code timeout (sin esperar el timeout default)", async () => {
  assert.ok(DAILY_CONTENTS_TIMEOUT_MS >= 10_000);

  let aborted = false;

  const hangingFetch = (url, init) =>
    new Promise((resolve, reject) => {
      init.signal.addEventListener("abort", () => {
        aborted = true;
        reject(new DOMException("Aborted", "AbortError"));
      });

      if (init.signal.aborted) {
        aborted = true;
        reject(new DOMException("Aborted", "AbortError"));
      }
    });

  await assert.rejects(
    fetchDailyContents({
      url: URL_OK,
      day: DAY,
      fetchImpl: hangingFetch,
      timeoutMs: 20,
    }),
    (err) => err instanceof DailyContentsFetchError && err.code === "timeout",
  );

  assert.equal(aborted, true, "el abort llego al fetchImpl");
});

/* =========================================================
   6. RESPUESTA INVALIDA (nunca exito falso)
   ========================================================= */

test("respuesta invalida: JSON roto, cuerpo no objeto, sin version, version de otro dia, data ausente", async () => {
  const brokenJson = {
    ok: true,
    status: 200,
    json: async () => {
      throw new SyntaxError("Unexpected token < in JSON");
    },
  };

  await assert.rejects(
    fetchDailyContents({ url: URL_OK, day: DAY, fetchImpl: async () => brokenJson }),
    (err) => err.code === "invalid",
  );

  const invalidBodies = [
    null,
    [1, 2, 3],
    "texto",
    { data: {} },
    { version: "2026-11-08", data: {} },
    { version: DAY },
  ];

  for (const body of invalidBodies) {
    await assert.rejects(
      fetchDailyContents({
        url: URL_OK,
        day: DAY,
        fetchImpl: async () => okResponse(body),
      }),
      (err) =>
        err instanceof DailyContentsFetchError &&
        err.code === "invalid",
    );
  }

  assert.deepEqual(validateDailyContentsResponse({ version: DAY, data: {} }, { day: DAY }), {
    version: DAY,
    data: {},
  });
});

/* =========================================================
   7. HTTP 429: Retry-After acotado y con default
   ========================================================= */

function errorResponse(status, headers = null) {
  return {
    ok: false,
    status,
    ...(headers
      ? {
          headers: {
            get: (name) => headers[name.toLowerCase()] ?? null,
          },
        }
      : {}),
    json: async () => ({ error: "rate limited" }),
  };
}

const fetchWith = (status, headers) => async () =>
  errorResponse(status, headers);

test("429 con Retry-After en segundos: error http 429 con retryAfterMs", async () => {
  await assert.rejects(
    fetchDailyContents({
      url: URL_OK,
      day: DAY,
      fetchImpl: fetchWith(429, { "retry-after": "45" }),
    }),
    (err) =>
      err instanceof DailyContentsFetchError &&
      err.code === "http" &&
      err.status === 429 &&
      err.retryAfterMs === 45_000,
  );
});

test("429 sin Retry-After o con valor invalido: sin retryAfterMs (default lo pone el ciclo)", async () => {
  for (const headers of [undefined, {}, { "retry-after": "no-es-numero" }, { "retry-after": "" }]) {
    await assert.rejects(
      fetchDailyContents({
        url: URL_OK,
        day: DAY,
        fetchImpl: fetchWith(429, headers),
      }),
      (err) =>
        err instanceof DailyContentsFetchError &&
        err.code === "http" &&
        err.status === 429 &&
        err.retryAfterMs === undefined,
    );
  }
});

test("429: Retry-After acotado a [1 s, 120 s] al leerlo", async () => {
  await assert.rejects(
    fetchDailyContents({
      url: URL_OK,
      day: DAY,
      fetchImpl: fetchWith(429, { "retry-after": "0" }),
    }),
    (err) => err.retryAfterMs === DAILY_CONTENTS_RATE_LIMIT_MIN_MS,
  );

  await assert.rejects(
    fetchDailyContents({
      url: URL_OK,
      day: DAY,
      fetchImpl: fetchWith(429, { "retry-after": "9999" }),
    }),
    (err) => err.retryAfterMs === DAILY_CONTENTS_RATE_LIMIT_MAX_MS,
  );
});

test("503 con Retry-After: el header NO se usa fuera de 429", async () => {
  await assert.rejects(
    fetchDailyContents({
      url: URL_OK,
      day: DAY,
      fetchImpl: fetchWith(503, { "retry-after": "30" }),
    }),
    (err) =>
      err instanceof DailyContentsFetchError &&
      err.code === "http" &&
      err.status === 503 &&
      err.retryAfterMs === undefined,
  );
});

test("parseRetryAfterMs: delta-seconds, fecha HTTP, vencida e invalidos", () => {
  const now = Date.UTC(2026, 10, 9, 12, 0, 0);

  assert.equal(parseRetryAfterMs("60"), 60_000);
  assert.equal(parseRetryAfterMs("0"), DAILY_CONTENTS_RATE_LIMIT_MIN_MS);
  assert.equal(parseRetryAfterMs("9999"), DAILY_CONTENTS_RATE_LIMIT_MAX_MS);
  assert.equal(
    parseRetryAfterMs(new Date(now + 30_000).toUTCString(), { now }),
    30_000,
  );
  assert.equal(
    parseRetryAfterMs(new Date(now - 5_000).toUTCString(), { now }),
    DAILY_CONTENTS_RATE_LIMIT_MIN_MS,
  );
  assert.equal(parseRetryAfterMs("no-es-fecha"), null);
  assert.equal(parseRetryAfterMs(""), null);
  assert.equal(parseRetryAfterMs(null), null);
  assert.equal(parseRetryAfterMs(60), null);
  assert.equal(DAILY_CONTENTS_RATE_LIMIT_DEFAULT_MS, 60_000);
});
