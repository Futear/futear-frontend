"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import { getLocalDayKey } from "@/lib/date/dayKey";

import { useGameFlow } from "./useGameFlow";
import { useGameLogic } from "./useGameLogic";

export function useGameSession({
  flow,
  logic,

  restore: { enabled = true, progress, groupKey, isReady, modesHydrated },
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
    });
  }, [
    gameLogic.isPlaying,
    gameLogic.state,
    gameLogic.mode,
    persistGroupKey,
    scopeId,
    upsertGameProgress,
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
  ]);

  /* ================= START ================= */

  const start = useCallback(
    (selectedMode, restoredState = null) => {
      endedRef.current = false;

      setBootstrapping(false);

      gameFlow.startGame();

      gameLogic.start(selectedMode, restoredState);
    },
    [gameLogic, gameFlow],
  );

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
  };
}
