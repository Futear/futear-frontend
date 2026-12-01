/**
 * Tests del Route Handler del Content Proxy (C2B Parte 2).
 *
 * SIN Cloudflare, SIN Render, SIN MongoDB: fetch, reloj, env
 * y limites del rate limiter son inyectados. Solo se prueba
 * la logica del handler y la configuracion.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  createContentBatchRoute,
  resolveProxyConfig,
  EXPECTED_TARGET_HOST,
} from "@/lib/content-proxy/routeHandler";
import { getAllowedContentGames } from "@/lib/content-proxy/batchPolicy";

/* =========================================================
   FIXTURES
   ========================================================= */

const NOW_MS = Date.parse("2026-11-17T12:00:00Z");
const TODAY = "2026-11-17";

const TARGET = `https://${EXPECTED_TARGET_HOST}`;

const FULL_ENV = {
  CONTENT_PROXY_ENABLED: "true",
  CONTENT_PROXY_TARGET_URL: TARGET,
  CF_ACCESS_CLIENT_ID: "id.test",
  CF_ACCESS_CLIENT_SECRET: "secret.test",
};

const VISITOR_SECRET = "visitor-secret-de-prueba-0123456789";
const VISITOR_IP = "198.51.100.23";

const UPSTREAM_BODY = {
  version: TODAY,
  data: { shirt: { items: [] } },
};

/* =========================================================
   HELPERS
   ========================================================= */

function validGlobalQuery() {
  const games = getAllowedContentGames({
    context: "global",
    slug: "global",
    dayKey: TODAY,
  });

  return new URLSearchParams({
    context: "global",
    day: TODAY,
    games: JSON.stringify(games),
  });
}

function makeRequest(searchParams, headers = {}) {
  const qs =
    searchParams instanceof URLSearchParams
      ? searchParams.toString()
      : searchParams || "";

  return new Request(`http://localhost:3000/api/content/batch${qs ? `?${qs}` : ""}`, {
    headers,
  });
}

/* Fetch falso que captura las llamadas. */
function makeFetch(responder) {
  const calls = [];

  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return responder(url, init, calls.length);
  };

  return { fetchImpl, calls };
}

function makeHandler({
  env = FULL_ENV,
  fetchImpl,
  now = NOW_MS,
  rateLimit,
  upstreamTimeoutMs,
  getClientIp,
} = {}) {
  let current = now;

  const nowFn = () => (typeof current === "function" ? current() : current);

  const handler = createContentBatchRoute({
    env,
    fetchImpl: fetchImpl || makeFetch(() => jsonResponse()).fetchImpl,
    nowFn,
    ...(rateLimit ? { rateLimit } : {}),
    ...(upstreamTimeoutMs !== undefined ? { upstreamTimeoutMs } : {}),
    ...(getClientIp ? { getClientIp } : {}),
  });

  return { GET: handler.GET, setTime: (value) => (current = value) };
}

