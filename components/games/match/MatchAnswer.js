"use client";

/* =========================================================
   HELPERS
========================================================= */

function getName(team) {
  return team?.shortName || team?.name || team?.fullName || "Seleccionar";
}

/* =========================================================
   TEAM BUTTON
========================================================= */

function TeamSelector({ label, value, options, onChange, disabled }) {
  return (
    <div className="w-full">
      <div
        className={[
          "mb-1.5",
          "text-xs",
          "font-bold",
          "text-[var(--panel-text)]",
        ].join(" ")}
      >
        {label}
      </div>

      <select
        value={value ? getName(value) : ""}
        disabled={disabled}
        onChange={(event) => {
          const selected = options.find(
            (team) => getName(team) === event.target.value,
          );

          onChange?.(selected || null);
        }}
        className={[
          "w-full",
          "rounded-lg",
          "border-2",
          "border-[color:color-mix(in_srgb,var(--panel-title)_12%,transparent)]",
          "bg-[var(--background)]",
          "text-[var(--panel-text)]",
          "px-3 py-2.5",
          "font-semibold",
          "outline-none",
          "focus:border-[var(--panel-title)]",
        ].join(" ")}
      >
        <option value="">Seleccionar equipo</option>

        {options.map((team, index) => (
          <option key={`${getName(team)}-${index}`} value={getName(team)}>
            {getName(team)}
          </option>
        ))}
      </select>
    </div>
  );
}

/* =========================================================
   MAIN
========================================================= */

export default function MatchAnswer({
  match,
  selectedHomeTeam,
  selectedAwayTeam,
  onHomeChange,
  onAwayChange,
  onSubmit,
  disabled = false,
}) {
  if (!match) {
    return null;
  }

  const options = [match.homeTeam, match.awayTeam].filter(Boolean);

  const canSubmit = Boolean(selectedHomeTeam) && Boolean(selectedAwayTeam);

  return (
    <div
      className={[
        "w-full",
        "rounded-2xl",
        "bg-[var(--panel-card-bg)]",
        "p-4 sm:p-5",
        "shadow-lg",
      ].join(" ")}
    >
      <div
        className={[
          "text-center",
          "font-black",
          "text-base sm:text-lg",
          "text-[var(--panel-title)]",
          "mb-4",
        ].join(" ")}
      >
        ¿Qué partido es?
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-end">
        <TeamSelector
          label="Local"
          value={selectedHomeTeam}
          options={options}
          onChange={onHomeChange}
          disabled={disabled}
        />

        <div
          className={[
            "hidden sm:block",
            "pb-2.5",
            "font-black",
            "text-[var(--panel-text)]",
          ].join(" ")}
        >
          VS
        </div>

        <TeamSelector
          label="Visitante"
          value={selectedAwayTeam}
          options={options}
          onChange={onAwayChange}
          disabled={disabled}
        />
      </div>

      <button
        type="button"
        disabled={disabled || !canSubmit}
        onClick={onSubmit}
        className={[
          "mt-4",
          "w-full",
          "py-2.5 md:py-3",
          "rounded-lg",
          "font-medium",
          "text-xs md:text-sm",
          "transition-colors",
          "hover:opacity-90",
          "disabled:opacity-50",
          "disabled:cursor-not-allowed",
          "bg-[var(--panel-button-bg)]",
          "text-[var(--panel-button-text)]",
        ].join(" ")}
      >
        Confirmar partido
      </button>
    </div>
  );
}
