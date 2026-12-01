/*
 * Futear — Route Handler del Content Proxy (C2B Parte 2).
 *
 * Logic del handler de app/api/content/batch: valida la
 * solicitud con batchPolicy, aplica un rate limit por IP,
 * consulta content-cache-worker-test con el Service Token de
 * Cloudflare Access y mapea las respuestas a un contrato
 * controlado para el browser.
 *
 * FACTORY INYECTABLE (createContentBatchRoute): el route real
 * (app/api/content/batch/route.js) solo instancia la factory
 * con los defaults de produccion; los tests inyectan env,
 * fetch, reloj y limites. Asi se prueba TODO el flujo sin
 * tocar Cloudflare, Render ni MongoDB.
 *
 * SEGURIDAD:
 *   - Deshabilitado por defecto: sin
 *     CONTENT_PROXY_ENABLED === "true" exacto responde 503
 *     sin hacer NINGUN fetch.
 *   - Destino fijado por config del servidor y validado:
 *     SOLO https + host content-cache-worker-test... El
 *     visitante NO determina destino ni ruta.
 *   - Credenciales (CF-Access-*) SOLO en el fetch saliente;
 *     jamas en la respuesta al browser.
 *   - Identidad de visitante (4B.2.1): claim HMAC
 *     X-Futear-Visitor SOLO en el fetch saliente y solo
 *     con secreto de servidor; la cookie __Host-futear_vid
 *     jamas se reenvia al Worker (los headers upstream se
 *     reconstruyen desde cero).
 *   - redirect: "manual": los 3xx del Access (login) NO se
 *     siguen ni se filtran; se convierten en 502 generico.
 *   - Toda respuesta al browser: Cache-Control no-store. La
 *     caché real sigue siendo la del edge de Cloudflare
 *     (s-maxage del worker); NO se agrega cache en Vercel.
 *   - La query al upstream se RECONSTRUYE solo con valores
 *     validados y normalizados por batchPolicy (proxy no
 *     generico).
 */

import { validateBatchQuery } from "@/lib/content-proxy/batchPolicy";
import {
  VISITOR_CLAIM_HEADER,
  readVisitorSecret,
  resolveVisitor,
} from "@/lib/content-proxy/visitorIdentity";

/* Host de prueba esperado. Cualquier otro destino -> 503. */
export const EXPECTED_TARGET_HOST =
  "content-cache-worker-test.lucadev-arg.workers.dev";

/* Path upstream fijo. No hay rutas arbitrarias. */
export const UPSTREAM_PATH = "/api/game-contents/batch";

/* Timeout del fetch al worker (el worker espera hasta 30s a
   Render; 28s deja margen de respuesta dentro del maxDuration
   de Vercel). */
export const UPSTREAM_TIMEOUT_MS = 28000;

/* export const maxDuration de Vercel declarado en el route. */
export const MAX_DURATION_SECONDS = 40;

/* Tope del query de entrada (games ya tiene su cap de 12000
   en batchPolicy; esto cubre el total de la URL). */
export const MAX_QUERY_LENGTH = 16000;

const RATE_WINDOW_MS = 60000;
const RATE_MAX_PER_WINDOW = 20;
const RATE_MAX_TRACKED = 10000;

const IP_RE = /^[0-9a-fA-F:.]+$/;

/* =========================================================
   RESPUESTAS JSON CONTROLADAS
======================================================== */

function jsonResponse(status, body, extraHeaders = {}) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function errorResponse(status, error, message, extraHeaders = {}) {
  return jsonResponse(status, { error, message }, extraHeaders);
}

/* Adjunta el Set-Cookie emitido (si lo hubo) a los headers de
   una respuesta del proxy. visitor puede ser null (sin secreto
   o sin cookie nueva): extraHeaders queda intacto. */
function withVisitorCookie(visitor, extraHeaders) {
  if (!visitor?.setCookie) {
    return extraHeaders;
  }

  return { ...extraHeaders, "Set-Cookie": visitor.setCookie };
}

/* =========================================================
   CONFIG (solo servidor; nunca NEXT_PUBLIC)
======================================================== */

