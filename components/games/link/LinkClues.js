"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/* =========================================================
   HELPERS
========================================================= */

function getPlayerId(player) {
  return player?._id || player?.id || null;
}

function getPlayerName(player) {
  return player?.shortName || player?.name || player?.fullName || "Jugador";
}

function getPlayerImage(player) {
  return (
    player?.profileImage ||
    player?.image ||
    player?.photo ||
    player?.imageUrl ||
    player?.profileImageUrl ||
    null
  );
}

/* =========================================================
   PLAYER TOOLTIP
========================================================= */

function PlayerTooltip({ name, children }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>

      <TooltipContent
        side="top"
        sideOffset={6}
        className={[
          "bg-[var(--navbar-tooltip-bg)]",
          "text-[var(--navbar-tooltip-text)]",
          "rounded-xl",
          "px-3 py-2",
          "shadow-2xl",
          "text-center",
          "z-50",
          "border-0",
          "ring-0",
        ].join(" ")}
      >
        <span className="font-semibold text-sm">{name}</span>
      </TooltipContent>
    </Tooltip>
  );
}

/* =========================================================
   HIDDEN / TARGET PLAYER CARD
========================================================= */

/**
 * Jugador objetivo.
 *
 * Cuando todavía está oculto:
 * - No tiene círculo alrededor del "?"
 * - No usa secondary como fondo del signo
 * - El "?" utiliza exactamente el mismo color que el
 *   contenido de las pistas.
 *
 * Cuando se revela:
 * - Se muestra la tarjeta normal del jugador.
 */

function HiddenPlayerCard({ player = null }) {
  /* =======================================================
     HIDDEN
  ======================================================= */

  if (!player) {
    return (
      <div
        className={[
          "relative",
          "w-full",
          "max-w-[240px]",
          "aspect-square",
          "overflow-hidden",
          "rounded-2xl",
          "bg-[var(--panel-card-bg)]",
          "border-2",
          "border-[color:color-mix(in_srgb,var(--panel-title)_12%,transparent)]",
          "shadow-lg",
          "flex",
          "items-center",
          "justify-center",
        ].join(" ")}
      >
        <span
          className={[
            "font-black",
            "text-5xl sm:text-6xl",
            "leading-none",
            "text-[var(--panel-text)]",
            "select-none",
          ].join(" ")}
        >
          ?
        </span>
      </div>
    );
  }

  /* =======================================================
     REVEALED
  ======================================================= */

  const name = getPlayerName(player);
  const image = getPlayerImage(player);

  return (
    <PlayerTooltip name={name}>
      <div
        className={[
          "relative",
          "w-full",
          "max-w-[240px]",
          "aspect-square",
          "overflow-hidden",
          "rounded-2xl",
          "bg-[var(--secondary)]",
          "border-2",
          "border-[var(--secondary)]",
          "shadow-lg",
        ].join(" ")}
      >
        {image ? (
          <img
            src={image}
            alt={name}
            className="absolute inset-0 w-full h-full object-cover"
            loading="eager"
            decoding="async"
          />
        ) : (
          <div
            className={[
              "absolute inset-0",
              "flex items-center justify-center",
              "font-black",
              "text-3xl sm:text-4xl",
              "text-[var(--secondary-foreground)]",
            ].join(" ")}
          >
            {name.slice(0, 2).toUpperCase()}
          </div>
        )}

        <div className="absolute inset-0 bg-black/10 pointer-events-none" />
      </div>
    </PlayerTooltip>
  );
}

/* =========================================================
   CLUE CARD
========================================================= */

/**
 * Cada pista tiene dos estados:
 *
 * 1. Oculta:
 *    - Card vacía
 *    - "?"
 *    - Sin círculo
 *
 * 2. Revelada:
 *    - Imagen del jugador
 *    - Tooltip con nombre
 */

function ClueCard({ player, revealed }) {
  /* =======================================================
     HIDDEN CLUE
  ======================================================= */

  if (!revealed || !player) {
    return (
      <div
        className={[
          "relative",
          "w-full",
          "aspect-square",
          "rounded-xl sm:rounded-2xl",
          "bg-[var(--panel-card-bg)]",
          "border-2",
          "border-[color:color-mix(in_srgb,var(--panel-title)_10%,transparent)]",
          "flex items-center justify-center",
          "text-[var(--panel-text)]",
          "font-black",
          "text-2xl sm:text-3xl",
          "shadow-sm",
          "select-none",
        ].join(" ")}
      >
        ?
      </div>
    );
  }

  /* =======================================================
     REVEALED CLUE
  ======================================================= */

  const name = getPlayerName(player);
  const image = getPlayerImage(player);
  const id = getPlayerId(player);

  const card = (
    <div
      key={String(id || name)}
      className={[
        "relative",
        "w-full",
        "aspect-square",
        "overflow-hidden",
        "rounded-xl sm:rounded-2xl",
        "bg-[var(--secondary)]",
        "border-2",
        "border-[var(--secondary)]",
        "shadow-md",
        "transition-all duration-200",
        "hover:scale-[1.03]",
        "hover:shadow-lg",
      ].join(" ")}
    >
      {image ? (
        <img
          src={image}
          alt={name}
          className="absolute inset-0 w-full h-full object-cover"
          loading="eager"
          decoding="async"
        />
      ) : (
        <div
          className={[
            "absolute inset-0",
            "flex items-center justify-center",
            "font-black",
            "text-lg sm:text-xl",
            "text-[var(--secondary-foreground)]",
          ].join(" ")}
        >
          {name.slice(0, 2).toUpperCase()}
        </div>
      )}

      <div className="absolute inset-0 bg-black/10 pointer-events-none" />
    </div>
  );

  return <PlayerTooltip name={name}>{card}</PlayerTooltip>;
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function LinkClues({
  players = [],
  revealedCount = 1,
  revealedPlayer = null,
}) {
  const safeCount = Math.min(5, Math.max(0, Number(revealedCount) || 0));

  return (
    <TooltipProvider delayDuration={0}>
      <div
        className={[
          "w-full",
          "max-w-[440px]",
          "flex",
          "flex-col",
          "items-center",
        ].join(" ")}
      >
        {/* =================================================
            TARGET PLAYER
        ================================================= */}

        <div className="w-full flex justify-center">
          <HiddenPlayerCard player={revealedPlayer} />
        </div>

        {/* =================================================
            CLUES
        ================================================= */}

        <div className="w-full mt-4">
          <div
            className={[
              "text-center",
              "text-xs sm:text-sm",
              "font-semibold",
              "text-[var(--text)]",
              "mb-2",
            ].join(" ")}
          >
            Pistas
          </div>

          <div
            className={[
              "w-full",
              "flex",
              "flex-row",
              "items-center",
              "justify-center",
              "gap-2 sm:gap-2.5",
            ].join(" ")}
          >
            {[0, 1, 2, 3, 4].map((index) => (
              <div
                key={index}
                className={[
                  "flex-1",
                  "min-w-0",
                  "max-w-[76px] sm:max-w-[86px]",
                ].join(" ")}
              >
                <ClueCard
                  player={players[index]}
                  revealed={index < safeCount}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
