"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { getGameLogic } from "@/lib/gameLogicRegistry";

export function useGameLogic({
  datasets,
  content,
  mode,
  gameDefinition,
  scope,
}) {
  const [definition, setDefinition] = useState(null);
  const [error, setError] = useState(null);
  const [game, setGame] = useState({
    phase: "idle",
    state: null,
    context: null,
    result: null,
    mode: null,
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setError(null);

        const logic = await getGameLogic(gameDefinition.logic);

        if (!cancelled) {
          setDefinition(logic);
        }
      } catch (e) {
        console.error(e);

        if (!cancelled) {
          setError(e);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [gameDefinition.logic]);

  const startedRef = useRef(false);

  /* ================= START ================= */

  const start = useCallback(
    (selectedMode = null, restoredState = null) => {
      if (!definition) return;

      if (startedRef.current) {
        return;
      }

      startedRef.current = true;

      const resolvedMode = selectedMode || mode;

      console.log("GAME LOGIC START", {
        selectedMode,
        hookMode: mode,
        resolvedMode,
      });

      const initial = definition.setup({
        datasets,
        content,
        mode: resolvedMode,
        gameDefinition,
        scope,
      });

      console.log("RESTORED", restoredState);

      setGame({
        phase: "playing",

        state: restoredState ?? initial.state,

        context: initial.context || {},

        result: null,

        mode: resolvedMode,
      });
    },
    [definition, datasets, content, mode, gameDefinition, scope],
  );

  /* ================= DISPATCH ================= */

  const dispatch = useCallback(
    (action) => {
      console.log("ACTION", action.type);
      if (!definition) return null;

      let actionResult = null;
      setGame((prev) => {
        if (prev.phase !== "playing") {
          return prev;
        }

        const result = definition.resolver({
          state: prev.state,
          context: prev.context,
          action,
          datasets,
          content,
          mode: prev.mode,
        });

        actionResult = result;

        if (!result) {
          return prev;
        }

        if (result.phase === "END") {
          return {
            ...prev,
            phase: "end",
            state: result.result?.gameData || prev.state,
            result: result.result,
          };
        }

        return {
          ...prev,
          state: result.state ?? prev.state,
          context: result.context ?? prev.context,
        };
      });

      return actionResult;
    },
    [definition, datasets, content],
  );

  useEffect(() => {
    console.log("PHASE", game.phase);
    console.log("STATE", game.state);
  }, [game]);

  /* ================= RESET ================= */

  const reset = useCallback(() => {
    startedRef.current = false;

    setGame({
      phase: "idle",
      state: null,
      context: null,
      result: null,
      mode: null,
    });
  }, []);

  return {
    ready: !!definition,
    error,

    game,

    phase: game.phase,
    state: game.state,
    context: game.context,
    result: game.result,
    mode: game.mode,

    isPlaying: game.phase === "playing",
    isFinished: game.phase === "end",

    start,
    dispatch,
    reset,
  };
}
