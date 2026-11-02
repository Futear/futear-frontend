"use client";

import { useState, useMemo, useEffect } from "react";

export function useGameModes(gameDefinition) {
  const enabledModes = useMemo(() => {
    return gameDefinition?.modes?.filter((m) => m.enabled) || [];
  }, [gameDefinition]);

  const defaultMode = enabledModes[0] || null;

  const [selectedMode, setSelectedMode] = useState(null);
  const [hydrated, setHydrated] = useState(false);

  /* =========================
     INITIALIZE
  ========================= */

  useEffect(() => {
    if (!enabledModes.length) return;

    setSelectedMode((prev) => prev ?? defaultMode?.key ?? null);
    setHydrated(true);
  }, [enabledModes, defaultMode]);

  useEffect(() => {
    console.log("SELECTED MODE", selectedMode);
  }, [selectedMode]);

  /* =========================
     API
  ========================= */

  return {
    selectedMode,
    setMode: setSelectedMode,
    modesHydrated: hydrated,
  };
}
