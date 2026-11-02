"use client";

/* =========================================================
   VALUE
========================================================= */

function getClueValue(clue) {
  if (!clue) {
    return "???";
  }

  if (clue.type === "penalties") {
    return `Penales ${clue.value?.home ?? 0} - ${clue.value?.away ?? 0}`;
  }

  if (clue.type === "venue") {
    if (clue.value && typeof clue.value === "object") {
      return [clue.value?.name, clue.value?.city].filter(Boolean).join(" · ");
    }

    return String(clue.value || "???");
  }

  if (clue.value && typeof clue.value === "object") {
    return Object.values(clue.value)
      .filter((value) => value !== null && value !== undefined && value !== "")
      .map((value) =>
        typeof value === "object"
          ? value?.name || value?.shortName || ""
          : String(value),
      )
      .filter(Boolean)
      .join(" · ");
  }

  return String(clue.value || clue.title || "???");
}

/* =========================================================
   ICON
========================================================= */

function getIcon(type) {
  switch (type) {
    case "venue":
      return "🏟️";

    case "referee":
      return "🧑‍⚖️";

    case "penalties":
      return "🥅";

    case "attendance":
      return "👥";

    default:
      return "💡";
  }
}

/* =========================================================
   MAIN
========================================================= */

export default function MatchExtraClues({ clues = [], revealedCount = 0 }) {
  if (!clues.length) {
    return null;
  }

  const visibleCount = Math.min(revealedCount, clues.length);

  return (
    <div
      className="
        w-full
        rounded-2xl
        bg-[var(--panel-card-bg)]
        px-3
        py-2.5
        shadow-sm
      "
    >
      {/* =================================================
          HEADER
      ================================================= */}

      <div
        className="
          mb-2
          flex
          items-center
          justify-between
        "
      >
        <span
          className="
            text-[10px]
            font-black
            uppercase
            tracking-wider
            text-[var(--panel-card-title)]
          "
        >
          Pistas
        </span>

        <span
          className="
            text-[9px]
            font-bold
            text-[var(--panel-card-text)]
            opacity-80
          "
        >
          {visibleCount}/{clues.length}
        </span>
      </div>

      {/* =================================================
          CLUES
      ================================================= */}

      <div
        className="
          flex
          gap-1.5
          overflow-x-auto
          pb-0.5
        "
      >
        {clues.map((clue, index) => {
          const revealed = index < revealedCount;

          return (
            <div
              key={clue?.id || `${clue?.type}-${index}`}
              className={[
                "min-w-0",
                "flex-1",
                "rounded-lg",
                "px-2 py-1.5",

                /*
                 * La pista revelada usa el fondo principal
                 * del card: secondary en light / primary en dark.
                 */
                revealed
                  ? "bg-[var(--panel-card-divider)]"
                  : "bg-[var(--panel-card-divider)]",
              ].join(" ")}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="
                    shrink-0
                    text-xs
                    font-black
                    text-[var(--panel-card-text)]
                  "
                >
                  {revealed ? getIcon(clue?.type) : "?"}
                </span>

                <div className="min-w-0">
                  <div
                    className="
                      truncate
                      text-[8px]
                      font-black
                      uppercase
                      tracking-wide
                      text-[var(--panel-card-text)]
                    "
                  >
                    {clue?.title || "Pista"}
                  </div>

                  <div
                    className="
                      truncate
                      text-[9px]
                      font-bold
                      text-[var(--panel-card-text)]
                    "
                  >
                    {revealed ? getClueValue(clue) : "Bloqueada"}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
