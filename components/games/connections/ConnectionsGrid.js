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
    null
  );
}

function getGroupColor(group) {
  return group?.color || "var(--primary)";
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
   PLAYER CARD
========================================================= */

function PlayerCard({
  player,
  selected = false,
  solved = false,
  compact = false,
  onClick,
  disabled = false,
}) {
  const image = getPlayerImage(player);
  const name = getPlayerName(player);

  const cardClasses = [
    "group relative",
    "aspect-square",
    "rounded-xl sm:rounded-2xl",
    "overflow-hidden",
    "box-border",
    "transition-all duration-200 ease-out",
    "focus:outline-none",
    "focus-visible:ring-2",
    "focus-visible:ring-[var(--primary)]",
    "focus-visible:ring-offset-2",
    "focus-visible:ring-offset-[var(--background)]",
  ];

  if (selected) {
    cardClasses.push(
      "bg-[var(--primary)]",
      "border-[4px]",
      "border-[var(--primary)]",
      "shadow-[0_0_0_1px_var(--primary),0_6px_18px_color-mix(in_srgb,var(--primary)_25%,transparent)]",
      "scale-[0.985]",
      "z-10",
    );
  } else {
    cardClasses.push(
      "bg-[var(--secondary)]",
      "border-[3px]",
      "border-[var(--secondary)]",
      "shadow-md",
      "hover:shadow-lg",
      "hover:scale-[1.01]",
    );
  }

  const imageClasses = [
    "absolute inset-0",
    "w-full h-full",
    "object-cover",
    "transition-transform duration-300 ease-out",
    !compact && "group-hover:scale-[1.025]",
    selected && "scale-[1.02]",
  ]
    .filter(Boolean)
    .join(" ");

  const content = (
    <div className={cardClasses.join(" ")}>
      {/* PLAYER IMAGE */}

      {image ? (
        <img
          src={image}
          alt={name}
          className={imageClasses}
          loading="eager"
          decoding="async"
        />
      ) : (
        <div
          className={[
            "absolute inset-0",
            "flex items-center justify-center",
            selected ? "bg-[var(--primary)]" : "bg-[var(--secondary)]",
            selected
              ? "text-[var(--primary-foreground)]"
              : "text-[var(--secondary-foreground)]",
            "font-black",
            compact ? "text-xs sm:text-sm" : "text-base sm:text-xl",
          ].join(" ")}
        >
          {name.slice(0, 2).toUpperCase()}
        </div>
      )}

      {/* BOTTOM DEPTH */}

      <div
        className={[
          "absolute inset-x-0 bottom-0",
          compact ? "h-1/4" : "h-1/3",
          "bg-gradient-to-t",
          "from-black/35",
          "via-black/10",
          "to-transparent",
          "pointer-events-none",
        ].join(" ")}
      />

      {/* SELECTED OVERLAY */}

      {selected && !solved && (
        <div
          className={[
            "absolute inset-0",
            "pointer-events-none",
            "bg-[var(--primary)]/10",
          ].join(" ")}
        />
      )}

      {/* SOLVED ACCENT */}

      {solved && (
        <div
          className={[
            "absolute inset-0",
            "pointer-events-none",
            "rounded-[inherit]",
            "border",
            "border-[color:color-mix(in_srgb,var(--success)_55%,transparent)]",
          ].join(" ")}
        />
      )}
    </div>
  );

  if (!onClick) {
    return <PlayerTooltip name={name}>{content}</PlayerTooltip>;
  }

  return (
    <PlayerTooltip name={name}>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={selected}
        aria-label={`Seleccionar ${name}`}
        className={[
          "appearance-none",
          "w-full",
          "p-0",
          "bg-transparent",
          "border-0",
          "rounded-xl sm:rounded-2xl",
          "focus:outline-none",
          "disabled:cursor-not-allowed",
        ].join(" ")}
      >
        {content}
      </button>
    </PlayerTooltip>
  );
}

/* =========================================================
   REVEALED GROUP
========================================================= */

function RevealedGroup({ group, players, animate = false }) {
  if (!group) {
    return null;
  }

  const groupPlayers = (group.playerIds || [])
    .map((playerId) =>
      players.find(
        (player) => String(getPlayerId(player)) === String(playerId),
      ),
    )
    .filter(Boolean);

  if (groupPlayers.length === 0) {
    return null;
  }

  const groupColor = getGroupColor(group);

  return (
    <div
      className={[
        "col-span-4",
        "relative",
        "w-full",
        "grid grid-cols-4",
        "gap-2 sm:gap-3 lg:gap-4",
        "min-h-0",
        "rounded-xl sm:rounded-2xl",
        "overflow-hidden",
        "border-[3px]",
        "box-border",
        "shadow-[0_5px_16px_color-mix(in_srgb,var(--success)_16%,transparent)]",
        animate && "animate-[connectionsGroupReveal_400ms_ease-out]",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        backgroundColor: groupColor,
        borderColor: groupColor,
      }}
    >
      {/* PLAYERS */}

      {group.playerIds?.map((playerId) => {
        const player = groupPlayers.find(
          (item) => String(getPlayerId(item)) === String(playerId),
        );

        if (!player) {
          return (
            <div
              key={String(playerId)}
              className={[
                "relative",
                "aspect-square",
                "min-w-0",
                "overflow-hidden",
                "rounded-lg sm:rounded-xl",
                "bg-[var(--panel-card-bg)]",
                "flex items-center justify-center",
                "text-sm",
                "font-black",
                "text-[var(--panel-text)]",
              ].join(" ")}
            >
              ?
            </div>
          );
        }

        const image = getPlayerImage(player);
        const name = getPlayerName(player);

        return (
          <div
            key={String(playerId)}
            className={[
              "group",
              "relative",
              "aspect-square",
              "min-w-0",
              "overflow-hidden",
              "rounded-lg sm:rounded-xl",
              "bg-[var(--panel-card-bg)]",
            ].join(" ")}
            title={name}
          >
            {image ? (
              <img
                src={image}
                alt={name}
                className={[
                  "absolute inset-0",
                  "w-full h-full",
                  "object-cover",
                  "scale-[1.02]",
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
                  "text-[var(--panel-title)]",
                  "text-sm sm:text-base",
                ].join(" ")}
              >
                {name.slice(0, 2).toUpperCase()}
              </div>
            )}

            <div
              className={[
                "absolute inset-x-0 bottom-0",
                "h-1/3",
                "bg-gradient-to-t",
                "from-black/30",
                "to-transparent",
                "pointer-events-none",
              ].join(" ")}
            />
          </div>
        );
      })}

      {/* =====================================================
          GROUP INFORMATION

          IMPORTANTE:
          Este texto SIEMPRE está visible.

          Antes tenía "hidden md:flex", por lo que desaparecía
          completamente en mobile.

          Ahora solo reducimos tamaño/padding en pantallas
          pequeñas. Nunca se elimina.
      ===================================================== */}

      <div
        className={[
          "absolute inset-0",
          "z-10",
          "flex",
          "flex-col",
          "items-center justify-center",
          "text-center",
          "px-2 sm:px-3 lg:px-5",
          "pointer-events-none",
          "bg-black/40",
        ].join(" ")}
      >
        {group.connection && (
          <div
            className={[
              "max-w-[92%]",
              "text-sm sm:text-base lg:text-lg",
              "font-black",
              "leading-tight",
              "text-white",
              "drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]",
            ].join(" ")}
            title={group.connection}
          >
            {group.connection}
          </div>
        )}

        {group.explanation && (
          <div
            className={[
              "max-w-[92%]",
              "mt-1",
              "text-[10px] sm:text-xs lg:text-sm",
              "font-medium",
              "leading-snug",
              "text-white/90",
              "drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]",
            ].join(" ")}
            title={group.explanation}
          >
            {group.explanation}
          </div>
        )}
      </div>

      {/* SUCCESS EDGE */}

      <div
        className={[
          "absolute inset-0",
          "pointer-events-none",
          "rounded-[inherit]",
          "border",
        ].join(" ")}
        style={{
          borderColor: groupColor,
        }}
      />
    </div>
  );
}

/* =========================================================
   CONNECTIONS GRID
========================================================= */

export default function ConnectionsGrid({
  players = [],
  groups = [],
  revealedGroupIndexes = [],
  remainingPlayers,
  selectedIds = new Set(),
  onPlayerClick,
  disabled = false,
  showAllGroups = false,
  animateReveals = false,
}) {
  const revealedIndexes = Array.isArray(revealedGroupIndexes)
    ? revealedGroupIndexes
    : [];

  const groupsToShow = showAllGroups
    ? groups
    : revealedIndexes.map((groupIndex) => groups?.[groupIndex]).filter(Boolean);

  const resolvedRemainingPlayers =
    remainingPlayers ??
    players.filter((player) => {
      const playerId = getPlayerId(player);

      if (!playerId) {
        return false;
      }

      if (showAllGroups) {
        return false;
      }

      const revealedPlayerIds = new Set();

      revealedIndexes.forEach((groupIndex) => {
        const group = groups?.[groupIndex];

        if (!group?.playerIds) {
          return;
        }

        group.playerIds.forEach((id) => {
          revealedPlayerIds.add(String(id));
        });
      });

      return !revealedPlayerIds.has(String(playerId));
    });

  return (
    <TooltipProvider delayDuration={0}>
      <div
        className={[
          "w-full",
          "max-w-[520px]",
          "flex",
          "flex-col",
          "justify-center",
          "min-h-0",
        ].join(" ")}
      >
        {/* =================================================
            REVEALED GROUPS
        ================================================= */}

        {groupsToShow.length > 0 && (
          <div
            className={[
              "grid grid-cols-4",
              "gap-2 sm:gap-3 lg:gap-4",
              "mb-2 sm:mb-3",
              "min-h-0",
            ].join(" ")}
          >
            {groupsToShow.map((group, index) => {
              if (!group) {
                return null;
              }

              return (
                <RevealedGroup
                  key={`revealed-${group?.id || index}`}
                  group={group}
                  players={players}
                  animate={animateReveals}
                />
              );
            })}
          </div>
        )}

        {/* =================================================
            REMAINING PLAYERS
        ================================================= */}

        {!showAllGroups && resolvedRemainingPlayers.length > 0 && (
          <div
            className={[
              "grid grid-cols-4",
              "gap-2 sm:gap-3 lg:gap-4",
              "min-h-0",
            ].join(" ")}
          >
            {resolvedRemainingPlayers.map((player) => {
              const playerId = getPlayerId(player);

              if (!playerId) {
                return null;
              }

              const isSelected = selectedIds.has(String(playerId));

              return (
                <PlayerCard
                  key={String(playerId)}
                  player={player}
                  selected={isSelected}
                  onClick={
                    onPlayerClick ? () => onPlayerClick(player) : undefined
                  }
                  disabled={disabled}
                />
              );
            })}
          </div>
        )}
      </div>

      <style jsx global>{`
        @keyframes connectionsGroupReveal {
          0% {
            opacity: 0;
            transform: scale(0.985);
          }

          60% {
            opacity: 1;
            transform: scale(1.01);
          }

          100% {
            opacity: 1;
            transform: scale(1);
          }
        }
      `}</style>
    </TooltipProvider>
  );
}
