"use client";

import { useEffect, useState } from "react";

import { GameCard } from "./GameCard";

import { useLocalDayKey } from "@/lib/date/useLocalDayKey";

import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";

export function RotatingGameCard(props) {
  const [mounted, setMounted] = useState(false);

  /*
   * La Home determina el juego del día usando la fecha LOCAL
   * del usuario, sincronizada por el watcher compartido
   * (los juegos se renuevan a las 00:00 locales sin recargar).
   */
  const dayKey = useLocalDayKey();

  /* =======================================================
     CLIENT MOUNT
  ======================================================= */

  useEffect(() => {
    setMounted(true);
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
