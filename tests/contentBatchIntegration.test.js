/**
 * Integracion C2C: seleccion de ruta del batch de contenido
 * (directo vs proxy same-origin), timeout, preservacion de
 * parametros, proteccion de Preview y aislamiento de
 * credenciales. Sin red, sin Cloudflare, sin Render.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  resolveContentBatchUrlPrefix,
  CONTENT_BATCH_PROXY_TIMEOUT_MS,
} from "@/lib/workerUrls";
import {
  DAILY_CONTENTS_TIMEOUT_MS,
  fetchDailyContents,
} from "@/lib/game-content/fetchDailyContents";
import { runDailyContentsLoad } from "@/lib/game-content/dailyContentsLoadCycle";
import { createDailyContentsRequestGate } from "@/lib/game-content/dailyContentsGate";

const PROD_PREFIX =
  "https://content-cache-worker.lucadev-arg.workers.dev/api/game-contents/batch";

const DAY = "2026-11-09";

/* =========================================================
   1. SIN NUEVA VARIABLE: URL ORIGINAL IDENTICA
   ========================================================= */

test("resolucion del prefijo: sin proxy -> worker publicado + path", () => {
  assert.equal(
    resolveContentBatchUrlPrefix({}),
    PROD_PREFIX,
  );
});

test("la resolucion no muta las 3 URLs centralizadas de C1", async () => {
  /* Sin variables de entorno del proxy en este proceso. */
  delete process.env.NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL;
  delete process.env.NEXT_PUBLIC_VERCEL_ENV;
  delete process.env.VERCEL_ENV;

  const workerUrls = await import("@/lib/workerUrls");

  assert.equal(workerUrls.PLAYER_SEARCH_WORKER_URL,
    "https://player-search-worker.lucadev-arg.workers.dev/api/search");
  assert.equal(workerUrls.DATASET_WORKER_URL,
    "https://dataset-cache-worker.lucadev-arg.workers.dev");
  assert.equal(workerUrls.CONTENT_WORKER_URL,
    "https://content-cache-worker.lucadev-arg.workers.dev");

  assert.equal(
    workerUrls.CONTENT_BATCH_URL_PREFIX,
    PROD_PREFIX,
    "sin variables: prefijo de produccion (comportamiento C1+)",
  );
  assert.equal(workerUrls.CONTENT_BATCH_VIA_PROXY, false);
});

/* =========================================================
   2. CON RUTA DEL PROXY: SAME-ORIGIN
   ========================================================= */

test("resolucion del prefijo: con proxy -> ruta same-origin", () => {
  assert.equal(
    resolveContentBatchUrlPrefix({ proxyUrl: "/api/content/batch" }),
    "/api/content/batch",
  );

  /* Trim defensivo del valor configurado. */
  assert.equal(
    resolveContentBatchUrlPrefix({ proxyUrl: " /api/content/batch " }),
    "/api/content/batch",
  );

  /* Gana la var aunque haya entorno preview o produccion. */
  assert.equal(
    resolveContentBatchUrlPrefix({
      proxyUrl: "/api/content/batch",
      vercelEnv: "preview",
    }),
    "/api/content/batch",
  );
});

/* =========================================================
   3. PROTECCION DE PREVIEW (no mezcla silenciosa)
   ========================================================= */

test("preview de Vercel SIN proxy configurado: ERROR explicito", () => {
  assert.throws(
    () => resolveContentBatchUrlPrefix({ vercelEnv: "preview" }),
    /NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL/,
  );

  assert.throws(
    () => resolveContentBatchUrlPrefix({
      proxyUrl: "",
      vercelEnv: "preview",
      contentWorkerUrl: "https://custom.example/api/game-contents/batch",
    }),
    /NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL/,
  );
});

test("local (sin VERCEL_ENV) y produccion NO se rompen sin proxy", () => {
  assert.equal(
    resolveContentBatchUrlPrefix({ vercelEnv: undefined }),
    PROD_PREFIX,
  );
  assert.equal(
    resolveContentBatchUrlPrefix({ vercelEnv: "development" }),
    PROD_PREFIX,
  );
  assert.equal(
    resolveContentBatchUrlPrefix({ vercelEnv: "production" }),
    PROD_PREFIX,
  );
});

test("el contentWorkerUrl de la resolucion es configurable (tests)", () => {
  assert.equal(
    resolveContentBatchUrlPrefix({
      vercelEnv: "production",
      contentWorkerUrl: "https://content-test.example",
    }),
    "https://content-test.example/api/game-contents/batch",
  );
});

