"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { getGameLogic } from "@/lib/gameLogicRegistry";

const INITIAL_GAME = {
  phase: "idle",
  state: null,
  context: null,
  result: null,
  mode: null,
};

function normalizeGameError(error) {
  if (error instanceof Error) {
    return error;
  }

  return new Error(
    typeof error === "string" && error.trim()
      ? error
      : "No se pudo inicializar el juego.",
  );
}

export function useGameLogic({
  datasets,
  content,
  mode,
  gameDefinition,
  scope,
}) {
  const [definition, setDefinition] = useState(null);
  const [error, setError] = useState(null);

  const [game, setGame] = useState(() => ({
    ...INITIAL_GAME,
  }));

  const startedRef = useRef(false);

  /* =========================================================
     LOAD GAME LOGIC
  ========================================================= */

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setError(null);

        const logic = await getGameLogic(gameDefinition.logic);

        if (!cancelled) {
          setDefinition(logic);
        }
      } catch (error) {
        console.error("[useGameLogic] Error loading logic:", error);

        if (!cancelled) {
          setDefinition(null);
          setError(normalizeGameError(error));
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [gameDefinition.logic]);

  /* =========================================================
     START

     Contrato abstracto:
       true  -> setup válido, partida inicializada.
       false -> lógica no disponible, setup inválido
                o excepción durante setup.

     No conoce gameType, engine ni motores concretos.
  ========================================================= */

  const start = useCallback(
    (selectedMode = null, restoredState = null) => {
      if (!definition) {
        return false;
      }

      if (startedRef.current) {
        return false;
      }

      startedRef.current = true;

      const resolvedMode = selectedMode || mode;

      console.log("GAME LOGIC START", {
        selectedMode,
        hookMode: mode,
        resolvedMode,
      });

      try {
        const initial = definition.setup({
          datasets,
          content,
          mode: resolvedMode,
          gameDefinition,
          scope,
        });

        /*
         * Contrato existente de los motores:
         *
         * Un setup sin estado válido no puede iniciar
         * una partida.
         *
         * Rechazamos null y undefined, sin asumir
         * que el estado deba ser un objeto.
         */
        if (initial?.state == null) {
          throw new Error(
            "No se pudo iniciar el juego con los datos disponibles.",
          );
        }

        /*
         * El setup se ejecuta también al restaurar.
         * Esto permite validar el contenido y reconstruir
         * el contexto requerido por el motor.
         *
         * El estado persistido tiene prioridad cuando existe.
         */
        const nextState = restoredState ?? initial.state;

        console.log("RESTORED", restoredState);

        setError(null);

        setGame({
          phase: "playing",
          state: nextState,
          context: initial.context ?? {},
          result: null,
          mode: resolvedMode,
        });

        return true;
      } catch (error) {
        /*
         * Una inicialización fallida NO debe:
         *
         * - iniciar el juego;
         * - bloquear intentos posteriores;
         * - crear un estado playing inválido.
         */
        startedRef.current = false;

        const normalizedError = normalizeGameError(error);

        console.error(
          "[useGameLogic] Error initializing game:",
          normalizedError,
        );

        setError(normalizedError);

        return false;
      }
    },
    [definition, datasets, content, mode, gameDefinition, scope],
  );

  /* =========================================================
     DISPATCH
  ========================================================= */

  const dispatch = useCallback(
    (action) => {
      console.log("ACTION", action?.type);

      if (!definition) {
        return null;
      }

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
            state: result.result?.gameData ?? prev.state,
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

  /* =========================================================
     DEBUG
  ========================================================= */

  useEffect(() => {
    console.log("PHASE", game.phase);
    console.log("STATE", game.state);
  }, [game]);

  /* =========================================================
     RESET
  ========================================================= */

  const reset = useCallback(() => {
    startedRef.current = false;

    setError(null);

    setGame({
      ...INITIAL_GAME,
    });
  }, []);

  /* =========================================================
     PUBLIC API
  ========================================================= */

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
