"use client";

import { useEffect, useMemo, useRef } from "react";
import { useGameContentStore } from "@/stores/gameContentStore";
import { gameUsesContent } from "@/lib/gameContent";
import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";
import { useLocalDayKey } from "@/lib/date/useLocalDayKey";

const CONTENT_WORKER_URL =
  "https://content-cache-worker.lucadev-arg.workers.dev";

const RETRY_AFTER = 60 * 60 * 1000;

/*
 * Resolucion de contenido:
 *
 * - Sin preserve: version del scope === dia local actual.
 * - Con preserve (partida activa): se devuelve el contenido
 *   guardado del dia en que arranco la partida, aunque su
 *   version sea de ayer (NUNCA contenido mezclado).
 * - preserve SIN contenido disponible: null (normal: la
 *   partida solo puede estar activa si ya tenia contenido).
 */
function resolveContent(version, data, gameType, { localDay, preserve }) {
  if (!version) {
    return null;
  }

  const normalizedVersion = typeof version === "string"
    ? version.slice(0, 10)
    : null;

  if (normalizedVersion === localDay) {
    return data?.[gameType] ?? null;
  }

  if (preserve) {
    /* Partida activa cruzando medianoche: contenido original. */
    return data?.[gameType] ?? null;
  }

  return null;
}

export function useGameContents({
  gameDefinition,
  context,
  scope,
  games,
  preserve = false,
}) {
  const loadingRef = useRef(false);

  /* =========================================================
     STORE
  ========================================================= */

  const hydrated = useGameContentStore((s) => s.hydrated);

  const setLoadingScope = useGameContentStore((s) => s.setLoadingScope);

  const setScopeContents = useGameContentStore((s) => s.setScopeContents);

  const setErrorScope = useGameContentStore((s) => s.setErrorScope);

  const clearErrorScope = useGameContentStore((s) => s.clearErrorScope);


  /* =========================================================
     CONTENT CONFIG
  ========================================================= */

  const usesContent = gameUsesContent(gameDefinition, context);

  /* =========================================================
     SCOPE
  ========================================================= */

  const scopeKey = context === "global" ? "global" : `${context}:${scope?._id}`;

  const contentScopeId = context === "global" ? null : scope?._id;

  const entityId = context === "global" ? null : scope?.entityId;

  /* =========================================================
     LOCAL DAY
  ========================================================= */

  /*
   * Dia local del usuario sincronizado por el watcher compartido:
   * al cambiar la medianoche local este hook re-evalua el cache
   * del dia y, si corresponde, trae el contenido nuevo.
   */
  const localDay = useLocalDayKey();

  /* =========================================================
     STORE CONTENTS
  ========================================================= */

  const scopeContents = useGameContentStore(
    (s) => s.contentsByScope?.[scopeKey],
  );

  const scopeVersion = scopeContents?.version ?? null;

  const isLoading = useGameContentStore((s) => s.loadingScopes?.[scopeKey]);

  const errorScope = useGameContentStore((s) => s.errorScopes?.[scopeKey]);

  /* =========================================================
     CONTENT GAMES
  ========================================================= */

  const contentGames = useMemo(() => {
    if (!usesContent) {
      return [];
    }

    return games
      .map((game) => {
        if (game.source !== "rotating") {
          return game;
        }

        const resolved = resolveRotatingGame(game.rotationConfig, localDay);

        return resolved?.currentGame || null;
      })
      .filter(Boolean)
      .filter((game) => gameUsesContent(game, context))
      .map((game) => ({
        gameType: game.gameType,
        source: game.content?.source || "manual",
      }));
  }, [games, context, usesContent, localDay]);

  /* =========================================================
     LOAD CONTENTS
  ========================================================= */

  useEffect(() => {
    if (!hydrated) return;
    if (!usesContent) return;
    if (!contentGames.length) return;

    /* -------------------------------------------------------
       Already have today's contents
    ------------------------------------------------------- */

    const currentVersion = scopeVersion;

    if (currentVersion === localDay) {
      return;
    }

    /* -------------------------------------------------------
       Already loading
    ------------------------------------------------------- */

    /* -------------------------------------------------------
       Partida activa: NO re-solicitar contenido a medianoche.

       Si la partida arranco antes de las 00:00 locales y sigue
       en curso, no reemplazamos su contenido original. El
       contenido del dia nuevo se pide apenas termina la partida.
    ------------------------------------------------------- */

    if (preserve && scopeVersion) {
      return;
    }

    if (isLoading || loadingRef.current) {
      return;
    }

    /* -------------------------------------------------------
       Retry protection
    ------------------------------------------------------- */

    if (
      errorScope &&
      errorScope.day === localDay &&
      Date.now() < errorScope.retryAt
    ) {
      return;
    }

    /* -------------------------------------------------------
       Fetch
    ------------------------------------------------------- */

    async function load() {
      loadingRef.current = true;

      try {
        setLoadingScope(scopeKey, true);

        const params = new URLSearchParams({
          context,
          day: localDay,
          games: JSON.stringify(contentGames),
        });

        if (context !== "global" && contentScopeId) {
          params.append("scopeId", String(contentScopeId));
        }

        if (context !== "global" && entityId) {
          params.append("entityId", String(entityId));
        }

        const res = await fetch(
          `${CONTENT_WORKER_URL}/api/game-contents/batch?${params.toString()}`,
        );

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json();

        setScopeContents(scopeKey, {
          version: localDay,
          data: data?.data || {},
        });

        clearErrorScope(scopeKey);
      } catch (err) {
        console.error("[useGameContents]", err);

        setErrorScope(scopeKey, {
          day: localDay,
          retryAt: Date.now() + RETRY_AFTER,
        });
      } finally {
        loadingRef.current = false;
        setLoadingScope(scopeKey, false);
      }
    }

    load();
  }, [
    hydrated,
    usesContent,
    contentGames,
    context,
    contentScopeId,
    entityId,
    scopeKey,
    localDay,
    preserve,
    scopeVersion,
    isLoading,
    errorScope,
    setLoadingScope,
    setScopeContents,
    setErrorScope,
    clearErrorScope,
  ]);

  /* =========================================================
     CURRENT GAME CONTENT

     No usar useMemo aquí: necesitamos leer los contenidos
     actualizados después de que Zustand reciba la respuesta.
  ========================================================= */

  /*
   * Contenido del juego:
   *  - dia vigente: version del store === dayKey local actual.
   *  - partida activa cruzando medianoche (preserve): se
   *    retorna el contenido original aun si su version es del
   *    dia de arranque de la partida (no se mezclan dias).
   */
  const content = resolveContent(
    scopeVersion,
    scopeContents?.data,
    gameDefinition.gameType,
    { localDay, preserve },
  );

  /* =========================================================
     READY
  ========================================================= */

  const ready = !usesContent || !!content;

  return {
    ready,
    content,
  };
}