function jsonResponse() {
  return new Response(JSON.stringify(UPSTREAM_BODY), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/* =========================================================
   DESHABILITADO POR DEFECTO Y CONFIG
   ========================================================= */

test("proxy deshabilitado por defecto: 503 sin fetch", async () => {
  const { fetchImpl, calls } = makeFetch(() => jsonResponse());
  const { GET } = makeHandler({ env: {}, fetchImpl });

  const res = await GET(makeRequest(validGlobalQuery()));

  assert.equal(res.status, 503);
  assert.equal(calls.length, 0, "ningún fetch con el proxy deshabilitado");
  assert.equal(res.headers.get("cache-control"), "no-store");

  const body = await res.json();
  assert.equal(body.error, "proxy_disabled");
});

test("CONTENT_PROXY_ENABLED exige el literal \"true\"", async () => {
  for (const value of ["TRUE", "1", "true ", "yes", undefined]) {
    const env = { ...FULL_ENV, CONTENT_PROXY_ENABLED: value };
    assert.equal(resolveProxyConfig(env).ok, false, String(value));
  }

  assert.equal(
    resolveProxyConfig({ ...FULL_ENV, CONTENT_PROXY_ENABLED: "true" }).ok,
    true,
  );
});

test("variables ausentes -> 503 sin fetch", async () => {
  const cases = [
    { ...FULL_ENV, CONTENT_PROXY_TARGET_URL: "" },
    { ...FULL_ENV, CF_ACCESS_CLIENT_ID: "" },
    { ...FULL_ENV, CF_ACCESS_CLIENT_SECRET: "" },
    { CONTENT_PROXY_ENABLED: "true" },
  ];

  for (const env of cases) {
    const { fetchImpl, calls } = makeFetch(() => jsonResponse());
    const { GET } = makeHandler({ env, fetchImpl });

    const res = await GET(makeRequest(validGlobalQuery()));

    assert.equal(res.status, 503, JSON.stringify(env));
    assert.equal(calls.length, 0);
    assert.equal((await res.json()).error, "proxy_misconfigured");
  }
});

test("destino inválido -> 503 sin fetch", async () => {
  const badTargets = [
    "http://content-cache-worker-test.lucadev-arg.workers.dev", /* no https */
    "https://content-cache-worker.lucadev-arg.workers.dev", /* host de produccion */
    "https://evil.example.com",
    `${TARGET}/api/otra-ruta`,
    `${TARGET}?x=1`,
    "https://user:pass@content-cache-worker-test.lucadev-arg.workers.dev",
    "no-es-una-url",
  ];

  for (const target of badTargets) {
    const env = { ...FULL_ENV, CONTENT_PROXY_TARGET_URL: target };
    const { fetchImpl, calls } = makeFetch(() => jsonResponse());
    const { GET } = makeHandler({ env, fetchImpl });

    const res = await GET(makeRequest(validGlobalQuery()));

    assert.equal(res.status, 503, target);
    assert.equal(calls.length, 0, target);
  }
});

/* =========================================================
   FLUJO VALIDO 200
   ========================================================= */

test("solicitud válida: 200 con cuerpo passthrough y no-store", async () => {
  const { fetchImpl, calls } = makeFetch(() => jsonResponse());
  const { GET } = makeHandler({ fetchImpl });

  const res = await GET(makeRequest(validGlobalQuery()));

  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");

  const body = await res.json();
  assert.deepEqual(body, UPSTREAM_BODY);

  assert.equal(calls.length, 1);
  const call = calls[0];

  /* Solo los params validados, reconstruidos: nada passthrough. */
  assert.ok(call.url.startsWith(`${TARGET}/api/game-contents/batch?`));
  const upstreamParams = new URL(call.url).searchParams;

  assert.deepEqual([...upstreamParams.keys()].sort(), [
    "context",
    "day",
    "games",
  ]);
  assert.equal(upstreamParams.get("context"), "global");
  assert.equal(upstreamParams.get("day"), TODAY);

  const games = JSON.parse(upstreamParams.get("games"));
  assert.ok(Array.isArray(games) && games.length > 0);
  assert.ok(games.every((game) => game.gameType && game.source));
});

test("los valores se normalizan antes de construir la query upstream", async () => {
  const { fetchImpl, calls } = makeFetch(() => jsonResponse());
  const { GET } = makeHandler({ fetchImpl });

  const params = validGlobalQuery();
  params.set("games", JSON.stringify([{ gameType: "  SHIRT ", source: "manual" }]));

  const res = await GET(makeRequest(params));

  assert.equal(res.status, 200);
  const upstreamGames = JSON.parse(new URL(calls[0].url).searchParams.get("games"));
  assert.deepEqual(upstreamGames, [{ gameType: "shirt", source: "manual" }]);
});

test("solicitudes inválidas: 400 ANTES de cualquier fetch", async () => {
  const { fetchImpl, calls } = makeFetch(() => jsonResponse());
  const { GET } = makeHandler({ fetchImpl });

  const badQueries = [
    new URLSearchParams({ context: "global", day: TODAY, games: "[]", foo: "1" }),
    new URLSearchParams({ context: "global", day: "2026-02-30", games: "[]" }),
    new URLSearchParams({ context: "hacker", day: TODAY, games: "[]" }),
    new URLSearchParams(),
  ];

  for (const params of badQueries) {
    const res = await GET(makeRequest(params));
    assert.equal(res.status, 400, params.toString());
    assert.equal(calls.length, 0);
    assert.equal(res.headers.get("cache-control"), "no-store");
  }
});

test("query excesivamente larga: 400 sin fetch", async () => {
  const { fetchImpl, calls } = makeFetch(() => jsonResponse());
  const { GET } = makeHandler({ fetchImpl });

  const res = await GET(makeRequest(`?games=${"a".repeat(20000)}`));

  assert.equal(res.status, 400);
  assert.equal(calls.length, 0);
});

/* =========================================================
   AUTENTICACIÓN CON ACCESS
   ========================================================= */

test("los headers CF-Access van SOLO al upstream, jamás al cliente (con y sin claim)", async () => {
  /* A) Sin secreto de visitante: EXACTAMENTE dos headers:
        el comportamiento anterior queda intacto. */
  const withoutSecret = makeFetch(() => jsonResponse());
  const handlerA = makeHandler({ fetchImpl: withoutSecret.fetchImpl });

  const resA = await handlerA.GET(
    makeRequest(validGlobalQuery(), { cookie: "session=abc; other=1" }),
  );

  assert.equal(resA.status, 200);

  const headersA = withoutSecret.calls[0].init.headers;

  assert.deepEqual(Object.keys(headersA).sort(), [
    "CF-Access-Client-Id",
    "CF-Access-Client-Secret",
  ]);
  assert.equal(headersA["CF-Access-Client-Id"], FULL_ENV.CF_ACCESS_CLIENT_ID);
  assert.equal(
    headersA["CF-Access-Client-Secret"],
    FULL_ENV.CF_ACCESS_CLIENT_SECRET,
  );

  /* El resto de los headers del visitante NO se reenvian. */
  assert.equal(headersA.cookie, undefined);

  /* La respuesta al cliente no expone credenciales. */
  for (const [name] of resA.headers) {
    assert.ok(
      !name.toLowerCase().startsWith("cf-access"),
      `header filtrado: ${name}`,
    );
  }

  assert.equal((await resA.text()).includes("secret.test"), false);

  /* B) Con secreto: tercer header X-Futear-Visitor (claim)
        hacia el upstream; la cookie sigue sin reenviarse. */
  const withSecret = makeFetch(() => jsonResponse());
  const handlerB = makeHandler({
    fetchImpl: withSecret.fetchImpl,
    env: { ...FULL_ENV, CONTENT_PROXY_VISITOR_SECRET: VISITOR_SECRET },
  });

  const resB = await handlerB.GET(
    makeRequest(validGlobalQuery(), {
      cookie: "session=abc; other=1",
      "x-forwarded-for": VISITOR_IP,
    }),
  );

  assert.equal(resB.status, 200);

  const headersB = withSecret.calls[0].init.headers;

  assert.deepEqual(Object.keys(headersB).sort(), [
    "CF-Access-Client-Id",
    "CF-Access-Client-Secret",
    "X-Futear-Visitor",
  ]);

  const claim = headersB["X-Futear-Visitor"];
  const segments = claim.split(".");
  assert.equal(segments.length, 3);
  assert.equal(segments[0], "v1");

  /* La cookie del visitante NUNCA viaja al upstream. */
  assert.equal(headersB.cookie, undefined);

  /* Ni credenciales, ni secreto, ni claim en la respuesta. */
  const textB = await resB.text();
  assert.equal(textB.includes("secret.test"), false);
  assert.equal(textB.includes(VISITOR_SECRET), false);
  assert.equal(textB.includes(claim), false);
  assert.equal(resB.headers.get("x-futear-visitor"), null);
});

test("redirect 302 de Access: NO se sigue y NO se filtra el destino", async () => {
  const loginUrl = `https://royal-sky-419c.cloudflareaccess.com/cdn-cgi/access/login/${EXPECTED_TARGET_HOST}`;

  const { fetchImpl, calls } = makeFetch(() =>
    new Response(null, {
      status: 302,
      headers: { location: loginUrl },
    }),
  );

  const { GET } = makeHandler({ fetchImpl });

  const res = await GET(makeRequest(validGlobalQuery()));

  assert.equal(res.status, 502);
  assert.equal(calls[0].init.redirect, "manual");
  assert.equal(res.headers.get("location"), null);

  const body = await res.json();
  assert.equal(body.error, "upstream_auth");

  const text = JSON.stringify(body);
  assert.equal(text.includes("cloudflareaccess"), false);
  assert.equal(text.includes(loginUrl), false);
});

test("401 y 403 del origen -> 502 upstream_auth controlado", async () => {
  for (const status of [401, 403]) {
    const { fetchImpl } = makeFetch(() =>
      new Response("denied", { status, headers: { "content-type": "text/html" } }),
    );
    const { GET } = makeHandler({ fetchImpl });

    const res = await GET(makeRequest(validGlobalQuery()));

    assert.equal(res.status, 502, String(status));
    const body = await res.json();
    assert.equal(body.error, "upstream_auth");
  }
});

/* =========================================================
   ERRORES DEL UPSTREAM
   ========================================================= */

test("429 del origen: passthrough con Retry-After", async () => {
  const { fetchImpl } = makeFetch(() =>
    new Response(JSON.stringify({ error: "rate_limited" }), {
      status: 429,
      headers: { "retry-after": "45" },
    }),
  );

  const { GET } = makeHandler({ fetchImpl });
  const res = await GET(makeRequest(validGlobalQuery()));

  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), "45");
  assert.equal(res.headers.get("cache-control"), "no-store");
});

