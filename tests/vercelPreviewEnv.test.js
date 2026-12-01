/**
 * C2D: validacion de entorno para el build de Vercel
 * Preview. Pura (sin process.env real, sin Next, sin red):
 * el build de un preview debe fallar si falta una variable
 * publica de workers o si alguna apunta a produccion; local
 * y produccion no se validan.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  assertVercelPreviewEnv,
  buildVercelPreviewEnvError,
  validateVercelPreviewEnv,
} from "@/lib/vercelPreviewEnv";

const PREVIEW_OK = {
  vercelEnv: "preview",
  playerSearchUrl:
    "https://player-search-worker-test.lucadev-arg.workers.dev/api/search",
  datasetUrl: "https://dataset-cache-worker-test.lucadev-arg.workers.dev",
  contentUrl: "https://content-cache-worker-test.lucadev-arg.workers.dev",
  contentBatchProxyUrl: "/api/content/batch",
};

/* =========================================================
   1. PREVIEW CORRECTAMENTE CONFIGURADO
   ========================================================= */

test("preview con las 4 variables correctas: ok y sin problemas", () => {
  const result = validateVercelPreviewEnv(PREVIEW_OK);

  assert.equal(result.ok, true);
  assert.deepEqual(result.problems, []);
});

test("assert en preview correcto: no lanza y devuelve el resultado", () => {
  const result = assertVercelPreviewEnv(PREVIEW_OK);

  assert.equal(result.ok, true);
});

test("preview acepta espacios alrededor de los valores (trim)", () => {
  const result = validateVercelPreviewEnv({
    ...PREVIEW_OK,
    datasetUrl: "  https://dataset-cache-worker-test.lucadev-arg.workers.dev  ",
    contentBatchProxyUrl: " /api/content/batch ",
  });

  assert.equal(result.ok, true);
});

/* =========================================================
   2. PREVIEW SIN VARIABLES
   ========================================================= */

test("preview sin ninguna variable: 4 problemas con nombre exacto", () => {
  const result = validateVercelPreviewEnv({ vercelEnv: "preview" });

  assert.equal(result.ok, false);
  assert.deepEqual(
    result.problems.map((p) => p.name),
    [
      "NEXT_PUBLIC_PLAYER_SEARCH_WORKER_URL",
      "NEXT_PUBLIC_DATASET_WORKER_URL",
      "NEXT_PUBLIC_CONTENT_WORKER_URL",
      "NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL",
    ],
  );
  assert.deepEqual(
    result.problems.map((p) => p.reason),
    ["falta", "falta", "falta", "falta"],
  );
});

test("preview con una sola variable ausente: solo esa falla", () => {
  for (const missing of [
    "playerSearchUrl",
    "datasetUrl",
    "contentUrl",
    "contentBatchProxyUrl",
  ]) {
    const env = { ...PREVIEW_OK };
    delete env[missing];

    const result = validateVercelPreviewEnv(env);

    assert.equal(result.ok, false, missing);
    assert.equal(result.problems.length, 1, missing);
    assert.equal(result.problems[0].reason, "falta", missing);
  }
});

test("preview con valores vacios o solo espacios: falta", () => {
  for (const value of [undefined, "", "   "]) {
    const result = validateVercelPreviewEnv({
      ...PREVIEW_OK,
      contentUrl: value,
    });

    assert.equal(result.ok, false);
    assert.equal(result.problems[0].name, "NEXT_PUBLIC_CONTENT_WORKER_URL");
    assert.equal(result.problems[0].reason, "falta");
  }
});

/* =========================================================
   3. PREVIEW CON URLS DE PRODUCCION
   ========================================================= */

