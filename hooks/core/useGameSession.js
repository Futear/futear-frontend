"use client";

import { useEffect, useRef, useCallback, useMemo, useState } from "react";
import { getLocalDayKey } from "@/lib/date/dayKey";

import { useGameFlow } from "./useGameFlow";
import { useGameLogic } from "./useGameLogic";

export function useGameSession({
  flow,
  logic,

  restore: { enabled = true, progress, groupKey, isReady, modesHydrated },

  /*
   * dayKey de la PARTIDA (prop desde GameRuntime):
   *
   * - Se fija solamente después de iniciar correctamente.
   * - Se restaura desde el progreso persistido.
   * - Es null cuando no hay una sesión activa.
   *
   * Vive fuera de este hook porque useGameContents
   * necesita conocerlo antes de crear la sesión.
   */
  sessionDayKey = null,
  onSessionDayChange,

  /*
   * Informa al contenedor si existe una sesión activa.
   *
   * Una inicialización fallida nunca debe activar el hold
   * de contenido del día.
   */
  onSessionActiveChange,
}) {
  const gameFlow = useGameFlow(flow);

  const gameLogic = useGameLogic(logic);

  const endedRef = useRef(false);

  const [endResult, setEndResult] = useState(null);
  const [endState, setEndState] = useState(null);

  const {
    groupKey: persistGroupKey,
    scopeId,
    upsertGameProgress,
  } = logic.persistence;

  /* =========================================================
     BOOTSTRAP
  ========================================================= */

  const bootstrapDoneRef = useRef(false);

  const [bootstrapping, setBootstrapping] = useState(true);

  const pendingRestoreRef = useRef(false);

  /*
   * Callback estable cuando el contenedor no proporciona
   * un manejador de sesión activa.
   */
  const activeSessionChange = useMemo(
    () => onSessionActiveChange ?? (() => {}),
    [onSessionActiveChange],
  );

  /* =========================================================
     RESTORE / BOOTSTRAP

     El estado persistido nunca se considera restaurado
     hasta que gameLogic.start() confirma el éxito.

     Si falla:
       - no se marca una sesión activa;
       - no se congela el contenido;
       - no se inicia el flujo playing;
       - se libera el bootstrap;
       - useGameLogic expone el error al contenedor.
  ========================================================= */

  useEffect(() => {
    if (bootstrapDoneRef.current) {
      return;
    }

    if (!enabled) {
      return;
    }

    if (!isReady) {
      return;
    }

    if (!gameLogic.ready) {
      return;
    }

    if (!modesHydrated) {
      return;
    }

    const todayKey = getLocalDayKey();

    const isTodayProgress = progress?.lastPlayedDay === todayKey;

    /* =====================================================
       RESTORE PLAYING
    ===================================================== */

    if (isTodayProgress && progress?.status === "playing") {
      console.log("RESTORE", progress.gameData);
      console.log("RESTORE SESSION MODE", progress.mode);

      /*
       * Primero intentamos reconstruir la lógica.
       *
       * No modificamos el día, el flujo ni el hold
       * hasta conocer el resultado.
       */
      const restored = gameLogic.start(progress.mode, progress.gameData);

      bootstrapDoneRef.current = true;

      if (!restored) {
        pendingRestoreRef.current = false;

        /*
         * No borramos el progreso persistido.
         *
         * El error puede ser temporal o depender de
         * contenido que aún deba corregirse.
         */
        activeSessionChange(false);

        onSessionDayChange(null);

        gameFlow.showStart();

        setBootstrapping(false);

        return;
      }

      /*
       * El inicio fue válido.
       *
       * Conservamos el día original de la partida
       * y activamos la retención de contenido.
       */
      endedRef.current = false;

      pendingRestoreRef.current = true;

      onSessionDayChange(progress.lastPlayedDay);

      activeSessionChange(true);

      /*
       * El cambio a la pantalla playing se realiza
       * en RESTORE FLOW cuando el estado ya aparece
       * en useGameLogic.
       */
      return;
    }

    /* =====================================================
       RESTORE FINISHED
    ===================================================== */

    if (isTodayProgress && progress?.status === "finished") {
      gameFlow.finishGame();

      bootstrapDoneRef.current = true;

      setBootstrapping(false);

      return;
    }

    /* =====================================================
       NEW SESSION
    ===================================================== */

    gameFlow.showStart();

    bootstrapDoneRef.current = true;

    setBootstrapping(false);
  }, [
    enabled,
    isReady,
    gameLogic.ready,
    modesHydrated,
    progress,
    gameFlow,
    gameLogic,
    onSessionDayChange,
    activeSessionChange,
  ]);

  /* =========================================================
     SAVE PLAYING

     Solo guardamos partidas que realmente están
     en fase playing y contienen un estado válido.
  ========================================================= */

  useEffect(() => {
    if (!gameLogic.isPlaying) {
      return;
    }

    if (gameLogic.state == null) {
      return;
    }

    console.log("SAVE", gameLogic.state);
    console.log("MODE SAVE", {
      gameMode: gameLogic.mode,
    });

    upsertGameProgress({
      groupKey: persistGroupKey,
      scopeId,

      status: "playing",

      mode: gameLogic.mode,

      win: null,

      startedAt: gameLogic.state.startedAt,

      gameData: gameLogic.state,

      /*
       * Una partida iniciada antes de medianoche
       * conserva el día original, aunque se guarde
       * después de las 00:00.
       */
      dayKey: sessionDayKey,
    });
  }, [
    gameLogic.isPlaying,
    gameLogic.state,
    gameLogic.mode,
    persistGroupKey,
    scopeId,
    upsertGameProgress,
    sessionDayKey,
  ]);

  /* =========================================================
     RESTORE FLOW

     El estado se establece de forma asíncrona en React.
     Esperamos a que aparezca la partida restaurada
     antes de cambiar el flujo a playing.
  ========================================================= */

  useEffect(() => {
    if (!pendingRestoreRef.current) {
      return;
    }

    if (!gameLogic.isPlaying) {
      return;
    }

    if (gameLogic.state == null) {
      return;
    }

    pendingRestoreRef.current = false;

    gameFlow.startGame();

    setBootstrapping(false);
  }, [gameLogic.isPlaying, gameLogic.state, gameFlow]);

  /* =========================================================
     FINISH
  ========================================================= */

  useEffect(() => {
    if (!gameLogic.isFinished) {
      return;
    }

    if (endedRef.current) {
      return;
    }

    if (!gameLogic.result) {
      return;
    }

    endedRef.current = true;

    setEndResult(gameLogic.result);

    setEndState(gameLogic.state);

    console.log("FINISH SAVE");
    console.log("GAME MODE", gameLogic.mode);

    upsertGameProgress({
      groupKey: persistGroupKey,

      scopeId,

      status: "finished",

      mode: gameLogic.mode,

      win: gameLogic.result.win,

      gameData: gameLogic.state,

      /*
       * El resultado pertenece al día en que
       * comenzó la partida, no al día actual
       * si terminó después de medianoche.
       */
      dayKey: sessionDayKey,
    });

    gameFlow.finishGame();
  }, [
    gameLogic.isFinished,
    gameLogic.result,
    gameLogic.state,
    gameLogic.mode,
    persistGroupKey,
    scopeId,
    upsertGameProgress,
    gameFlow,
    sessionDayKey,
  ]);

  /* =========================================================
     START

     Contrato:
       true  -> inicio correcto.
       false -> inicialización rechazada.

     El flujo y el hold de contenido se activan
     únicamente después del éxito.
  ========================================================= */

  const start = useCallback(
    (selectedMode, restoredState = null) => {
      /*
       * Primero intentamos crear la partida.
       * gameLogic.start() valida el resultado de setup().
       */
      const started = gameLogic.start(selectedMode, restoredState);

      if (!started) {
        return false;
      }

      endedRef.current = false;

      pendingRestoreRef.current = false;

      setEndResult(null);
      setEndState(null);

      /*
       * Fijamos el día al momento del inicio.
       * Las futuras actualizaciones del estado
       * conservarán esta atribución diaria.
       */
      onSessionDayChange(getLocalDayKey());

      activeSessionChange(true);

      setBootstrapping(false);

      gameFlow.startGame();

      return true;
    },
    [gameLogic, gameFlow, onSessionDayChange, activeSessionChange],
  );

  /* =========================================================
     ABANDON

     Transición controlada al siguiente desafío.

     - Resetea la lógica.
     - Limpia el estado de restauración pendiente.
     - Desactiva la retención del contenido anterior.
     - Regresa a StartScreen.
     - No elimina el progreso persistido.
  ========================================================= */

  const abandon = useCallback(() => {
    endedRef.current = false;

    pendingRestoreRef.current = false;

    setEndResult(null);
    setEndState(null);

    onSessionDayChange(null);

    activeSessionChange(false);

    gameLogic.reset();

    setBootstrapping(false);

    gameFlow.showStart();
  }, [gameLogic, gameFlow, onSessionDayChange, activeSessionChange]);

  /* =========================================================
     PUBLIC API
  ========================================================= */

  return {
    bootstrapping,

    flow: gameFlow,

    game: {
      ...gameLogic,
      start,
    },

    logicError: gameLogic.error,

    endResult,
    endState,

    abandon,
  };
}