test("502 y 500 del origen -> 502 upstream_error controlado", async () => {
  for (const status of [502, 500]) {
    const { fetchImpl } = makeFetch(() =>
      new Response(JSON.stringify({ error: "upstream_error" }), { status }),
    );
    const { GET } = makeHandler({ fetchImpl });

    const res = await GET(makeRequest(validGlobalQuery()));

    assert.equal(res.status, 502, String(status));
    assert.equal((await res.json()).error, "upstream_error");
  }
});

test("timeout del fetch -> 504 (AbortSignal real)", async () => {
  /* fetch falso que respeta el signal: rechaza al abortar.
     AbortSignal.timeout en Node usa un timer unrefd que NO
     mantiene vivo el event loop, asi que el fallback de 100ms
     (settled una sola vez) conserva el proceso vivo hasta que
     el signal aborte; si aborta primero, gana el signal. */
  const fetchImpl = (url, init) =>
    new Promise((resolve, reject) => {
      let settled = false;

      const fail = (name) => {
        if (settled) return;
        settled = true;
        const err = new Error(name);
        err.name = name;
        reject(err);
      };

      init.signal?.addEventListener?.("abort", () => fail("AbortError"));
      /* SIN unref: este timeout mantiene vivo el event loop
         mientras el signal (unrefd) espera su turno. */
      setTimeout(() => fail("TimeoutError"), 100);
    });

  const { GET } = makeHandler({ fetchImpl, upstreamTimeoutMs: 20 });

  const res = await GET(makeRequest(validGlobalQuery()));

  assert.equal(res.status, 504);
  const body = await res.json();
  assert.equal(body.error, "upstream_timeout");
  assert.equal(res.headers.get("cache-control"), "no-store");
});