test("preview con cada URL de produccion: falla con razon produccion", () => {
  const productionCases = {
    playerSearchUrl: [
      "https://player-search-worker.lucadev-arg.workers.dev/api/search",
      "https://player-search-worker.lucadev-arg.workers.dev/otra/ruta",
    ],
    datasetUrl: [
      "https://dataset-cache-worker.lucadev-arg.workers.dev",
      "https://dataset-cache-worker.lucadev-arg.workers.dev/api/x",
    ],
    contentUrl: [
      "https://content-cache-worker.lucadev-arg.workers.dev",
      "https://content-cache-worker.lucadev-arg.workers.dev/api/game-contents/batch",
    ],
  };

  for (const [key, urls] of Object.entries(productionCases)) {
    for (const url of urls) {
      const result = validateVercelPreviewEnv({ ...PREVIEW_OK, [key]: url });

      assert.equal(result.ok, false, `${key} ${url}`);
      assert.equal(result.problems.length, 1);
      assert.equal(result.problems[0].reason, "produccion", `${key} ${url}`);
    }
  }
});

test("el host -test no dispara la deteccion de produccion", () => {
  /* player-search-worker-TEST nunca contiene el host de
     produccion como subcadena. */
  const result = validateVercelPreviewEnv(PREVIEW_OK);

  assert.equal(result.ok, true);
});

/* =========================================================
   4. PREVIEW CON VALORES INESPERADOS (ni test ni prod)
   ========================================================= */

test("preview con valores arbitrarios distintos del requerido: falla", () => {
  const result = validateVercelPreviewEnv({
    ...PREVIEW_OK,
    datasetUrl: "https://dataset-worker-de-otro-entorno.example",
    contentBatchProxyUrl: "/api/otra-ruta",
  });

  assert.equal(result.ok, false);
  assert.deepEqual(
    result.problems.map((p) => [p.name, p.reason]),
    [
      ["NEXT_PUBLIC_DATASET_WORKER_URL", "valor-inesperado"],
      ["NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL", "valor-inesperado"],
    ],
  );
});

test("acumulacion: faltante + produccion + inesperado juntos", () => {
  const result = validateVercelPreviewEnv({
    vercelEnv: "preview",
    playerSearchUrl: undefined,
    datasetUrl: "https://dataset-cache-worker.lucadev-arg.workers.dev",
    contentUrl: "https://random.example",
    contentBatchProxyUrl: "/api/content/batch",
  });

  assert.equal(result.ok, false);
  assert.deepEqual(
    result.problems.map((p) => [p.name, p.reason]),
    [
      ["NEXT_PUBLIC_PLAYER_SEARCH_WORKER_URL", "falta"],
      ["NEXT_PUBLIC_DATASET_WORKER_URL", "produccion"],
      ["NEXT_PUBLIC_CONTENT_WORKER_URL", "valor-inesperado"],
    ],
  );
});

/* =========================================================
   5. LOCAL Y PRODUCCION: SIN VALIDACION (comportamiento C1+)
   ========================================================= */

test("local (sin VERCEL_ENV) sin variables: ok, no valida nada", () => {
  assert.deepEqual(
    validateVercelPreviewEnv({
      vercelEnv: undefined,
      playerSearchUrl: undefined,
      datasetUrl: undefined,
      contentUrl: undefined,
      contentBatchProxyUrl: undefined,
    }),
    { ok: true, problems: [] },
  );
});

test("desarrollo y produccion sin variables ni con urls de prod: ok", () => {
  for (const vercelEnv of ["development", "production", "otro"]) {
    const result = validateVercelPreviewEnv({
      vercelEnv,
      playerSearchUrl: undefined,
      datasetUrl:
        "https://dataset-cache-worker.lucadev-arg.workers.dev",
      contentUrl: undefined,
      contentBatchProxyUrl: undefined,
    });

    assert.equal(result.ok, true, vercelEnv);
  }
});

