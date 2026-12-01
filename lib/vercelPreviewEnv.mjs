/*
 * Futear — Validación de entorno para el build de Vercel
 * Preview (C2D).
 *
 * Un preview NO debe usar (ni silenciosa ni accidentalmente)
 * los workers publicados de producción: antes de compilar,
 * next.config.mjs valida que las variables públicas estén
 * definidas y apunten EXACTAMENTE a los workers -test, y que
 * el batch de contenido vaya por el proxy same-origin.
 * Cualquier faltante o URL de producción aborta el build con
 * un mensaje que nombra cada variable problemática.
 *
 * El módulo es PURA: recibe valores por parámetro, no lee
 * variables de entorno ni depende de Next; quien las lee es
 * next.config.mjs. No imprime credenciales: solo nombres de
 * variables y URLs públicas requeridas (los workers son
 * endpoints públicos, no credenciales).
 *
 * En desarrollo local y producción esta validación no
 * aplica: el comportamiento previo queda intacto.
 */

/* Valores EXACTOS exigidos a un build de Vercel Preview.
   productionHost se usa solo para detectar el error clásico
   "apunta a producción" y dar un mensaje más claro; el host
   -test nunca lo contiene (player-search-worker-test !==
   player-search-worker). */
const REQUIRED_PREVIEW_VALUES = {
  playerSearchUrl: {
    name: "NEXT_PUBLIC_PLAYER_SEARCH_WORKER_URL",
    expected:
      "https://player-search-worker-test.lucadev-arg.workers.dev/api/search",
    productionHost: "player-search-worker.lucadev-arg.workers.dev",
  },
  datasetUrl: {
    name: "NEXT_PUBLIC_DATASET_WORKER_URL",
    expected: "https://dataset-cache-worker-test.lucadev-arg.workers.dev",
    productionHost: "dataset-cache-worker.lucadev-arg.workers.dev",
  },
  contentUrl: {
    name: "NEXT_PUBLIC_CONTENT_WORKER_URL",
    expected: "https://content-cache-worker-test.lucadev-arg.workers.dev",
    productionHost: "content-cache-worker.lucadev-arg.workers.dev",
  },
  contentBatchProxyUrl: {
    name: "NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL",
    expected: "/api/content/batch",
    productionHost: null,
  },
};

export function validateVercelPreviewEnv({
  vercelEnv,
  playerSearchUrl,
  datasetUrl,
  contentUrl,
  contentBatchProxyUrl,
} = {}) {
  if (vercelEnv !== "preview") {
    return { ok: true, problems: [] };
  }

  const rawValues = {
    playerSearchUrl,
    datasetUrl,
    contentUrl,
    contentBatchProxyUrl,
  };

  const problems = [];

  for (const key of Object.keys(REQUIRED_PREVIEW_VALUES)) {
    const spec = REQUIRED_PREVIEW_VALUES[key];
    const raw = rawValues[key];
    const value = typeof raw === "string" ? raw.trim() : "";

    if (value === "") {
      problems.push({ name: spec.name, reason: "falta" });
      continue;
    }

    if (
      spec.productionHost !== null &&
      value.includes(spec.productionHost)
    ) {
      problems.push({ name: spec.name, reason: "produccion" });
      continue;
    }

    if (value !== spec.expected) {
      problems.push({ name: spec.name, reason: "valor-inesperado" });
    }
  }

  return problems.length === 0
    ? { ok: true, problems: [] }
    : { ok: false, problems };
}

function describeProblem(problem) {
  const spec = Object.values(REQUIRED_PREVIEW_VALUES).find(
    (candidate) => candidate.name === problem.name,
  );

  switch (problem.reason) {
    case "falta":
      return (
        `- ${problem.name}: falta. Valor requerido: ${spec.expected}`
      );
    case "produccion":
      return (
        `- ${problem.name}: apunta a un worker de PRODUCCION ` +
        `(no permitido en Preview). Valor requerido: ` +
        `${spec.expected}`
      );
    default:
      return (
        `- ${problem.name}: valor inesperado (no coincide con ` +
        `lo requerido para Preview). Valor requerido: ` +
        `${spec.expected}`
      );
  }
}

export function buildVercelPreviewEnvError(problems) {
  const lines = problems.map(describeProblem).join("\n");

  return (
    "[vercelPreviewEnv] Build de Vercel Preview con la " +
    "configuracion de workers invalida:\n" +
    lines +
    "\nDefini estas variables en Vercel (Environment: Preview) " +
    "y reintentá el deployment. Un preview no debe usar los " +
    "workers publicados de produccion."
  );
}

export function assertVercelPreviewEnv(env) {
  const result = validateVercelPreviewEnv(env);

  if (result.ok) {
    return result;
  }

  throw new Error(buildVercelPreviewEnvError(result.problems));
}
