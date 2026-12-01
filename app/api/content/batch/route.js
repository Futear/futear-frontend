// app/api/content/batch/route.js
//
// GET /api/content/batch  (proxy del contenido diario)
//
// Proxy SERVER-ONLY hacia content-cache-worker-test protegido
// por Cloudflare Access (Service Token). La logica vive en
// lib/content-proxy/routeHandler.js como factory inyectable;
// este route es el punto de montaje de produccion:
//
//   - dynamic: el contenido diario depende del dia/scope del
//     visitante; NADA de cache en Vercel (la cache real es el
//     edge de Cloudflare del worker). Toda respuesta del
//     handler es Cache-Control: no-store.
//   - maxDuration 40: margen para el timeout de 28s del
//     fetch al worker (cold start de Render ~13-14s) dentro
//     del tope del plan.
//
// Deshabilitado por defecto: sin CONTENT_PROXY_ENABLED=true
// (env de SERVIDOR en Vercel Preview) responde 503 sin hacer
// fetch. En produccion del frontend la env no existe: la ruta
// queda inerte (los consumidores siguen al worker publicado
// hasta que se autorice el switcheo en C2C).
//
// NOTA: este archivo NO se importa en el bundle cliente (los
// route handlers son server-only por diseno); los env
// CF_ACCESS_* nunca son NEXT_PUBLIC_*.

import { createContentBatchRoute } from "@/lib/content-proxy/routeHandler";

export const dynamic = "force-dynamic";

export const maxDuration = 40;

const handler = createContentBatchRoute();

export const GET = handler.GET;
