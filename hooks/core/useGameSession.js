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
   * - fijado en start()/restore via onSessionDayChange,
   * - null cuando no hay sesion activa (o se abandono).
   * Vive FUERA del hook porque useGameContents necesita el
   * preserve antes de crear la sesion (orden de hooks).
   */
  sessionDayKey = null,
  onSessionDayChange,

  /*
   * Aviso al CONTENEDOR (GameContainer) para sostener el hold
   * de sesion desde el arranque/restauracion: start() y restore
   * marcan activo; abandon() lo desactiva. Estado de mount, no
   * persiste tras navegar.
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

  // 👇 NUEVO
  const bootstrapDoneRef = useRef(false);
  const [bootstrapping, setBootstrapping] = useState(true);

  const pendingRestoreRef = useRef(false);

  /* Estable entre renders (requisito de las deps de effects). */
  const activeSessionChange = useMemo(
    () => onSessionActiveChange ?? (() => {}),
    [onSessionActiveChange],
  );

  /* ================= RESTORE ================= */
  /* ================= BOOTSTRAP ================= */

  useEffect(() => {
    if (bootstrapDoneRef.current) return;

    if (!enabled) return;
    if (!isReady) return;
    if (!gameLogic.ready) return;
    if (!modesHydrated) return;

    const isTodayProgress = progress?.lastPlayedDay === getLocalDayKey();

    if (isTodayProgress && progress?.status === "playing") {
      console.log("RESTORE", progress.gameData);

      pendingRestoreRef.current = true;

      console.log("RESTORE SESSION MODE", progress.mode);

      /*
       * Partida restaura a del dia de hoy: conserva el dayKey
       * con el que fue iniciada (igual a lastPlayedDay).
       */
      onSessionDayChange(progress?.lastPlayedDay || getLocalDayKey());

      activeSessionChange(true);

      gameLogic.start(progress.mode, progress.gameData);

      bootstrapDoneRef.current = true;

      return;
    }

    if (isTodayProgress && progress?.status === "finished") {
      gameFlow.finishGame();

      bootstrapDoneRef.current = true;
      setBootstrapping(false);

      return;
    }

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

  /* ================= SAVE PLAYING ================= */

  useEffect(() => {
    if (!gameLogic.isPlaying) return;
    if (!gameLogic.state) return;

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
       * Atribucion diaria: un write a las 00:02 de una partida
       * iniciada a las 23:58 se guarda con el dayKey original.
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

  /* ================= RESTORE FLOW ================= */

  useEffect(() => {
    if (!pendingRestoreRef.current) return;
    if (!gameLogic.isPlaying) return;
    if (!gameLogic.state) return;

    pendingRestoreRef.current = false;

    gameFlow.startGame();

    setBootstrapping(false);
  }, [gameLogic.isPlaying, gameLogic.state, gameFlow]);

  /* ================= FINISH ================= */

  useEffect(() => {
    if (!gameLogic.isFinished) return;

    if (endedRef.current) return;

    if (!gameLogic.result) return;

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
       * El resultado de una partida anterior NO se atribuye al
       * dia nuevo: vale el dayKey del dia en que arranco.
       */
      dayKey: sessionDayKey,
    });

    gameFlow.finishGame();
  }, [
    gameLogic.isFinished,
    gameLogic.result,
    gameLogic.state,
    persistGroupKey,
    scopeId,
    upsertGameProgress,
    gameFlow,
    sessionDayKey,
  ]);

  /* ================= START ================= */

  const start = useCallback(
    (selectedMode, restoredState = null) => {
      endedRef.current = false;

      /*
       * El dayKey de la partida queda fijo en el momento del
       * arranque (00:00 locales se detecta aparte).
       */
      onSessionDayChange(getLocalDayKey());

      activeSessionChange(true);

      setBootstrapping(false);

      gameFlow.startGame();

      gameLogic.start(selectedMode, restoredState);
    },
    [gameLogic, gameFlow, onSessionDayChange, activeSessionChange],
  );

  /* ================= ABANDON ================= */

  /*
   * Transicion controlada al desafio nuevo (banner "Jugar el
   * nuevo desafio" u abandono del usuario):
   *
   * - limpia el estado del juego y la bandera de restore,
   * - nulifica el dayKey de sesion ( preserve=false ->
   *   useGameContents puede pedir el contenido del dia nuevo),
   * - vuelve al StartScreen conservando el progreso local del
   *   dia anterior tal como quedo (sin mezclar fechas).
   */
  const abandon = useCallback(() => {
    endedRef.current = false;
    pendingRestoreRef.current = false;

    onSessionDayChange(null);

    activeSessionChange(false);

    gameLogic.reset();

    setBootstrapping(false);

    gameFlow.showStart();
  }, [gameLogic, gameFlow, onSessionDayChange, activeSessionChange]);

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
