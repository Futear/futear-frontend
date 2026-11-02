"use client";

export default function MatchProgress({
  questions = [],
  currentQuestionIndex = 0,
  correctFields = {},
  attempts = 0,
  maxAttempts,
  timeMode = false,
}) {
  const total = questions.length;

  const completed = questions.filter(
    (question) => correctFields?.[question.key],
  ).length;

  const percentage = total ? Math.round((completed / total) * 100) : 0;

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
        className={["flex", "items-center", "justify-between", "gap-3"].join(
          " ",
        )}
      >
        <div className="flex items-center gap-2">
          <span
            className={[
              "text-[10px]",
              "font-black",
              "uppercase",
              "tracking-wider",
              "text-[var(--panel-title)]",
            ].join(" ")}
          >
            Progreso
          </span>

          <span
            className={[
              "rounded-full",
              "bg-[var(--secondary)]",
              "px-2 py-0.5",
              "text-[9px]",
              "font-black",
              "text-[var(--secondary-foreground)]",
            ].join(" ")}
          >
            {completed}/{total}
          </span>
        </div>

        <span
          className={[
            "text-[9px]",
            "font-black",
            "text-[var(--panel-text)]",
          ].join(" ")}
        >
          {timeMode
            ? `${attempts} ${attempts === 1 ? "intento" : "intentos"}`
            : `${attempts}/${maxAttempts || 5}`}
        </span>
      </div>

      {/* BAR */}

      <div
        className={[
          "mt-2",
          "h-1.5",
          "w-full",
          "overflow-hidden",
          "rounded-full",
          "bg-[var(--secondary)]",
        ].join(" ")}
      >
        <div
          className={[
            "h-full",
            "rounded-full",
            "bg-[var(--panel-button-bg)]",
            "transition-all",
            "duration-300",
          ].join(" ")}
          style={{
            width: `${percentage}%`,
          }}
        />
      </div>

      {/* STEPS */}

      <div
        className={[
          "mt-2",
          "flex",
          "items-center",
          "gap-1.5",
          "overflow-x-auto",
          "pb-0.5",
        ].join(" ")}
      >
        {questions.map((question, index) => {
          const correct = Boolean(correctFields?.[question.key]);
          const current = index === currentQuestionIndex;

          return (
            <div
              key={question.key}
              className={[
                "shrink-0",
                "rounded-md",
                "px-2 py-1",
                "text-[9px]",
                "font-bold",
                correct
                  ? "bg-[var(--secondary)] text-[var(--secondary-foreground)]"
                  : current
                    ? "bg-[var(--panel-button-bg)] text-[var(--panel-button-text)]"
                    : "bg-[var(--background)] text-[var(--panel-text)] opacity-60",
              ].join(" ")}
            >
              {correct ? "✓" : current ? "→" : "○"}{" "}
              {question.shortLabel || question.label}
            </div>
          );
        })}
      </div>
    </div>
  );
}
