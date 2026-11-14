// lib/daily-content-manifest.js
//
// Manifiesto PUBLICO de solo lectura con los juegos GENERATED
// que cada scope habilitado solicitaria al batch del backend.
//
// Es la fuente de verdad de la generacion anticipada
// (pre-warm) del backend: NO se duplican listas de juegos ni
// algoritmos; este modulo usa EXACTAMENTE la misma
// configuracion y las mismas funciones que el producto:
//
//   - getAllScopes():        config/scopes/** (ya filtra
//                            enabled === true y
//                            visibility === "public").
//   - resolveGamesForScope(): scheduler (fixedGames + events)
//                             y placeholder de rotacion.
//   - resolveRotatingGame():  juego rotante del dia civil
//                             solicitado (dayKey); sin dayKey
//                             usa el dia actual.
//   - gameUsesContent():      content.enabled + content.scopes.
//
// El orden y la forma de los juegos replica el mapeo del hook
// useGameContents (contentGames): solo cambia el filtro final,
// que aqui retiene unicamente content.source === "generated".
//
// No expone informacion privada: slugs, contextos, IDs de
// scope/entidad y gameTypes ya son publicos en la config del
// cliente y en los datasets.
//
// dayKey (opcional): resuelve la rotacion para ESE dia civil
// (YYYY-MM-DD). Hoy los pools rotan juegos manuales, por lo
// que el manifiesto es identico para cualquier dia; el
// parametro deja preparado el caso de pools con juegos
// generated sin cambiar el contrato.

import { getAllScopes } from "@/lib/getScopes";
import { resolveGamesForScope } from "@/lib/resolveGames";
import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";
import { gameUsesContent } from "@/lib/gameContent";
import { isCalendarDayKey } from "@/lib/date/dayKey";

export function buildDailyContentManifest({ dayKey = null } = {}) {
  /* dayKey invalido se ignora (equivalente a no enviarlo):
     el route valida y responde 400 antes de llegar aqui. */
  const rotationDayKey = isCalendarDayKey(dayKey) ? dayKey : null;

  const scopes = [];

  for (const scope of getAllScopes()) {
    const context = scope.context;

    const games = resolveGamesForScope(scope.slug)
      .map((game) => {
        if (game.source !== "rotating") {
          return game;
        }

        /* El placeholder "__rotating__" se resuelve al juego
           real del dia, igual que en useGameContents. */
        const resolved = resolveRotatingGame(game.rotationConfig, rotationDayKey);

        return resolved?.currentGame || null;
      })
      .filter(Boolean)
      .filter((game) => gameUsesContent(game, context))
      .filter((game) => game.content?.source === "generated")
      .map((game) => ({
        gameType: game.gameType,
        source: "generated",
      }));

    if (!games.length) {
      continue;
    }

    scopes.push({
      slug: scope.slug,
      context,

      /* Igual que el hook: global no envia scopeId/entityId;
         los demas scopes envian el _id de la config y el
         entityId de la entidad real (Club/Competition). */
      scopeId: context === "global" ? null : scope._id || null,
      entityId: context === "global" ? null : scope.entityId || null,

      games,
    });
  }

  return { scopes };
}