export function resolveProxyConfig(env = {}) {
  const enabled = env.CONTENT_PROXY_ENABLED === "true";

  if (!enabled) {
    return {
      ok: false,
      reason: "disabled",
    };
  }

  const target = (env.CONTENT_PROXY_TARGET_URL || "").trim();
  const clientId = (env.CF_ACCESS_CLIENT_ID || "").trim();
  const clientSecret = (env.CF_ACCESS_CLIENT_SECRET || "").trim();

  if (!target || !clientId || !clientSecret) {
    return {
      ok: false,
      reason: "misconfigured",
    };
  }

  let parsed;

  try {
    parsed = new URL(target);
  } catch {
    return { ok: false, reason: "misconfigured" };
  }

  /* Destino exacto: https, host de prueba, sin path/query/
     credenciales en la URL base. */
  if (
    parsed.protocol !== "https:" ||
    parsed.hostname !== EXPECTED_TARGET_HOST ||
    (parsed.pathname && parsed.pathname !== "/") ||
    parsed.search !== "" ||
    parsed.hash !== "" ||
    parsed.username !== "" ||
    parsed.password !== ""
  ) {
    return { ok: false, reason: "misconfigured" };
  }

  return {
    ok: true,
    targetOrigin: `${parsed.protocol}//${parsed.host}`,
    clientId,
    clientSecret,
  };
}

/* =========================================================
   IP DEL VISITANTE (Vercel)
======================================================== */

/*
 * En Vercel, x-forwarded-for y x-real-ip son establecidos por
 * el edge de Vercel desde la conexion TCP real (el valor que
 * un cliente podria enviar se SOBREESCRIBE). En x-forwarded-
 * for se toma la ULTIMA entrada: la agregada por el proxy
 * mas cercano de confianza (Vercel).
 *
 * LIMITACIONES:
 *   - Fuera de Vercel (p. ej. `next start` local o detras de
 *     otro proxy propio) los headers son falsificables: el
 *     limite se degrada a best-effort.
 *   - Sin IP confiable: fail-open (se permite y NO se crea
 *     una clave vacia compartida), igual que el limiter de
 *     emergencia del backend.
 */
function isValidIpLiteral(ip) {
  return (
    typeof ip === "string" &&
    ip.length > 0 &&
    ip.length <= 45 &&
    IP_RE.test(ip)
  );
}

export function defaultGetClientIp(request) {
  const headerOf = (name) => {
    try {
      return request.headers?.get?.(name) || "";
    } catch {
      return "";
    }
  };

  const forwarded = headerOf("x-forwarded-for");

  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const last = parts[parts.length - 1];

    if (isValidIpLiteral(last)) {
      return last;
    }
  }

  const realIp = headerOf("x-real-ip");

  if (isValidIpLiteral(realIp.trim())) {
    return realIp.trim();
  }

  return null;
}

/* =========================================================
   RATE LIMITER (ventana fija en memoria, sin dependencias)
======================================================== */

/* NO es una barrera distribuida: cada instancia de funcion
   de Vercel lleva SU PROPIO contador en RAM. Suficiente como
   primera barrera de la Beta Guest; NO garantiza proteccion
   contra abuso a gran escala (los limites duros siguen
   siendo el binding del worker y el limiter del backend). */
function createRateLimiter({
  windowMs = RATE_WINDOW_MS,
  maxPerWindow = RATE_MAX_PER_WINDOW,
  maxTracked = RATE_MAX_TRACKED,
} = {}) {
  const buckets = new Map();

  return function check(ip, nowMs) {
    if (!ip) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    let bucket = buckets.get(ip);

    if (!bucket || nowMs - bucket.start >= windowMs) {
      /* Cap duro de memoria (fail-open): un ataque con
         millones de IPs nuevas no crece la RAM sin limite. */
      if (buckets.size >= maxTracked && !bucket) {
        return { allowed: true, retryAfterSeconds: 0 };
      }

      bucket = { start: nowMs, count: 0 };
      buckets.set(ip, bucket);
    }

    bucket.count += 1;

    if (bucket.count > maxPerWindow) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((bucket.start + windowMs - nowMs) / 1000),
      );

      return { allowed: false, retryAfterSeconds };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  };
}