test("solo VERCEL_ENV=preview exacto activa la validacion", () => {
  for (const vercelEnv of ["Preview", "PREVIEW", "preview ", "previews"]) {
    const result = validateVercelPreviewEnv({
      vercelEnv,
      playerSearchUrl: undefined,
      datasetUrl: undefined,
      contentUrl: undefined,
      contentBatchProxyUrl: undefined,
    });

    assert.equal(result.ok, true, JSON.stringify(vercelEnv));
  }
});

/* =========================================================
   6. MENSAJES DE ERROR: CLAROS, NOMBRAN LA VARIABLE,
      SIN SECRETOS
   ========================================================= */

test("el mensaje de error nombra cada variable problematica", () => {
  const message = buildVercelPreviewEnvError([
    { name: "NEXT_PUBLIC_DATASET_WORKER_URL", reason: "falta" },
    { name: "NEXT_PUBLIC_CONTENT_WORKER_URL", reason: "produccion" },
  ]);

  assert.match(message, /\[vercelPreviewEnv\]/);
  assert.match(message, /NEXT_PUBLIC_DATASET_WORKER_URL/);
  assert.match(message, /NEXT_PUBLIC_CONTENT_WORKER_URL/);
  assert.match(message, /dataset-cache-worker-test\.lucadev-arg\.workers\.dev/);
  assert.match(message, /content-cache-worker-test\.lucadev-arg\.workers\.dev/);
  assert.doesNotMatch(message, /CF_ACCESS|SECRET|TOKEN/i);
});

test("assert lanza Error con las variables faltantes en el mensaje", () => {
  assert.throws(
    () =>
      assertVercelPreviewEnv({
        vercelEnv: "preview",
        playerSearchUrl: "https://player-search-worker.lucadev-arg.workers.dev/api/search",
        datasetUrl: undefined,
        contentUrl: undefined,
        contentBatchProxyUrl: undefined,
      }),
    (err) => {
      assert.equal(err.name, "Error");
      assert.match(err.message, /NEXT_PUBLIC_PLAYER_SEARCH_WORKER_URL/);
      assert.match(err.message, /produccion/i);
      assert.match(err.message, /NEXT_PUBLIC_DATASET_WORKER_URL/);
      return true;
    },
  );
});

/* =========================================================
   7. CABLEADO EN next.config.mjs (pin de fuente)
   ========================================================= */

test("next.config.mjs valida en el proceso del build, no en el browser", () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), "next.config.mjs"),
    "utf8",
  );

  assert.match(source, /import \{ assertVercelPreviewEnv \}/);
  assert.match(source, /assertVercelPreviewEnv\(\{/);
  assert.match(
    source,
    /process\.env\.VERCEL_ENV \?\? process\.env\.NEXT_PUBLIC_VERCEL_ENV/,
  );
  /* Las 4 variables deben leerse en el config (build-time). */
  for (const name of [
    "NEXT_PUBLIC_PLAYER_SEARCH_WORKER_URL",
    "NEXT_PUBLIC_DATASET_WORKER_URL",
    "NEXT_PUBLIC_CONTENT_WORKER_URL",
    "NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL",
  ]) {
    assert.match(source, new RegExp(`process\.env\.${name}`));
  }
});

test("el helper no lee process.env ni importa Next (pureza)", () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), "lib/vercelPreviewEnv.mjs"),
    "utf8",
  );

  assert.doesNotMatch(source, /process\.env/);
  assert.doesNotMatch(source, /require\(|from "next|import .*next/);
  assert.doesNotMatch(source, /CF_ACCESS|SECRET|TOKEN/i);
});

test("los valores exigidos coinciden con los workers -test", () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), "lib/vercelPreviewEnv.mjs"),
    "utf8",
  );

  assert.match(source, /player-search-worker-test\.lucadev-arg\.workers\.dev\/api\/search/);
  assert.match(source, /dataset-cache-worker-test\.lucadev-arg\.workers\.dev/);
  assert.match(source, /content-cache-worker-test\.lucadev-arg\.workers\.dev/);
  assert.match(source, /\/api\/content\/batch/);
});