test("fallo de red del fetch -> 502 upstream_network", async () => {
  const fetchImpl = async () => {
    throw new Error("socket hang up");
  };

  const { GET } = makeHandler({ fetchImpl });
  const res = await GET(makeRequest(validGlobalQuery()));

  assert.equal(res.status, 502);
  assert.equal((await res.json()).error, "upstream_network");
});

test("JSON inválido del origen -> 502 upstream_invalid_response", async () => {
  const cases = [
    new Response("<html>login</html>", {
      status: 200,
      headers: { "content-type": "text/html" },
    }),
    new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    new Response("no-json", { status: 200 }),
  ];

  for (const upstream of cases) {
    const { fetchImpl } = makeFetch(() => upstream);
    const { GET } = makeHandler({ fetchImpl });

    const res = await GET(makeRequest(validGlobalQuery()));

    assert.equal(res.status, 502);
    assert.equal((await res.json()).error, "upstream_invalid_response");
  }
});

/* =========================================================
   RATE LIMIT
   ========================================================= */

test("rate limit por IP: ventana fija, 429 con Retry-After, ventana nueva libera", async () => {
  const { fetchImpl } = makeFetch(() => jsonResponse());
  const { GET, setTime } = makeHandler({
    fetchImpl,
    now: NOW_MS,
    rateLimit: { windowMs: 60000, maxPerWindow: 2 },
  });

  /* Dos solicitudes del MISMO visitante pasan. */
  const first = await GET(makeRequest(validGlobalQuery(), {
    "x-forwarded-for": "203.0.113.7",
  }));
  assert.equal(first.status, 200);

  const second = await GET(makeRequest(validGlobalQuery(), {
    "x-forwarded-for": "203.0.113.7",
  }));
  assert.equal(second.status, 200);

  /* La tercera queda limitada. */
  const third = await GET(makeRequest(validGlobalQuery(), {
    "x-forwarded-for": "203.0.113.7",
  }));

  assert.equal(third.status, 429);
  const retryAfter = Number(third.headers.get("retry-after"));
  assert.ok(retryAfter >= 1 && retryAfter <= 60, `retry-after: ${retryAfter}`);

  /* Otra IP no comparte la ventana. */
  setTime(NOW_MS + 2000);
  const otherIp = await GET(makeRequest(validGlobalQuery(), {
    "x-forwarded-for": "203.0.113.99",
  }));
  assert.equal(otherIp.status, 200);

  /* Ventana nueva: la primera IP vuelve a pasar. */
  setTime(NOW_MS + 61000);
  const afterWindow = await GET(makeRequest(validGlobalQuery(), {
    "x-forwarded-for": "203.0.113.7",
  }));
  assert.equal(afterWindow.status, 200);
});

