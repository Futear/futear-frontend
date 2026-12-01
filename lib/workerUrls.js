/*
 * Futear — Configuración central de URLs de los Cloudflare Workers.
 *
 * Fuente única de las conexiones de los flujos activos:
 *
 *   - Player Search: búsqueda global de jugadores/DTs
 *     (lib/fetchSearchGlobal.js)
 *   - Dataset Cache: datasets por scope, vía Web Worker
 *     (lib/workers/datasetWorker.js)
 *   - Content Cache: contenidos diarios
 *     (hooks/core/useGameContents.js,
 *      hooks/game-content/useEnsureLocalDayContent.js)
 *
 * Cada URL sale de su variable de entorno pública. Next
 * reemplaza process.env.NEXT_PUBLIC_* de forma ESTATICA al
 * compilar (lecturas en notación punteada: el acceso
 * dinámico por corchetes NO se reemplaza), tanto en el
 * bundle cliente como en el chunk del Web Worker de
 * datasets; por eso el módulo funciona en ambos contextos
 * sin heredar nada en runtime:
 *
 *   NEXT_PUBLIC_PLAYER_SEARCH_WORKER_URL
 *   NEXT_PUBLIC_DATASET_WORKER_URL
 *   NEXT_PUBLIC_CONTENT_WORKER_URL
 *
 * DEFAULTS = workers publicados de producción. Sin variables
 * configuradas el comportamiento es idéntico al anterior a
 * la centralización: desarrollo local y producción no
 * cambian aunque estas vars no existan.
 *
 * Entornos separados (Vercel Preview): las variables deben
 * definirse en el dashboard de Vercel. Si faltan en un build
 * de producción/preview, el aviso de abajo deja rastro
 * explícito en consola sin romper la ejecución.
 */

const DEFAULT_PLAYER_SEARCH_WORKER_URL =
  "https://player-search-worker.lucadev-arg.workers.dev/api/search";

const DEFAULT_DATASET_WORKER_URL =
  "https://dataset-cache-worker.lucadev-arg.workers.dev";

const DEFAULT_CONTENT_WORKER_URL =
  "https://content-cache-worker.lucadev-arg.workers.dev";

/* Lectura defensiva de cada env pública:
 *
 *   - En cliente/servidor el bundler ya reemplazó la
 *     expresión punteada por el valor de build.
 *   - Dentro del Web Worker de datasets el global process
 *     puede no existir si la expresión no fue reemplazada en
 *     su chunk: el guard evita un crash y activa el default.
 */
function readPlayerSearchEnv() {
  if (typeof process === "undefined") return undefined;
  return process.env.NEXT_PUBLIC_PLAYER_SEARCH_WORKER_URL;
}

function readDatasetEnv() {
  if (typeof process === "undefined") return undefined;
  return process.env.NEXT_PUBLIC_DATASET_WORKER_URL;
}

function readContentEnv() {
  if (typeof process === "undefined") return undefined;
  return process.env.NEXT_PUBLIC_CONTENT_WORKER_URL;
}

function pickWorkerUrl(raw, defaultValue) {
  if (typeof raw === "string" && raw.trim() !== "") {
    return raw.trim();
  }

  return defaultValue;
}

export const PLAYER_SEARCH_WORKER_URL = pickWorkerUrl(
  readPlayerSearchEnv(),
  DEFAULT_PLAYER_SEARCH_WORKER_URL,
);

export const DATASET_WORKER_URL = pickWorkerUrl(
  readDatasetEnv(),
  DEFAULT_DATASET_WORKER_URL,
);

export const CONTENT_WORKER_URL = pickWorkerUrl(
  readContentEnv(),
  DEFAULT_CONTENT_WORKER_URL,
);

/* =========================================================
   CONTENT BATCH: modo directo (produccion/local) o proxy
   same-origin (Vercel Preview, C2C)
========================================================= */

/* Ruta same-origin del proxy de contenido en Preview:
   NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL=/api/content/batch.
   Lectura ESTATICA en notacion punteada (inlinable en build).
   Server-only NO corresponde: es la ruta que llama el browser. */
function readContentBatchProxyEnv() {
  if (typeof process === "undefined") return undefined;
  return process.env.NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL;
}

