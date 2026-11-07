"use client";

import Link from "next/link";
import { Flame, Star, Calendar } from "lucide-react";
import { useGameProgressStore } from "@/stores/gameProgressStore";
import { GameVisual } from "@/components/games/GameVisual";
import { useEffect, useState } from "react";
import { getYesterdayKey } from "@/lib/date/dayKey";
import { useLocalDayKey } from "@/lib/date/useLocalDayKey";

export function GameCard({ game, index, scope, scopeSlug }) {
  /*
   * HIDRATACION (SSR) SIN PERJUDICIAR SEO:
   *
   * El servidor RENDERIZA la card completa (nombre, enlace,
   * imagen, descripcion): solo se difieren los datos que
   * dependen del dia local o del progreso del navegador:
   *
   *  - mounted=false (server + primer render cliente): el
   *    progreso se trata como null y el dayKey como null.
   *    Primer render IDENTICO a SSR -> cero mismatch.
   *  - tras el mount, se adoptan el dia local y el progreso.
   */
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const liveProgress = useGameProgressStore(
    (state) => state.progress[game.groupKey],
  );

  const isEven = index % 2 === 0;

  /*
   * Dia local del usuario sincronizado por el watcher compartido:
   * la Home refleja el cambio de dia a la medianoche local sin recargar.
   */
  const watchedToday = useLocalDayKey();

  /* Datos diferibles: null durante el primer render (SSR-safe). */
  const progress = mounted ? liveProgress : null;

  const today = mounted ? watchedToday : null;

  const yesterday = today ? getYesterdayKey(today) : null;

  const playedToday = Boolean(today && progress?.lastPlayedDay === today);

  const isPlaying = playedToday && progress?.status === "playing";

  const didWinToday =
    playedToday && progress?.status === "finished" && progress?.win === true;

  const didLoseToday =
    playedToday && progress?.status === "finished" && progress?.win === false;

  const isDisabled = didLoseToday;

  const streak = progress?.currentStreak ?? 0;
  const bestScore = progress?.bestScore ?? 0;

  /*
    La racha solo es válida si el último
    juego fue hoy o ayer.

    Si jugó antes de ayer o más antiguo,
    la racha visual desaparece.
  */
  const streakIsValid =
    progress?.lastPlayedDay === today || progress?.lastPlayedDay === yesterday;

  const hasStreak = streak > 0 && streakIsValid;

  const hasScore = !hasStreak && bestScore > 0;

  const baseBgDefault = isEven
    ? "var(--home-card-bg)"
    : "var(--home-card-bg-2)";

  const baseBorderDefault = isEven
    ? "var(--home-card-border)"
    : "var(--home-card-border-2)";

  const statBg = isDisabled
    ? "rgba(255,255,255,0.08)"
    : isEven
      ? "var(--home-stat-bg)"
      : "var(--home-stat-bg-2)";

  const statText = isDisabled
    ? "rgba(255,255,255,0.45)"
    : "var(--home-stat-text)";

  const textColor = isDisabled
    ? "rgba(255,255,255,0.2)"
    : "var(--home-card-text)";

  const backgroundColor = didLoseToday ? "rgba(30,30,30,.7)" : baseBgDefault;

  let borderColor = "transparent";
  let boxShadow = "none";

  if (didWinToday) {
    borderColor = baseBorderDefault;

    boxShadow = `0 0 0 0.25px ${baseBorderDefault}, 0 0 0 4px ${baseBgDefault}`;
  } else if (didLoseToday) {
    borderColor = "#fff3";
  } else if (isPlaying) {
    borderColor = baseBorderDefault;

    boxShadow = `0 0 0 0.5px ${baseBorderDefault}`;
  }

  const flameFill = didWinToday ? "currentColor" : "none";

  const isRotating = game.source === "rotating";

  const tomorrowGame = game.rotationMeta?.tomorrowGame;

  const href = scopeSlug
    ? `/${scopeSlug}/${game.gameType}`
    : `/games/${game.gameType}`;

  return (
    <div className="relative">
      <Link
        href={href}
        prefetch={false}
        className="
          relative group aspect-square
          rounded-xl xs:rounded-2xl
          p-3 xs:p-5
          flex flex-col justify-between
          transition-all duration-200
          hover:-translate-y-0.5
        "
        style={{
          backgroundColor,
          border: `4px solid ${borderColor}`,
          boxShadow,
        }}
      >
        {(hasStreak || hasScore) && (
          <div
            className="
              absolute
              top-0.5 right-0.5
              xs:top-3 xs:right-3
              flex items-center gap-1 xs:gap-2
              rounded-full
              px-1.5 py-0.5 xs:py-1
              xs:px-3
              text-[10px] xs:text-xs
              font-medium
            "
            style={{
              backgroundColor: statBg,
              color: statText,
            }}
          >
            {hasStreak && (
              <div className="flex items-center gap-1">
                <Flame
                  size={12}
                  className="xs:w-[14px] xs:h-[14px]"
                  fill={flameFill}
                  color={isDisabled ? "rgba(255,255,255,.45)" : undefined}
                />

                {streak}
              </div>
            )}

            {hasScore && (
              <div className="flex items-center gap-1">
                <Star
                  size={12}
                  className="xs:w-[14px] xs:h-[14px]"
                  fill={isDisabled ? "rgba(255,255,255,.15)" : "none"}
                  color={isDisabled ? "rgba(255,255,255,.45)" : undefined}
                />

                {bestScore}
              </div>
            )}
          </div>
        )}

        <div className="flex-1 flex items-center justify-center">
          <GameVisual
            visual={game.presentation?.visual}
            scope={scope}
            disabled={isDisabled}
          />
        </div>

        <p
          className="
            mt-2 xs:mt-3
            text-[12px] xs:text-sm
            font-semibold
            text-center
            leading-tight
          "
          style={{
            color: textColor,
          }}
        >
          {game.presentation.title}
        </p>

        {isRotating && tomorrowGame && (
          <div
            className="
              absolute
              -top-3
              -left-3
              z-10

              flex
              items-center

              h-8
              xs:h-9

              rounded-full
              overflow-hidden

              backdrop-blur-md
              shadow-lg

              pointer-events-none
            "
            style={{
              backgroundColor: statBg,
              color: statText,
              border: `2px solid ${baseBorderDefault}`,
            }}
          >
            <div
              className="
                h-full
                aspect-square
                flex
                items-center
                justify-center
                shrink-0
              "
            >
              <Calendar className="w-3.5 h-3.5 xs:w-4 xs:h-4" />
            </div>

            <div
              className="
                grid

                transition-[grid-template-columns]
                duration-300

                grid-cols-[0fr]
                group-hover:grid-cols-[1fr]
              "
            >
              <div
                className="
                  overflow-hidden
                  whitespace-nowrap
                "
              >
                <span
                  className="
                    block
                    pr-3
                    text-xs
                    xs:text-sm
                    opacity-0
                    group-hover:opacity-100
                    transition-opacity
                    duration-200
                  "
                >
                  Mañana{" "}
                  <span className="font-semibold">
                    {tomorrowGame.presentation.title}
                  </span>
                </span>
              </div>
            </div>
          </div>
        )}
      </Link>
    </div>
  );
}