test("sin IP confiable: fail-open (documentado)", async () => {
  const { fetchImpl, calls } = makeFetch(() => jsonResponse());
  const { GET } = makeHandler({
    fetchImpl,
    rateLimit: { windowMs: 60000, maxPerWindow: 1 },
  });

  /* Varios pedidos sin x-forwarded-for/x-real-ip validos:
     el limiter no puede crear una clave vacia compartida. */
  for (let i = 0; i < 3; i++) {
    const res = await GET(makeRequest(validGlobalQuery()));
    assert.equal(res.status, 200, `pedido ${i}`);
  }

  assert.equal(calls.length, 3);
});

/* =========================================================
   ROUTE REAL: DESHABILITADO SIN CONFIG
   ========================================================= */

test("app/api/content/batch (route real) responde 503 sin variables", async () => {
  const route = await import("@/app/api/content/batch/route.js");

  assert.equal(route.maxDuration, 40);
  assert.equal(route.dynamic, "force-dynamic");
  assert.equal(typeof route.GET, "function");

  /* El entorno de tests no define las env del proxy. */
  assert.equal(process.env.CONTENT_PROXY_ENABLED, undefined);

  const res = await route.GET(makeRequest(validGlobalQuery()));

  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, "proxy_disabled");
});

/* =========================================================
   SIN FILTRACION DE SECRETOS
   ========================================================= */

test("ninguna respuesta expone el secreto ni la URL del Access", async () => {
  const scenarios = [
    makeFetch(() => jsonResponse()),
    makeFetch(() => new Response(null, { status: 302, headers: { location: "https://royal-sky-419c.cloudflareaccess.com/x" } })),
    makeFetch(() => new Response("<html>login</html>", { status: 403 })),
    makeFetch(() => new Response(JSON.stringify({ error: "boom" }), { status: 502 })),
    makeFetch(() => new Response("no-json", { status: 200 })),
  ];

  for (const { fetchImpl } of scenarios) {
    const { GET } = makeHandler({ fetchImpl });
    const res = await GET(makeRequest(validGlobalQuery()));
    const text = await res.text();

    assert.equal(text.includes("secret.test"), false);
    assert.equal(text.includes("id.test"), false);
    assert.equal(text.includes("cloudflareaccess"), false);
  }
});