/* =========================================================
   4. TIMEOUT: DIRECTO 10s / PROXY ~35s
   ========================================================= */

test("timeout directo se conserva: DAILY_CONTENTS_TIMEOUT_MS = 10s", () => {
  assert.equal(DAILY_CONTENTS_TIMEOUT_MS, 10000);
});

test("timeout proxy declarado: 35s", () => {
  assert.equal(CONTENT_BATCH_PROXY_TIMEOUT_MS, 35000);
});

test("runDailyContentsLoad reenvia timeoutMs al fetch ( Abort real )", async () => {
  const gate = createDailyContentsRequestGate();
  let sawAbort = false;

  const fetchImpl = (url, opts = {}) =>
    new Promise((resolve, reject) => {
      opts.signal?.addEventListener?.("abort", () => {
        sawAbort = true;
        const err = new Error("The operation was aborted");
        err.name = "AbortError";
        reject(err);
      });

      /* Fallback SIN unref: mantiene el event loop vivo hasta
         que el signal (unrefd) aborte. */
      const fallback = setTimeout(() => {
        reject(new Error("sin abort"));
      }, 200);

      fallback.unref?.();
    });

  const errors = [];

  await runDailyContentsLoad({
    gate,
    loadingRef: { current: false },
    inFlightDayRef: { current: null },
    localDay: DAY,
    scopeKey: "scope-integration",
    url: "https://worker.example/api/game-contents/batch?day=x",
    requiredGeneratedGameTypes: ["bingo"],
    setLoadingScope: () => {},
    setScopeContents: () => {
      throw new Error("no debe haber exito");
    },
    clearErrorScope: () => {},
    setErrorScope: (key, payload) => errors.push(payload),
    isMounted: () => true,
    fetchImpl,
    retryDelaysMs: [0, 0],
    sleepImpl: async () => {},
    timeoutMs: 20,
  });

  assert.equal(sawAbort, true, "el fetch aborta con timeoutMs inyectado");
  assert.equal(errors.length, 1, "el ciclo termina en error con retryAt");
  assert.ok(typeof errors[0].retryAt === "number");
});

test("sin timeoutMs, el fetchDailyContents usa el default (10s)", () => {
  /* Pin del passthrough condicional del ciclo: sin prop, no
     se envia timeoutMs y el default de fetchDailyContents
     (10s) aplica. */
  const source = fs.readFileSync(
    path.join(process.cwd(), "lib/game-content/dailyContentsLoadCycle.js"),
    "utf8",
  );

  assert.match(
    source,
    /\.\.\.\(timeoutMs \? \{ timeoutMs \} : \{\}\)/,
    "el ciclo reenvia timeoutMs solo cuando viene definido",
  );
});

test("fetchDailyContents respeta el timeout inyectado (contrato)", async () => {
  let sawAbort = false;

  const fetchImpl = (url, opts = {}) =>
    new Promise((resolve, reject) => {
      opts.signal?.addEventListener?.("abort", () => {
        sawAbort = true;
        reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      });
      const fallback = setTimeout(() => reject(new Error("sin abort")), 200);
      fallback.unref?.();
    });

  let caught = null;

  try {
    await fetchDailyContents({
      url: "https://worker.example/api/game-contents/batch?day=x",
      day: DAY,
      requiredGeneratedGameTypes: ["bingo"],
      fetchImpl,
      timeoutMs: 15,
    });
  } catch (err) {
    caught = err;
  }

  assert.ok(caught, "timeout produce error");
  assert.equal(caught.code, "timeout");
  assert.equal(sawAbort, true);
});

test("contrato {version, data} intacto tras los cambios (exit normal)", async () => {
  const payload = await fetchDailyContents({
    url: "https://worker.example/api/game-contents/batch?day=x",
    day: DAY,
    requiredGeneratedGameTypes: ["bingo"],
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ version: DAY, data: { bingo: { seed: "s1" } } }),
    }),
  });

  assert.deepEqual(payload, { version: DAY, data: { bingo: { seed: "s1" } } });
});

/* =========================================================
   5. CONSUMIDORES: USAN EL PREFIJO Y CONSERVAN PARAMS
   ========================================================= */

const SOURCE_FILES = {
  useGameContents: "hooks/core/useGameContents.js",
  useEnsureLocalDayContent:
    "hooks/game-content/useEnsureLocalDayContent.js",
};

function readSource(rel) {
  return fs.readFileSync(path.join(process.cwd(), rel), "utf8");
}

