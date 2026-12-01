"use client";

import { useEffect, useMemo, useRef } from "react";

import { useGameContentStore } from "@/stores/gameContentStore";
import { getLocalDayKey } from "@/lib/date/dayKey";
import { gameUsesContent } from "@/lib/gameContent";
import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";
import { getGameFeaturesVersion } from "@/lib/gameFeatures";
import {
  CONTENT_BATCH_URL_PREFIX,
  CONTENT_BATCH_VIA_PROXY,
  CONTENT_BATCH_PROXY_TIMEOUT_MS,
} from "@/lib/workerUrls";

const RETRY_AFTER = 60 * 60 * 1000; // 1 hora

/* Version de features vigente (config/gameFeatures.json):
   MISMA fuente que useGameContents. Viaja como fv en la URL
   del batch y se persiste en el store junto al contenido. */
const GAME_FEATURES_VERSION = getGameFeaturesVersion();

export function useEnsureLocalDayContent({
  scopeKey,
  context,
  scopeId,
  games,
}) {
  const loadingRef = useRef(false);

  const hydrated = useGameContentStore((s) => s.hydrated);

  const scopeContents = useGameContentStore(
    (s) => s.contentsByScope?.[scopeKey],
  );

  const isLoading = useGameContentStore((s) => s.loadingScopes?.[scopeKey]);

  const errorScope = useGameContentStore((s) => s.errorScopes?.[scopeKey]);

  const setLoadingScope = useGameContentStore((s) => s.setLoadingScope);

  const setScopeContents = useGameContentStore((s) => s.setScopeContents);

  const setErrorScope = useGameContentStore((s) => s.setErrorScope);

  const clearErrorScope = useGameContentStore((s) => s.clearErrorScope);

  const contentGames = useMemo(() => {
    return games
      .map((game) => {
        if (game.source !== "rotating") {
          return game;
        }

        const resolved = resolveRotatingGame(game.rotationConfig);

        return resolved?.currentGame || null;
      })
      .filter(Boolean)
      .filter((game) => gameUsesContent(game, context))
      .map((game) => ({
        gameType: game.gameType,
        source: game.content?.source || "manual",
      }));
  }, [games, context]);

  useEffect(() => {
    if (!hydrated) {
      return;
    }

    if (!contentGames.length) {
      return;
    }

    const localDay = getLocalDayKey();

    const currentVersion =
      typeof scopeContents?.version === "string"
        ? scopeContents.version.slice(0, 10)
        : null;

    /* Version de features con la que llego el contenido
       guardado. Entradas antiguas (sin el campo) quedan en
       null: incompatibles -> se refetchean una vez. */
    const featuresMatch =
      (scopeContents?.features ?? null) === GAME_FEATURES_VERSION;

    /* El contenido del dia actual solo es valido si es de la
       version de features vigente: con otra, se pide de nuevo
       con fv actualizado (nunca se sirve contenido incompatible). */
    if (currentVersion === localDay && featuresMatch) {
      return;
    }

    if (isLoading || loadingRef.current) {
      return;
    }

    if (
      errorScope &&
      errorScope.day === localDay &&
      Date.now() < errorScope.retryAt
    ) {
      return;
    }

    const load = async () => {
      loadingRef.current = true;

      try {
        setLoadingScope(scopeKey, true);

        const params = new URLSearchParams({
          context,
          day: localDay,
          games: JSON.stringify(contentGames),
        });

        if (context !== "global" && scopeId) {
          params.append("scopeId", scopeId);
        }

        /* Version de features: distingue la URL en las caches
           HTTP (edge/CDN) al flippear config/gameFeatures.json. */
        params.append("fv", GAME_FEATURES_VERSION);

        /* Solo el modo proxy aplica timeout explicito (35s
           + AbortController). El fetch directo conserva el
           comportamiento actual (sin timeout). El abort
           cae en el catch de abajo: error + retryAt. */
        const controller =
          CONTENT_BATCH_VIA_PROXY && typeof AbortController === "function"
            ? new AbortController()
            : null;

        const timeoutId = controller
          ? setTimeout(
              () => controller.abort(),
              CONTENT_BATCH_PROXY_TIMEOUT_MS,
            )
          : null;

        try {
          const res = await fetch(
            `${CONTENT_BATCH_URL_PREFIX}?${params}`,
            controller ? { signal: controller.signal } : undefined,
          );

          if (!res.ok) {
            setErrorScope(scopeKey, {
              day: localDay,
              retryAt: Date.now() + RETRY_AFTER,
            });

            return;
          }

          const data = await res.json();

          setScopeContents(scopeKey, {
            version: localDay,
            data: data?.data || {},
            features: GAME_FEATURES_VERSION,
          });

          clearErrorScope(scopeKey);
        } finally {
          if (timeoutId) {
            clearTimeout(timeoutId);
          }
        }
      } catch (err) {
        console.error("[useEnsureLocalDayContent]", err);

        setErrorScope(scopeKey, {
          day: localDay,
          retryAt: Date.now() + RETRY_AFTER,
        });
      } finally {
        loadingRef.current = false;
        setLoadingScope(scopeKey, false);
      }
    };

    load();
  }, [
    hydrated,
    scopeKey,
    context,
    scopeId,
    contentGames,
    scopeContents?.version,
    featuresMatch,
    isLoading,
    errorScope,
    setLoadingScope,
    setScopeContents,
    setErrorScope,
    clearErrorScope,
  ]);
}
