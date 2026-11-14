// app/api/daily-content-manifest/route.js
//
// GET /api/daily-content-manifest  (solo lectura)
//
// Manifiesto de juegos generated por scope para la
// generacion anticipada del backend. Los datos salen de la
// MISMA configuracion y funciones que usa el producto
// (lib/daily-content-manifest.js); no hay listas duplicadas.
//
// Parametros:
//   ?day=YYYY-MM-DD  (opcional) resuelve la rotacion para
//   ese dia civil. Invalido -> 400.
//
// Respuesta:
//   { scopes: [ { slug, context, scopeId, entityId,
//                 games: [ { gameType, source } ] } ] }
// Solo scopes enabled + visibility public (getAllScopes ya
// lo filtra) y solo juegos content.source === "generated".
//
// force-dynamic + no-store: el manifiesto debe reflejar la
// configuracion vigente y el dia solicitado; el costo de
// computo es trivial (lecturas de JSON ya cacheadas).

import { buildDailyContentManifest } from "@/lib/daily-content-manifest";
import { isCalendarDayKey } from "@/lib/date/dayKey";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const dayParam = searchParams.get("day");

  if (dayParam && !isCalendarDayKey(dayParam)) {
    return Response.json(
      { error: "Invalid day" },
      { status: 400 },
    );
  }

  const manifest = buildDailyContentManifest({ dayKey: dayParam });

  return Response.json(manifest, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
