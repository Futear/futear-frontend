"use client";

import { useState, useMemo, useEffect } from "react";
import { getLocalDayKey } from "@/lib/date/dayKey";

/**
 * UI Flow Controller
 *
 * Responsabilidades:
 * - Controlar pantallas (start / playing / end)
 * - Solo cambia por eventos de sesión
 */

export function useGameFlow({ gameDefinition, progress }) {
  const [screen, setScreen] = useState("loading");

  const today = getLocalDayKey();

  /* =============================
     RULES
  ============================= */

  const allowDaily = gameDefinition?.flags?.allowDaily;

  const alreadyPlayedToday = useMemo(() => {
    if (!allowDaily) return false;

    return progress?.lastPlayedDay === today;
  }, [progress, allowDaily, today]);

  const canPlayToday = !allowDaily || !alreadyPlayedToday;

  /* =============================
     ACTIONS
  ============================= */

  function startGame() {
    console.log("FLOW -> playing");
    setScreen("playing");
  }

  function finishGame() {
    console.log("FLOW -> end");
    setScreen("end");
  }

  function showStart() {
    console.log("FLOW -> start");
    setScreen("start");
  }

  function goToStart() {
    showStart();
  }

  return {
    screen,

    canPlayToday,

    startGame,
    finishGame,

    showStart,
    goToStart,
  };
}