/* Entorno Vercel del build. En cliente Next inlinea solo
   NEXT_PUBLIC_* (si la variable de sistema esta habilitada
   para el framework); en build/SSR VERCEL_ENV esta en el
   process real. Ambas lecturas son estaticas. */
function readVercelEnv() {
  if (typeof process === "undefined") return undefined;
  return process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.VERCEL_ENV;
}

/* Resolucion PURA y testeable del prefijo del endpoint del
   batch de contenido:
 *
 *   - Con proxy configurado  -> la ruta same-origin indicada.
 *   - Preview de Vercel SIN proxy -> ERROR explicito: un
 *     preview NUNCA debe apuntar silenciosamente a los
 *     workers de produccion (el fallo es en build/arranque,
 *     no un console.warn que se pierde en consola).
 *   - Resto (local, produccion) -> worker publicado + path,
 *     comportamiento identico al anterior a C2C.
 */
export function resolveContentBatchUrlPrefix({
  proxyUrl,
  vercelEnv,
  contentWorkerUrl = CONTENT_WORKER_URL,
} = {}) {
  const proxy = typeof proxyUrl === "string" ? proxyUrl.trim() : "";

  if (proxy) {
    return proxy;
  }

  if (vercelEnv === "preview") {
    throw new Error(
      "[workerUrls] Preview de Vercel sin " +
        "NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL. Configura " +
        "NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL=/api/content/batch " +
        "(y las env server del proxy) para este deployment: el " +
        "preview no debe usar silenciosamente los workers de " +
        "produccion.",
    );
  }

  return `${contentWorkerUrl}/api/game-contents/batch`;
}

const contentBatchProxyRaw = readContentBatchProxyEnv();

export const CONTENT_BATCH_URL_PREFIX = resolveContentBatchUrlPrefix({
  proxyUrl: contentBatchProxyRaw,
  vercelEnv: readVercelEnv(),
});

/* true solo cuando la ruta del batch va por el proxy
   same-origin; define el timeout y el AbortController del
   fetch de contenido. */
export const CONTENT_BATCH_VIA_PROXY =
  typeof contentBatchProxyRaw === "string" &&
  contentBatchProxyRaw.trim() !== "";

/* Timeout de las solicitudes por el proxy (el cliente puede
   esperar mas que el timeout upstream de 28s del handler).
   El modo directo conserva el default de fetchDailyContents
   (10s): DAILY_CONTENTS_TIMEOUT_MS. */
export const CONTENT_BATCH_PROXY_TIMEOUT_MS = 35000;

/* Validación mínima de entorno (sin romper local):
 *
 * En NODE_ENV=production (que incluye los previews de
 * Vercel) un default de producción con la variable ausente
 * puede apuntar un preview a los workers de producción.
 * No se lanza error: producción SÍ debe seguir funcionando
 * con los defaults cuando las vars no están definidas. El
 * anti-mezcla real es definir las 3 variables en Vercel
 * Preview (etapa C3); este warn deja evidencia explícita.
 */
let productionDefaultsWarned = false;

function warnProductionDefaults() {
  if (productionDefaultsWarned) return;

  if (readContentEnv() === undefined && typeof process === "undefined") {
    /* Web Worker sin bundle de env: silencio, el default es
       el comportamiento esperado del chunk. */
    return;
  }

  const missing = [];

  if (PLAYER_SEARCH_WORKER_URL === DEFAULT_PLAYER_SEARCH_WORKER_URL) {
    missing.push("NEXT_PUBLIC_PLAYER_SEARCH_WORKER_URL");
  }

  if (DATASET_WORKER_URL === DEFAULT_DATASET_WORKER_URL) {
    missing.push("NEXT_PUBLIC_DATASET_WORKER_URL");
  }

  if (CONTENT_WORKER_URL === DEFAULT_CONTENT_WORKER_URL) {
    missing.push("NEXT_PUBLIC_CONTENT_WORKER_URL");
  }

  productionDefaultsWarned = true;

  if (
    missing.length === 0 ||
    (typeof process !== "undefined" && process.env.NODE_ENV !== "production")
  ) {
    return;
  }

  console.warn(
    "[workerUrls] NODE_ENV=production sin variables de " +
      "workers (" +
      missing.join(", ") +
      "); se usan las URLs de producción por defecto. " +
      "Si este build es un preview, definí esas variables " +
      "para no apuntar el preview a producción.",
  );
}

warnProductionDefaults();