test("ambos consumidores importan y usan CONTENT_BATCH_URL_PREFIX", () => {
  for (const [name, rel] of Object.entries(SOURCE_FILES)) {
    const source = readSource(rel);

    assert.match(
      source,
      /CONTENT_BATCH_URL_PREFIX/,
      `${name} debe usar el prefijo central`,
    );
    assert.doesNotMatch(
      source,
      /CONTENT_WORKER_URL/,
      `${name} ya no usa la URL del worker directamente`,
    );
    assert.doesNotMatch(
      source,
      /content-cache-worker\.lucadev-arg\.workers\.dev/,
      `${name} sin URL hardcodeada`,
    );
  }
});

test("useGameContents conserva los params context/day/games/scopeId/entityId", () => {
  const source = readSource(SOURCE_FILES.useGameContents);

  assert.match(source, /params = new URLSearchParams\(\{[\s\S]*?context,[\s\S]*?day: localDay,[\s\S]*?games: JSON\.stringify\(contentGames\)/);
  assert.match(source, /params\.append\("scopeId", String\(contentScopeId\)\)/);
  assert.match(source, /params\.append\("entityId", String\(entityId\)\)/);
  assert.match(source, /timeoutMs: CONTENT_BATCH_VIA_PROXY/);
});

test("useEnsureLocalDayContent conserva context/day/games/scopeId (sin entityId)", () => {
  const source = readSource(SOURCE_FILES.useEnsureLocalDayContent);

  assert.match(source, /new URLSearchParams\(\{[\s\S]*?context,[\s\S]*?day: localDay,[\s\S]*?games: JSON\.stringify\(contentGames\)/);
  assert.match(source, /params\.append\("scopeId", scopeId\)/);
  /* Pin del bug conocido (ver informe C2C): el flujo de
     recuperacion no envia entityId. Si se autoriza la
     correccion, actualizar este test para exigir
     params.append("entityId", ...). */
  assert.doesNotMatch(source, /params\.append\("entityId"/);
  assert.match(source, /CONTENT_BATCH_VIA_PROXY/);
  assert.match(source, /CONTENT_BATCH_PROXY_TIMEOUT_MS/);
});

/* =========================================================
   6. DATASET WORKER: CONFIG DE C1 INTACTA
   ========================================================= */

test("datasetWorker sigue usando DATASET_WORKER_URL de C1", () => {
  const source = readSource("lib/workers/datasetWorker.js");

  assert.match(source, /import \{ DATASET_WORKER_URL as API_URL \} from "\.\.\/workerUrls\.js"/);
  assert.doesNotMatch(source, /lucadev-arg/);
  assert.doesNotMatch(source, /CONTENT_BATCH|CF_ACCESS/);
});

/* =========================================================
   7. NINGUN SERVICE TOKEN EN MODULOS CLIENTE
   ========================================================= */

test("sin credenciales ni envs server-only en modulos cliente", () => {
  const clientModules = [
    "lib/workerUrls.js",
    "hooks/core/useGameContents.js",
    "hooks/game-content/useEnsureLocalDayContent.js",
    "lib/game-content/fetchDailyContents.js",
    "lib/game-content/dailyContentsLoadCycle.js",
    "lib/workers/datasetWorker.js",
  ];

  const FORBIDDEN = /CF_ACCESS|CF-Access|CONTENT_PROXY_ENABLED|CONTENT_PROXY_TARGET/;

  for (const rel of clientModules) {
    const source = readSource(rel);
    assert.doesNotMatch(source, FORBIDDEN, `${rel} sin tokens ni envs del proxy`);
  }
});

/* =========================================================
   8. PREVIEW NO MEZCLA CON PRODUCCION (esquema completo)
   ========================================================= */

test("matriz de resolucion: preview exige proxy, resto default", () => {
  const cases = [
    { input: { proxyUrl: "/api/content/batch", vercelEnv: "preview" }, expected: "/api/content/batch" },
    { input: { proxyUrl: undefined, vercelEnv: "preview" }, throws: true },
    { input: { proxyUrl: undefined, vercelEnv: "production" }, expected: PROD_PREFIX },
    { input: { proxyUrl: undefined, vercelEnv: undefined }, expected: PROD_PREFIX },
    { input: { proxyUrl: "/api/content/batch", vercelEnv: "production" }, expected: "/api/content/batch" },
  ];

  for (const testCase of cases) {
    if (testCase.throws) {
      assert.throws(
        () => resolveContentBatchUrlPrefix(testCase.input),
        /NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL/,
        JSON.stringify(testCase.input),
      );
      continue;
    }

    assert.equal(
      resolveContentBatchUrlPrefix(testCase.input),
      testCase.expected,
      JSON.stringify(testCase.input),
    );
  }
});
