"use client";

function getClueValue(clue) {
  if (!clue) return "???";

  if (clue.type === "penalties") {
    return `Penales ${clue.value?.home ?? 0} - ${clue.value?.away ?? 0}`;
  }

  if (clue.type === "venue") {
    if (typeof clue.value === "object") {
      return [clue.value?.name, clue.value?.city].filter(Boolean).join(" · ");
    }

    return clue.value || "???";
  }

  return clue.value || clue.title || "???";
}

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

export default function MatchExtraClues({ clues = [], revealedCount = 0 }) {
  if (!clues.length) {
    return null;
  }

  return (
    <div
      className={[
        "w-full",
        "rounded-2xl",
        "bg-[var(--panel-card-bg)]",
        "px-3 py-2.5",
        "shadow-sm",
      ].join(" ")}
    >
      {/* HEADER */}

      <div
        className={["mb-2", "flex", "items-center", "justify-between"].join(
          " ",
        )}
      >
        <span
          className={[
            "text-[10px]",
            "font-black",
            "uppercase",
            "tracking-wider",
            "text-[var(--panel-title)]",
          ].join(" ")}
        >
          Pistas
        </span>

        <span
          className={[
            "text-[9px]",
            "font-bold",
            "text-[var(--panel-text)]",
          ].join(" ")}
        >
          {Math.min(revealedCount, clues.length)}/{clues.length}
        </span>
      </div>

      {/* ROW */}

      <div
        className={["flex", "gap-1.5", "overflow-x-auto", "pb-0.5"].join(" ")}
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
                revealed ? "bg-[var(--secondary)]" : "bg-[var(--background)]",
              ].join(" ")}
            >
              <div className={["flex", "items-center", "gap-1.5"].join(" ")}>
                <span className="text-xs">
                  {revealed ? getIcon(clue?.type) : "?"}
                </span>

                <div className="min-w-0">
                  <div
                    className={[
                      "truncate",
                      "text-[8px]",
                      "font-black",
                      "uppercase",
                      "tracking-wide",
                      "text-[var(--panel-text)]",
                    ].join(" ")}
                  >
                    {clue?.title || "Pista"}
                  </div>

                  <div
                    className={[
                      "truncate",
                      "text-[9px]",
                      "font-bold",
                      revealed
                        ? "text-[var(--panel-title)]"
                        : "text-[var(--panel-text)]",
                    ].join(" ")}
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
