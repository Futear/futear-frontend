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

function getEntityName(entity) {
  return (
    entity?.shortName ||
    entity?.name ||
    entity?.fullName ||
    entity?.title ||
    "Entidad"
  );
}

/* =========================================================
TOOLTIP
========================================================= */

function EntityTooltip({ name, children }) {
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
CLUE VALUE
========================================================= */

function getClueValue(clue) {
  if (!clue) {
    return "?";
  }

  if (
    clue.type === "competition" ||
    clue.type === "stage" ||
    clue.type === "venue"
  ) {
    return clue.value || clue.title || "?";
  }

  if (clue.type === "date") {
    const date = new Date(`${clue.value}T00:00:00`);

    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString("es-AR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }

    return clue.value;
  }

  return "?";
}

/* =========================================================
PLAYER
========================================================= */

function PlayerClue({ clue }) {
  const entity = clue?.entity;

  const name = getEntityName(entity);

  const image = getPlayerImage(entity);

  return (
    <EntityTooltip name={name}>
      <div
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
        ].join(" ")}
      >
        {image ? (
          <img
            src={image}
            alt={name}
            className={[
              "absolute inset-0",
              "w-full h-full",
              "object-cover",
            ].join(" ")}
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
              "text-center",
              "px-1",
            ].join(" ")}
          >
            {name
              .split(" ")
              .slice(0, 2)
              .map((part) => part[0])
              .join("")
              .toUpperCase()}
          </div>
        )}

        <div className="absolute inset-0 bg-black/10" />
      </div>
    </EntityTooltip>
  );
}

/* =========================================================
GENERIC
========================================================= */

function GenericClue({ clue }) {
  const value = getClueValue(clue);

  return (
    <EntityTooltip name={clue?.title || value}>
      <div
        className={[
          "relative",
          "w-full",
          "aspect-square",
          "rounded-xl sm:rounded-2xl",
          "bg-[var(--panel-card-bg)]",
          "border-2",
          "border-[color:color-mix(in_srgb,var(--panel-title)_10%,transparent)]",
          "flex",
          "items-center",
          "justify-center",
          "text-[var(--panel-title)]",
          "font-black",
          "text-xs sm:text-sm",
          "text-center",
          "px-2",
          "shadow-md",
        ].join(" ")}
      >
        <span>{value}</span>
      </div>
    </EntityTooltip>
  );
}

/* =========================================================
HIDDEN
========================================================= */

function HiddenClue() {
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
        "flex",
        "items-center",
        "justify-center",
        "shadow-sm",
        "select-none",
      ].join(" ")}
    >
      <span
        className={[
          "font-black",
          "text-2xl sm:text-3xl",
          "leading-none",
          "text-[var(--panel-text)]",
        ].join(" ")}
      >
        ?
      </span>
    </div>
  );
}

/* =========================================================
SINGLE
========================================================= */

function MatchClueCard({ clue, revealed }) {
  if (!revealed || !clue) {
    return <HiddenClue />;
  }

  if (clue.type === "player" || clue.type === "scorer") {
    return <PlayerClue clue={clue} />;
  }

  return <GenericClue clue={clue} />;
}

/* =========================================================
MAIN
========================================================= */

export default function MatchClues({ clues = [], revealedCount = 1 }) {
  const safeClues = Array.isArray(clues) ? clues.slice(0, 5) : [];

  const safeCount = Math.min(
    safeClues.length,
    Math.max(0, Number(revealedCount) || 0),
  );

  return (
    <TooltipProvider delayDuration={0}>
      <div className={["w-full", "flex", "flex-col", "items-center"].join(" ")}>
        <div className="w-full mb-2">
          <div
            className={[
              "text-center",
              "text-xs sm:text-sm",
              "font-semibold",
              "text-[var(--panel-text)]",
            ].join(" ")}
          >
            Pistas
          </div>
        </div>

        <div
          className={["w-full", "grid", "grid-cols-5", "gap-2 sm:gap-2.5"].join(
            " ",
          )}
        >
          {safeClues.map((clue, index) => (
            <MatchClueCard
              key={clue?.id || index}
              clue={clue}
              revealed={index < safeCount}
            />
          ))}
        </div>
      </div>
    </TooltipProvider>
  );
}
