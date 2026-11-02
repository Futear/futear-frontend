"use client";

import { useEffect, useMemo, useRef } from "react";
import { useGameContentStore } from "@/stores/gameContentStore";
import { gameUsesContent } from "@/lib/gameContent";
import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";
import { getLocalDayKey } from "@/lib/date/dayKey";

const CONTENT_WORKER_URL =
  "https://content-cache-worker.lucadev-arg.workers.dev";

const RETRY_AFTER = 60 * 60 * 1000;

export function useGameContents({ gameDefinition, context, scope, games }) {
  const loadingRef = useRef(false);

  /* =========================================================
     STORE
  ========================================================= */

  const hydrated = useGameContentStore((s) => s.hydrated);

  const setLoadingScope = useGameContentStore((s) => s.setLoadingScope);

  const setScopeContents = useGameContentStore((s) => s.setScopeContents);

  const setErrorScope = useGameContentStore((s) => s.setErrorScope);

  const clearErrorScope = useGameContentStore((s) => s.clearErrorScope);

  const getContentForGame = useGameContentStore((s) => s.getContentForGame);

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

  const localDay = getLocalDayKey();

  /* =========================================================
     STORE CONTENTS
  ========================================================= */

  const scopeContents = useGameContentStore(
    (s) => s.contentsByScope?.[scopeKey],
  );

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

    const currentVersion =
      typeof scopeContents?.version === "string"
        ? scopeContents.version.slice(0, 10)
        : null;

    if (currentVersion === localDay) {
      return;
    }

    /* -------------------------------------------------------
       Already loading
    ------------------------------------------------------- */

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
    scopeContents?.version,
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

  const content = !usesContent
    ? null
    : getContentForGame(scopeKey, gameDefinition.gameType);

  /* =========================================================
     READY
  ========================================================= */

  const ready = !usesContent || !!content;

  return {
    ready,
    content,
  };
}