/* =========================================================
   IDENTIDAD DE VISITANTE Y CLAIM HMAC (4B.2.1)
   ========================================================= */

test("identidad de visitante: cookie emitida, vid reutilizado y claim estable", async () => {
  const { fetchImpl, calls } = makeFetch(() => jsonResponse());
  const { GET } = makeHandler({
    fetchImpl,
    env: { ...FULL_ENV, CONTENT_PROXY_VISITOR_SECRET: VISITOR_SECRET },
  });

  /* Primera visita (sin cookie): Set-Cookie + claim con vid nuevo. */
  const first = await GET(
    makeRequest(validGlobalQuery(), { "x-forwarded-for": VISITOR_IP }),
  );
  assert.equal(first.status, 200);

  const setCookie = first.headers.get("set-cookie");
  assert.ok(setCookie, "la primera respuesta debe emitir Set-Cookie");
  assert.ok(setCookie.includes("Path=/"));
  assert.ok(setCookie.includes("Max-Age=2592000"));
  assert.ok(setCookie.includes("HttpOnly"));
  assert.ok(setCookie.includes("Secure"));
  assert.ok(setCookie.includes("SameSite=Lax"));
  assert.equal(setCookie.includes(VISITOR_SECRET), false);

  const cookiePair = setCookie.split(";")[0];
  assert.ok(cookiePair.startsWith("__Host-futear_vid="));
  const vid = cookiePair.slice("__Host-futear_vid=".length);
  assert.match(vid, /^[A-Za-z0-9_-]{22}$/);

  const payload1 = Buffer.from(
    calls[0].init.headers["X-Futear-Visitor"].split(".")[1],
    "base64url",
  ).toString("utf8");
  const [vid1, ip1, exp1] = payload1.split("|");
  assert.equal(vid1, vid);
  assert.equal(ip1, VISITOR_IP);
  assert.equal(Number(exp1), Math.floor(NOW_MS / 1000) + 120);

  /* Segunda visita con la cookie: mismo vid y SIN Set-Cookie. */
  const second = await GET(
    makeRequest(validGlobalQuery(), {
      "x-forwarded-for": VISITOR_IP,
      cookie: cookiePair,
    }),
  );
  assert.equal(second.status, 200);
  assert.equal(second.headers.get("set-cookie"), null);

  const payload2 = Buffer.from(
    calls[1].init.headers["X-Futear-Visitor"].split(".")[1],
    "base64url",
  ).toString("utf8");
  assert.equal(payload2.split("|")[0], vid1);

  /* El cuerpo del 200 sigue intacto. */
  assert.deepEqual(await first.json(), UPSTREAM_BODY);
});

test("cookie malformada o reemplazada: se emite un vid nuevo distinto", async () => {
  const { fetchImpl, calls } = makeFetch(() => jsonResponse());
  const { GET } = makeHandler({
    fetchImpl,
    env: { ...FULL_ENV, CONTENT_PROXY_VISITOR_SECRET: VISITOR_SECRET },
  });

  const res = await GET(
    makeRequest(validGlobalQuery(), {
      "x-forwarded-for": VISITOR_IP,
      cookie: "__Host-futear_vid=valor-manual-invalido",
    }),
  );

  assert.equal(res.status, 200);

  const setCookie = res.headers.get("set-cookie");
  assert.ok(setCookie, "la cookie inválida debe remintearse");
  const vid = setCookie.split(";")[0].slice("__Host-futear_vid=".length);
  assert.notEqual(vid, "valor-manual-invalido");
  assert.match(vid, /^[A-Za-z0-9_-]{22}$/);

  /* El claim firma el vid NUEVO, no el valor no confiable. */
  const payload = Buffer.from(
    calls[0].init.headers["X-Futear-Visitor"].split(".")[1],
    "base64url",
  ).toString("utf8");
  assert.equal(payload.split("|")[0], vid);
});

