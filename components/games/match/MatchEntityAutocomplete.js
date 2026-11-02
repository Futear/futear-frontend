"use client";

import { useMemo, useState } from "react";

/* =========================================================
   HELPERS
========================================================= */

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function getName(entity) {
  return (
    entity?.shortName || entity?.name || entity?.fullName || entity?.title || ""
  );
}

function getId(entity) {
  return entity?._id || entity?.id || entity?.entityId || null;
}

/* =========================================================
   TYPE LABEL
========================================================= */

function getTypeLabel(entity) {
  const type = entity?.entityType || entity?.type || "player";

  switch (type) {
    case "coach":
      return "Técnico";

    case "club":
      return "Club";

    case "nationalTeam":
      return "Selección";

    case "competition":
      return "Competición";

    case "player":
    default:
      return "Jugador";
  }
}

/* =========================================================
   MAIN
========================================================= */

export default function MatchEntityAutocomplete({
  value = "",
  onChange,
  onSelect,
  entities = [],
  disabled = false,
  placeholder = "Busca un jugador, técnico o club...",
}) {
  const [focused, setFocused] = useState(false);

  const suggestions = useMemo(() => {
    const query = normalize(value);

    if (!query) {
      return [];
    }

    return entities
      .filter(Boolean)
      .filter((entity) => {
        const name = normalize(getName(entity));

        return name.includes(query);
      })
      .slice(0, 8);
  }, [entities, value]);

  const showSuggestions =
    focused && !disabled && value.trim().length > 0 && suggestions.length > 0;

  return (
    <div className="relative w-full">
      <input
        type="text"
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => setFocused(true)}
        onChange={(event) => {
          onChange?.(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && suggestions.length > 0) {
            event.preventDefault();

            onSelect?.(suggestions[0]);

            setFocused(false);
          }
        }}
        className={[
          "w-full",
          "rounded-lg",
          "border-2",
          "border-[color:color-mix(in_srgb,var(--panel-title)_12%,transparent)]",
          "bg-[var(--background)]",
          "text-[var(--panel-text)]",
          "px-3 py-2.5",
          "outline-none",
          "focus:border-[var(--panel-title)]",
          "transition-colors",
          "disabled:opacity-50",
        ].join(" ")}
      />

      {showSuggestions && (
        <div
          className={[
            "absolute",
            "left-0",
            "right-0",
            "top-full",
            "mt-1",
            "z-50",
            "overflow-hidden",
            "rounded-xl",
            "border",
            "border-[color:color-mix(in_srgb,var(--panel-title)_12%,transparent)]",
            "bg-[var(--panel-card-bg)]",
            "shadow-2xl",
          ].join(" ")}
        >
          {suggestions.map((entity) => {
            const id = getId(entity);
            const name = getName(entity);

            return (
              <button
                key={String(id || name)}
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();

                  onSelect?.(entity);

                  setFocused(false);
                }}
                className={[
                  "w-full",
                  "px-3 py-2.5",
                  "flex",
                  "items-center",
                  "justify-between",
                  "gap-3",
                  "text-left",
                  "hover:bg-[var(--secondary)]",
                  "transition-colors",
                ].join(" ")}
              >
                <span
                  className={[
                    "font-semibold",
                    "text-sm",
                    "text-[var(--panel-text)]",
                    "truncate",
                  ].join(" ")}
                >
                  {name}
                </span>

                <span
                  className={[
                    "shrink-0",
                    "text-[10px]",
                    "font-bold",
                    "uppercase",
                    "text-[var(--panel-text)]",
                    "opacity-60",
                  ].join(" ")}
                >
                  {getTypeLabel(entity)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