/* =========================================================
   FACTORY DEL HANDLER
======================================================== */

export function createContentBatchRoute({
  env = process.env,
  fetchImpl = fetch,
  nowFn = Date.now,
  getClientIp = defaultGetClientIp,
  upstreamTimeoutMs = UPSTREAM_TIMEOUT_MS,
  rateLimit = {},
} = {}) {
  const checkRate = createRateLimiter(rateLimit);

  /* -------------------------------------------------------
     IDENTIDAD DEL VISITANTE (4B.2.1): resuelve cookie y
     claim SOLO si hay secreto de servidor. Sin
     CONTENT_PROXY_VISITOR_SECRET no se lee ni se emite
     nada: comportamiento anterior exacto.
  ------------------------------------------------------- */

  async function resolveRequestVisitor(request, ip) {
    const secret = readVisitorSecret(env);

    if (!secret) {
      return null;
    }

    let cookieHeader = "";

    try {
      cookieHeader = request.headers?.get?.("cookie") || "";
    } catch {
      cookieHeader = "";
    }

    return resolveVisitor({
      cookieHeader,
      ip,
      secret,
      nowMs: nowFn(),
    });
  }

  async function GET(request) {
    /* -------------------------------------------------------
       1) CONFIG: deshabilitado o mal configurado -> 503,
          SIN ningun fetch externo.
    ------------------------------------------------------- */

    const config = resolveProxyConfig(env);

    if (!config.ok) {
      return errorResponse(
        503,
        config.reason === "disabled"
          ? "proxy_disabled"
          : "proxy_misconfigured",
        "El proxy de contenido no está disponible",
      );
    }

    /* -------------------------------------------------------
       2) IP REAL + IDENTIDAD DE VISITANTE (4B.2.1): resuelve
          la cookie __Host-futear_vid y, solo si hay secreto
          de servidor, el claim HMAC para el upstream. Sin
          secreto, visitor es null y TODO sigue igual que
          antes (comportamiento anterior exacto).
    ------------------------------------------------------- */

    const ip = getClientIp(request);
    const visitor = await resolveRequestVisitor(request, ip);

    /* Respondedores del flujo: adjuntan el Set-Cookie (si hubo
       un vid nuevo) a cualquier respuesta: 200, 429
       del proxy, 429 del origen, 400 y 5xx. */
    const respond = (status, body, extraHeaders = {}) =>
      jsonResponse(status, body, withVisitorCookie(visitor, extraHeaders));
    const respondError = (status, error, message, extraHeaders = {}) =>
      respond(status, { error, message }, extraHeaders);

    /* -------------------------------------------------------
       3) RATE LIMIT por IP real (resuelta en el paso 2;
          fail-open sin IP).
    ------------------------------------------------------- */

    const rate = checkRate(ip, nowFn());

    if (!rate.allowed) {
      return respondError(
        429,
        "rate_limited",
        "Demasiadas solicitudes",
        { "Retry-After": String(rate.retryAfterSeconds) },
      );
    }

    /* -------------------------------------------------------
       3) VALIDACION con batchPolicy ANTES de contactar el
          origen. Nunca passthrough generico.
    ------------------------------------------------------- */

    let requestUrl;

    try {
      requestUrl = new URL(request.url);
    } catch {
      return respondError(400, "invalid_request", "URL inválida");
    }

    if (requestUrl.search.length > MAX_QUERY_LENGTH) {
      return respondError(400, "invalid_request", "Query demasiado larga");
    }

    const validation = validateBatchQuery(
      [...requestUrl.searchParams.entries()],
      { nowMs: nowFn() },
    );

    if (!validation.ok) {
      return respondError(400, validation.error, validation.message);
    }

    /* -------------------------------------------------------
       4) QUERY RECONSTRUIDA solo con valores validados y
          normalizados (nada del browser pasa tal cual).
    ------------------------------------------------------- */

    const batch = validation.batch;
    const upstreamQuery = new URLSearchParams();

    upstreamQuery.set("context", batch.context);
    upstreamQuery.set("day", batch.day);
    upstreamQuery.set("games", JSON.stringify(batch.games));

    if (batch.scopeId) {
      upstreamQuery.set("scopeId", batch.scopeId);
    }

    if (batch.entityId) {
      upstreamQuery.set("entityId", batch.entityId);
    }

    /* Version de features (ach0/ach1): conservarla en la URL
       upstream para que las caches HTTP (edge, s-maxage 1800
       por URL) distingan versiones al flippear la config. */
    if (batch.fv) {
      upstreamQuery.set("fv", batch.fv);
    }

    const upstreamUrl = `${config.targetOrigin}${UPSTREAM_PATH}?${upstreamQuery.toString()}`;

    /* -------------------------------------------------------
       5) FETCH al worker con Service Token (solo aqui) y
          redirect manual (los 3xx de Access NO se siguen).
    ------------------------------------------------------- */

    let res;

    try {
      res = await fetchImpl(upstreamUrl, {
        method: "GET",
        headers: {
          "CF-Access-Client-Id": config.clientId,
          "CF-Access-Client-Secret": config.clientSecret,
          /* Claim del visitante (4B.2.1): solo si existe y
             solo hacia el upstream; jamas al browser. */
          ...(visitor?.claim
            ? { [VISITOR_CLAIM_HEADER]: visitor.claim }
            : {}),
        },
        redirect: "manual",
        signal: AbortSignal.timeout(upstreamTimeoutMs),
      });
    } catch (err) {
      const timedOut =
        err?.name === "TimeoutError" ||
        err?.name === "AbortError" ||
        err?.code === "ABORT_ERR";

      if (timedOut) {
        return respondError(
          504,
          "upstream_timeout",
          "El contenido no está disponible (timeout del origen)",
        );
      }

      console.error("[content-proxy] Fallo de red del upstream");
      return respondError(502, "upstream_network", "El contenido no está disponible");
    }

    /* -------------------------------------------------------
       6) MAPEO de respuestas (sin filtrar nada del upstream).
    ------------------------------------------------------- */

    if (res.status >= 300 && res.status < 400) {
      /* Redirect de Access al login (302) u otro redirect
         inesperado: NO se sigue y NO se revela el destino. */
      console.error("[content-proxy] Upstream redirect no esperado", {
        status: res.status,
      });

      return respondError(
        502,
        "upstream_auth",
        "El contenido no está disponible",
      );
    }

    if (res.status === 401 || res.status === 403) {
      console.error("[content-proxy] Service Token rechazado", {
        status: res.status,
      });

      return respondError(
        502,
        "upstream_auth",
        "El contenido no está disponible",
      );
    }

    if (res.status === 429) {
      /* Passthrough del Retry-After del worker (sanitizado). */
      const rawRetryAfter = res.headers?.get?.("retry-after") || "";
      const parsedRetry = Number.parseInt(rawRetryAfter, 10);

      const retryAfter =
        Number.isFinite(parsedRetry) && parsedRetry > 0
          ? String(parsedRetry)
          : "60";

      return respondError(429, "rate_limited", "Demasiadas solicitudes", {
        "Retry-After": retryAfter,
      });
    }

    if (!res.ok) {
      console.error("[content-proxy] Upstream error", { status: res.status });
      return respondError(
        502,
        "upstream_error",
        "El contenido no está disponible",
      );
    }

    let payload;

    try {
      payload = await res.json();
    } catch {
      return respondError(
        502,
        "upstream_invalid_response",
        "El contenido no está disponible",
      );
    }

    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
      return respondError(
        502,
        "upstream_invalid_response",
        "El contenido no está disponible",
      );
    }

    /* 200: contrato JSON esperado por el frontend
       ({version, data}); la validacion estricta del contrato
       sigue siendo tarea de fetchDailyContents en el cliente. */
    return respond(200, payload);
  }

  return { GET };
}