test("sin IP confiable: identidad emitida pero SIN claim (fallback al Worker)", async () => {
  const { fetchImpl, calls } = makeFetch(() => jsonResponse());
  const { GET } = makeHandler({
    fetchImpl,
    env: { ...FULL_ENV, CONTENT_PROXY_VISITOR_SECRET: VISITOR_SECRET },
  });

  const res = await GET(makeRequest(validGlobalQuery()));

  assert.equal(res.status, 200);
  assert.ok(res.headers.get("set-cookie"), "la identidad se establece igual");
  assert.equal(calls[0].init.headers["X-Futear-Visitor"], undefined);
});

test("el navegador no puede inyectar el claim: su header jamás se reenvía", async () => {
  const { fetchImpl, calls } = makeFetch(() => jsonResponse());
  const { GET } = makeHandler({
    fetchImpl,
    env: { ...FULL_ENV, CONTENT_PROXY_VISITOR_SECRET: VISITOR_SECRET },
  });

  const res = await GET(
    makeRequest(validGlobalQuery(), {
      "x-forwarded-for": VISITOR_IP,
      "x-futear-visitor": "v1.forged-payload.forged-signature",
    }),
  );

  assert.equal(res.status, 200);

  const claim = calls[0].init.headers["X-Futear-Visitor"];
  assert.ok(claim);
  assert.notEqual(claim, "v1.forged-payload.forged-signature");
  assert.equal(claim.split(".").length, 3);
  assert.equal(claim.split(".")[0], "v1");

  /* La respuesta al cliente jamás lleva el claim. */
  assert.equal(res.headers.get("x-futear-visitor"), null);
});

test("429 del origen: Retry-After intacto y Set-Cookie emitido con secreto", async () => {
  const { fetchImpl } = makeFetch(() =>
    new Response(JSON.stringify({ error: "rate_limited" }), {
      status: 429,
      headers: { "retry-after": "45" },
    }),
  );

  const { GET } = makeHandler({
    fetchImpl,
    env: { ...FULL_ENV, CONTENT_PROXY_VISITOR_SECRET: VISITOR_SECRET },
  });

  const res = await GET(
    makeRequest(validGlobalQuery(), { "x-forwarded-for": VISITOR_IP }),
  );

  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), "45");
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.ok(res.headers.get("set-cookie"), "el 429 también emite identidad");
  assert.equal((await res.json()).error, "rate_limited");
});

test("429 del proxy: Retry-After intacto y cookie ANTES del rechazo", async () => {
  const { fetchImpl, calls } = makeFetch(() => jsonResponse());
  const { GET } = makeHandler({
    fetchImpl,
    env: { ...FULL_ENV, CONTENT_PROXY_VISITOR_SECRET: VISITOR_SECRET },
    rateLimit: { windowMs: 60000, maxPerWindow: 1 },
  });

  const first = await GET(
    makeRequest(validGlobalQuery(), { "x-forwarded-for": VISITOR_IP }),
  );
  assert.equal(first.status, 200);
  assert.ok(first.headers.get("set-cookie"));

  /* Sin llevar cookie: el rechazo también resuelve identidad. */
  const second = await GET(
    makeRequest(validGlobalQuery(), { "x-forwarded-for": VISITOR_IP }),
  );
  assert.equal(second.status, 429);
  const retryAfter = Number(second.headers.get("retry-after"));
  assert.ok(retryAfter >= 1 && retryAfter <= 60, `retry-after: ${retryAfter}`);
  assert.ok(second.headers.get("set-cookie"), "el 429 también emite identidad");
  assert.equal((await second.json()).error, "rate_limited");

  /* El upstream NO se consultó en el 429 del proxy. */
  assert.equal(calls.length, 1);
});

test("sin secreto: ninguna cookie ni claim en ninguna respuesta", async () => {
  const { fetchImpl, calls } = makeFetch(() => jsonResponse());
  const { GET } = makeHandler({ fetchImpl });

  const res = await GET(
    makeRequest(validGlobalQuery(), { "x-forwarded-for": VISITOR_IP }),
  );

  assert.equal(res.status, 200);
  assert.equal(res.headers.get("set-cookie"), null);
  assert.equal(res.headers.get("x-futear-visitor"), null);
  assert.equal(calls[0].init.headers["X-Futear-Visitor"], undefined);
  assert.equal(Object.keys(calls[0].init.headers).length, 2);
});
