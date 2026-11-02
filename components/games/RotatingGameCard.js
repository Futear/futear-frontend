"use client";

import { useEffect, useState } from "react";

import { GameCard } from "./GameCard";

import { getLocalDayKey } from "@/lib/date/dayKey";

import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";

export function RotatingGameCard(props) {
  const [mounted, setMounted] = useState(false);

  const [dayKey, setDayKey] = useState(null);

  /* =======================================================
     CLIENT MOUNT
  ======================================================= */

  useEffect(() => {
    setMounted(true);

    /*
     * La Home determina el juego del día
     * usando la fecha LOCAL del usuario.
     */

    setDayKey(getLocalDayKey());
  }, []);

  /* =======================================================
     HYDRATION PLACEHOLDER
  ======================================================= */

  if (!mounted || !dayKey) {
    return (
      <div
        className="
          aspect-square
          rounded-2xl
          animate-pulse
          bg-white/5
        "
      />
    );
  }

  /* =======================================================
     RESOLVE
  ======================================================= */

  const resolved = resolveRotatingGame(props.game.rotationConfig, dayKey);

  if (!resolved) {
    return null;
  }

  /* =======================================================
     CARD
  ======================================================= */

  return (
    <GameCard
      {...props}
      game={{
        ...resolved.currentGame,

        source: "rotating",

        groupKey: props.game.groupKey,

        scopeSlug: props.game.scopeSlug,

        rotationMeta: {
          todayGameType: resolved.todayGameType,

          tomorrowGame: resolved.tomorrowGame,

          tomorrowGameType: resolved.tomorrowGameType,

          rotationIndex: resolved.rotationIndex,
        },
      }}
    />
  );
}
