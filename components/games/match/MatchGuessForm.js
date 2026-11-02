"use client";

import { useEffect, useRef, useState } from "react";

import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
} from "lucide-react";

import ClubAutocomplete from "@/components/club-autocomplete";
import NationalTeamAutocomplete from "@/components/nationalteam-autocomplete";
import PlayerAutocomplete from "@/components/player-autocomplete";
import CompetitionAutocomplete from "@/components/competition-autocomplete";

/* =========================================================
   HELPERS
========================================================= */

function getId(entity) {
  if (!entity) return null;

  if (typeof entity === "string" || typeof entity === "number") {
    return String(entity);
  }

  return (
    entity?._id ||
    entity?.id ||
    entity?.entityId ||
    entity?.entity?._id ||
    entity?.entity?.id ||
    entity?.player?._id ||
    entity?.player?.id ||
    null
  );
}

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function getName(entity) {
  if (!entity) return "";

  if (typeof entity === "string" || typeof entity === "number") {
    return String(entity);
  }

  return (
    entity?.name ||
    entity?.shortName ||
    entity?.fullName ||
    entity?.title ||
    entity?.entity?.name ||
    entity?.entity?.shortName ||
    entity?.player?.name ||
    entity?.player?.shortName ||
    ""
  );
}

function sameEntity(a, b) {
  const aId = getId(a);
  const bId = getId(b);

  if (aId && bId) {
    return String(aId) === String(bId);
  }

  const aName = normalizeText(getName(a));
  const bName = normalizeText(getName(b));

  return Boolean(aName && bName && aName === bName);
}

function normalizeTeamType(type) {
  const normalized = String(type || "")
    .trim()
    .toLowerCase()
    .replace(/[-_]/g, "");

  if (
    normalized === "nationalteam" ||
    normalized === "selection" ||
    normalized === "seleccion"
  ) {
    return "nationalTeam";
  }

  if (
    normalized === "club" ||
    normalized === "team" ||
    normalized === "clubs"
  ) {
    return "club";
  }

  return null;
}

/* =========================================================
   COMPETITION TYPE
========================================================= */

function getCompetitionType(competition) {
  if (!competition) {
    return null;
  }

  const candidates = [
    competition?.competitionType,
    competition?.type,
    competition?.format,
    competition?.entity?.competitionType,
    competition?.entity?.type,
    competition?.entity?.format,
    competition?.competition?.competitionType,
    competition?.competition?.type,
    competition?.competition?.format,
  ];

  for (const value of candidates) {
    const normalized = normalizeText(value);

    if (
      normalized === "league" ||
      normalized === "liga" ||
      normalized === "cup" ||
      normalized === "copa" ||
      normalized === "international" ||
      normalized === "internacional" ||
      normalized === "award" ||
      normalized === "premio"
    ) {
      if (normalized === "liga") return "league";
      if (normalized === "copa") return "cup";
      if (normalized === "internacional") return "international";
      if (normalized === "premio") return "award";

      return normalized;
    }
  }

  return null;
}

function isCupCompetition(competition) {
  const type = getCompetitionType(competition);

  return type === "cup" || type === "international";
}

/* =========================================================
   STAGE OPTIONS
========================================================= */

const CUP_STAGE_OPTIONS = [
  "Fase de grupos",
  "Ronda preliminar",
  "Treintaidosavos de final",
  "Dieciseisavos de final",
  "Octavos de final",
  "Cuartos de final",
  "Semifinal",
  "Final",
];

const INTERNATIONAL_STAGE_OPTIONS = [
  "Fase de grupos",
  "Ronda preliminar",
  "Treintaidosavos de final",
  "Dieciseisavos de final",
  "Octavos de final",
  "Cuartos de final",
  "Semifinal",
  "Final",
];

function getStageOptions(competition, stageOptions, currentValue) {
  const type = getCompetitionType(competition);

  if (type !== "cup" && type !== "international") {
    return [];
  }

  const base =
    type === "international" ? INTERNATIONAL_STAGE_OPTIONS : CUP_STAGE_OPTIONS;

  const providedOptions = Array.isArray(stageOptions)
    ? stageOptions.filter(Boolean)
    : [];

  return Array.from(
    new Set([...base, ...providedOptions, currentValue].filter(Boolean)),
  );
}

/* =========================================================
   CONFIRM BUTTON
========================================================= */

function ConfirmButton({ disabled, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="
        w-full
        rounded-xl
        bg-[var(--panel-button-bg)]
        px-4
        py-3
        font-bold
        text-[var(--panel-button-text)]
        transition-all
        hover:scale-[1.02]
        disabled:cursor-not-allowed
        disabled:opacity-50
      "
    >
      Confirmar
    </button>
  );
}

/* =========================================================
   TEAM AUTOCOMPLETE
========================================================= */

function TeamAutocomplete({
  type,
  value,
  onChange,
  onSelect,
  cachedClubs,
  cachedNationalTeams,
  onSubmit,
  disabled,
}) {
  const normalizedType = normalizeTeamType(type);

  if (normalizedType === "nationalTeam") {
    return (
      <NationalTeamAutocomplete
        value={value || ""}
        onChange={onChange}
        onSelect={onSelect}
        onSubmitTrigger={onSubmit}
        cachedNationalTeams={cachedNationalTeams}
        isGlobal={true}
        disabled={disabled}
      />
    );
  }

  if (normalizedType === "club") {
    return (
      <ClubAutocomplete
        value={value || ""}
        onChange={onChange}
        onSelect={onSelect}
        onSubmitTrigger={onSubmit}
        cachedClubs={cachedClubs}
        isGlobal={true}
        disabled={disabled}
      />
    );
  }

  return (
    <div
      className="
        w-full
        rounded-xl
        border-2
        border-[var(--white)]
        px-4
        py-3
        text-center
        text-sm
        text-[var(--panel-card-text)]
        opacity-70
      "
    >
      No se pudo determinar el tipo de equipo.
    </div>
  );
}

/* =========================================================
   DATE HELPERS
========================================================= */

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const WEEK_DAYS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];

const DATE_YEAR_MIN = 1950;
const DATE_YEAR_MAX = new Date().getFullYear() + 1;

function parseDateValue(value) {
  if (!value || typeof value !== "string") {
    return null;
  }

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);

  const date = new Date(year, month, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

function formatDateValue(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return "";
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDisplayDate(value) {
  const date = parseDateValue(value);

  if (!date) {
    return "Seleccioná una fecha";
  }

  const day = String(date.getDate()).padStart(2, "0");
  const month = MONTH_NAMES[date.getMonth()];
  const year = date.getFullYear();

  return `${day} de ${month} de ${year}`;
}

function getCalendarDays(year, month) {
  const firstDay = new Date(year, month, 1);
  const firstDayMondayIndex = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const previousMonthDays = new Date(year, month, 0).getDate();

  const days = [];

  for (let index = firstDayMondayIndex - 1; index >= 0; index--) {
    days.push({
      day: previousMonthDays - index,
      monthOffset: -1,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    days.push({
      day,
      monthOffset: 0,
    });
  }

  let nextDay = 1;

  while (days.length < 42) {
    days.push({
      day: nextDay,
      monthOffset: 1,
    });

    nextDay++;
  }

  return days;
}

function isSameCalendarDay(a, b) {
  if (!a || !b) {
    return false;
  }

  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/* =========================================================
   COMPACT DATE SELECT
========================================================= */

function DatePartSelect({
  value,
  options,
  onChange,
  width = "flex-1",
  placeholder = "",
  ariaLabel,
}) {
  const [open, setOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const containerRef = useRef(null);
  const itemRefs = useRef([]);

  const normalizedOptions = Array.isArray(options) ? options : [];

  useEffect(() => {
    const index = normalizedOptions.findIndex(
      (option) => String(option.value) === String(value),
    );

    setSelectedIndex(index >= 0 ? index : -1);
  }, [value, normalizedOptions]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleOutsideClick = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [open]);

  useEffect(() => {
    if (open && selectedIndex >= 0 && itemRefs.current[selectedIndex]) {
      itemRefs.current[selectedIndex].scrollIntoView({
        block: "nearest",
      });
    }
  }, [open, selectedIndex]);

  const selectedOption = normalizedOptions.find(
    (option) => String(option.value) === String(value),
  );

  const handleKeyDown = (event) => {
    if (
      (event.key === "Enter" ||
        event.key === " " ||
        event.key === "ArrowDown") &&
      !open
    ) {
      event.preventDefault();

      setOpen(true);

      const currentIndex = normalizedOptions.findIndex(
        (option) => String(option.value) === String(value),
      );

      setSelectedIndex(currentIndex >= 0 ? currentIndex : 0);

      return;
    }

    if (!open) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();

      setSelectedIndex((previous) => {
        if (normalizedOptions.length === 0) {
          return -1;
        }

        if (previous < 0) {
          return 0;
        }

        return Math.min(previous + 1, normalizedOptions.length - 1);
      });

      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();

      setSelectedIndex((previous) => {
        if (normalizedOptions.length === 0) {
          return -1;
        }

        if (previous <= 0) {
          return 0;
        }

        return previous - 1;
      });

      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();

      if (selectedIndex >= 0 && normalizedOptions[selectedIndex]) {
        onChange?.(normalizedOptions[selectedIndex].value);
        setOpen(false);
      }

      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative min-w-0 ${width}`}
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        onClick={() => {
          setOpen((current) => !current);

          const currentIndex = normalizedOptions.findIndex(
            (option) => String(option.value) === String(value),
          );

          setSelectedIndex(currentIndex >= 0 ? currentIndex : 0);
        }}
        className="
          flex
          h-7
          w-full
          items-center
          justify-between
          gap-1
          rounded-md
          border
          border-[var(--autocomplete-border)]
          bg-[var(--autocomplete-input-bg)]
          px-2
          text-[11px]
          font-semibold
          text-[var(--autocomplete-input-text)]
          outline-none
          transition-all
          hover:border-[var(--autocomplete-border-focus)]
          focus:border-[var(--autocomplete-border-focus)]
        "
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
      >
        <span
          className={
            selectedOption
              ? "min-w-0 flex-1 truncate text-left"
              : "min-w-0 flex-1 truncate text-left text-[var(--autocomplete-item-secondary-text)]"
          }
        >
          {selectedOption?.label || placeholder}
        </span>

        <ChevronDown
          className={`
            h-3
            w-3
            shrink-0
            text-[var(--autocomplete-dropdown-bg)]
            transition-transform
            ${open ? "rotate-180" : ""}
          `}
        />
      </button>

      {open && (
        <div
          className="
            absolute
            left-0
            top-[calc(100%+3px)]
            z-[60]
            w-full
            min-w-[110px]
            overflow-hidden
            rounded-lg
            border-2
            border-[var(--autocomplete-dropdown-border)]
            bg-[var(--autocomplete-dropdown-bg)]
            shadow-md
          "
          role="listbox"
        >
          <div
            className={`
              ${
                normalizedOptions.length > 5
                  ? "overflow-y-auto"
                  : "overflow-hidden"
              }
              autocomplete-scroll
            `}
            style={{
              maxHeight: Math.min(normalizedOptions.length, 5) * 32,
            }}
          >
            {normalizedOptions.map((option, index) => {
              const selected = String(option.value) === String(value);

              const highlighted = selectedIndex === index;

              return (
                <button
                  key={String(option.value)}
                  ref={(element) => {
                    itemRefs.current[index] = element;
                  }}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onChange?.(option.value);
                    setOpen(false);
                  }}
                  className={`
                    flex
                    h-8
                    w-full
                    items-center
                    gap-1
                    px-2
                    text-left
                    text-[11px]
                    text-[var(--autocomplete-item-text)]
                    transition-colors
                    ${
                      highlighted || selected
                        ? "bg-[var(--autocomplete-item-hover-bg)]"
                        : "hover:bg-[var(--autocomplete-item-hover-bg)]"
                    }
                  `}
                  role="option"
                  aria-selected={selected}
                >
                  <span className="min-w-0 flex-1 truncate">
                    {option.label}
                  </span>

                  {selected && (
                    <Check
                      className="
                        h-3
                        w-3
                        shrink-0
                        text-[var(--autocomplete-item-text)]
                      "
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   CUSTOM DATE PICKER
========================================================= */

function DatePicker({ value, onChange, onSubmit, disabled = false }) {
  const selectedDate = parseDateValue(value);

  const [open, setOpen] = useState(false);

  const [visibleMonth, setVisibleMonth] = useState(() => {
    const initialDate = selectedDate || new Date();

    return new Date(initialDate.getFullYear(), initialDate.getMonth(), 1);
  });

  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleOutsideClick = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  useEffect(() => {
    if (!selectedDate) {
      return;
    }

    setVisibleMonth(
      new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1),
    );
  }, [value]);

  const calendarDays = getCalendarDays(
    visibleMonth.getFullYear(),
    visibleMonth.getMonth(),
  );

  const today = new Date();

  const selectDate = (date) => {
    const nextValue = formatDateValue(date);

    onChange?.(nextValue);
    setOpen(false);
  };

  const changeMonth = (offset) => {
    setVisibleMonth(
      (current) =>
        new Date(current.getFullYear(), current.getMonth() + offset, 1),
    );
  };

  const changeYear = (year) => {
    setVisibleMonth((current) => new Date(Number(year), current.getMonth(), 1));
  };

  const changeMonthDirect = (month) => {
    setVisibleMonth(
      (current) => new Date(current.getFullYear(), Number(month), 1),
    );
  };

  const monthOptions = MONTH_NAMES.map((month, index) => ({
    value: index,
    label: month,
  }));

  const yearOptions = Array.from(
    {
      length: DATE_YEAR_MAX - DATE_YEAR_MIN + 1,
    },
    (_, index) => {
      const year = DATE_YEAR_MAX - index;

      return {
        value: year,
        label: String(year),
      };
    },
  );

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      return;
    }

    if (event.key === "Enter" && value && !open) {
      event.preventDefault();
      onSubmit?.();
    }
  };

  const hasValue = Boolean(parseDateValue(value));

  return (
    <div
      ref={containerRef}
      className="relative w-full"
      onKeyDown={handleKeyDown}
    >
      {/* =================================================
          TRIGGER
      ================================================= */}

      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className="
          flex
          h-10
          w-full
          items-center
          rounded-lg
          border-2
          border-[var(--autocomplete-border)]
          bg-[var(--autocomplete-input-bg)]
          pl-2
          pr-3
          text-left
          text-sm
          outline-none
          transition-all
          focus:border-[var(--autocomplete-border-focus)]
          disabled:cursor-not-allowed
          disabled:opacity-60
        "
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <CalendarDays
          className="
            mr-1.5
            h-4
            w-4
            shrink-0
            text-[var(--autocomplete-dropdown-bg)]
          "
        />

        <span
          className={`
            min-w-0
            flex-1
            truncate
            ${
              hasValue
                ? "text-[var(--autocomplete-input-text)]"
                : "text-gray-400"
            }
          `}
        >
          {hasValue ? formatDisplayDate(value) : "Seleccioná una fecha"}
        </span>

        <ChevronDown
          className={`
            ml-2
            h-4
            w-4
            shrink-0
            text-[var(--autocomplete-dropdown-bg)]
            transition-transform
            ${open ? "rotate-180" : ""}
          `}
        />
      </button>

      {/* =================================================
          CALENDAR
      ================================================= */}

      {open && !disabled && (
        <div
          className="
            absolute
            left-0
            top-[calc(100%+4px)]
            z-50
            w-full
            min-w-0
            overflow-hidden
            rounded-lg
            border-2
            border-[var(--autocomplete-dropdown-border)]
            bg-[var(--autocomplete-dropdown-bg)]
            shadow-md
          "
          role="dialog"
          aria-label="Selector de fecha"
        >
          {/* =================================================
              MONTH / YEAR
          ================================================= */}

          <div
            className="
              border-b
              border-[var(--autocomplete-dropdown-border)]
              px-1.5
              py-1.5
            "
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => changeMonth(-1)}
                className="
                  flex
                  h-7
                  w-7
                  shrink-0
                  items-center
                  justify-center
                  rounded-md
                  text-[var(--autocomplete-item-text)]
                  transition-colors
                  hover:bg-[var(--autocomplete-item-hover-bg)]
                "
                aria-label="Mes anterior"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>

              <DatePartSelect
                value={visibleMonth.getMonth()}
                options={monthOptions}
                onChange={changeMonthDirect}
                width="flex-1"
                placeholder="Mes"
                ariaLabel="Mes"
              />

              <DatePartSelect
                value={visibleMonth.getFullYear()}
                options={yearOptions}
                onChange={changeYear}
                width="w-[78px]"
                placeholder="Año"
                ariaLabel="Año"
              />

              <button
                type="button"
                onClick={() => changeMonth(1)}
                className="
                  flex
                  h-7
                  w-7
                  shrink-0
                  items-center
                  justify-center
                  rounded-md
                  text-[var(--autocomplete-item-text)]
                  transition-colors
                  hover:bg-[var(--autocomplete-item-hover-bg)]
                "
                aria-label="Mes siguiente"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* =================================================
              WEEK DAYS
          ================================================= */}

          <div className="grid grid-cols-7 px-1.5 pt-1">
            {WEEK_DAYS.map((day) => (
              <div
                key={day}
                className="
                  flex
                  h-5
                  items-center
                  justify-center
                  text-[8px]
                  font-semibold
                  text-[var(--autocomplete-dropdown-bg)]
                "
              >
                {day}
              </div>
            ))}
          </div>

          {/* =================================================
              DAYS
          ================================================= */}

          <div className="grid grid-cols-7 gap-0.5 px-1.5 pb-1.5">
            {calendarDays.map((calendarDay, index) => {
              const cellDate = new Date(
                visibleMonth.getFullYear(),
                visibleMonth.getMonth() + calendarDay.monthOffset,
                calendarDay.day,
              );

              const isCurrentMonth = calendarDay.monthOffset === 0;

              const isSelected = isSameCalendarDay(cellDate, selectedDate);

              const isToday = isSameCalendarDay(cellDate, today);

              return (
                <button
                  key={`${cellDate.getFullYear()}-${cellDate.getMonth()}-${calendarDay.day}-${index}`}
                  type="button"
                  onClick={() => selectDate(cellDate)}
                  className={`
                    relative
                    flex
                    h-6
                    w-full
                    items-center
                    justify-center
                    rounded-md
                    text-[10px]
                    transition-colors

                    ${
                      isSelected
                        ? "bg-[var(--autocomplete-item-hover-bg)] font-bold text-[var(--autocomplete-item-text)]"
                        : ""
                    }

                    ${
                      !isSelected && isCurrentMonth
                        ? "text-[var(--autocomplete-item-text)] hover:bg-[var(--autocomplete-item-hover-bg)]"
                        : ""
                    }

                    ${
                      !isSelected && !isCurrentMonth
                        ? "text-[var(--autocomplete-dropdown-bg)] opacity-30 hover:bg-[var(--autocomplete-item-hover-bg)]"
                        : ""
                    }
                  `}
                  aria-label={formatDateValue(cellDate)}
                >
                  {calendarDay.day}

                  {isToday && !isSelected && (
                    <span
                      className="
                        absolute
                        bottom-0.5
                        h-0.5
                        w-0.5
                        rounded-full
                        bg-[var(--autocomplete-border-focus)]
                      "
                    />
                  )}

                  {isSelected && (
                    <Check
                      className="
                        absolute
                        right-0.5
                        top-0.5
                        h-2
                        w-2
                        text-[var(--autocomplete-item-text)]
                      "
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   DATE INPUT
========================================================= */

function DateInput({ value, onChange, onSubmit, disabled }) {
  return (
    <div className="w-full">
      <label
        htmlFor="match-date"
        className="
          mb-2
          block
          text-sm
          font-semibold
          text-[var(--panel-card-text)]
        "
      >
        Fecha del partido
      </label>

      {/* =================================================
          IMPORTANT RULE
      ================================================= */}

      <div
        className="
          mb-2.5
          flex
          items-center
          gap-2
          rounded-lg
          border
          border-[var(--autocomplete-border)]
          bg-[var(--autocomplete-input-bg)]
          px-3
          py-2
        "
      >
        <div
          className="
            flex
            h-5
            w-5
            shrink-0
            items-center
            justify-center
            rounded-full
            bg-[var(--autocomplete-item-hover-bg)]
            text-[10px]
            font-black
            text-[var(--autocomplete-item-text)]
          "
        >
          i
        </div>

        <p
          className="
            text-[12px]
            font-medium
            leading-4
            text-[var(--autocomplete-dropdown-bg)]
          "
        >
          <span className="font-bold">Solo importa el año.</span> El día y el
          mes no afectan la respuesta.
        </p>
      </div>

      <DatePicker
        value={value}
        onChange={onChange}
        onSubmit={onSubmit}
        disabled={disabled}
      />

      <p
        className="
          mt-1.5
          text-center
          text-[10px]
          text-[var(--panel-text)]
          opacity-70
        "
      >
        Seleccioná cualquier fecha del año en que se jugó el partido.
      </p>

      <div className="mt-3">
        <ConfirmButton disabled={disabled || !value} onClick={onSubmit} />
      </div>
    </div>
  );
}

/* =========================================================
   CUSTOM STAGE SELECT
========================================================= */

function StageSelect({ value, options, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const containerRef = useRef(null);
  const itemRefs = useRef([]);

  useEffect(() => {
    const index = options.indexOf(value);

    setSelectedIndex(index >= 0 ? index : -1);
  }, [value, options]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleOutsideClick = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [open]);

  useEffect(() => {
    if (open && selectedIndex >= 0 && itemRefs.current[selectedIndex]) {
      itemRefs.current[selectedIndex].scrollIntoView({
        block: "nearest",
      });
    }
  }, [open, selectedIndex]);

  const selectOption = (option) => {
    onChange?.(option);
    setOpen(false);
  };

  const handleKeyDown = (event) => {
    if (disabled) {
      return;
    }

    if (
      (event.key === "Enter" ||
        event.key === " " ||
        event.key === "ArrowDown") &&
      !open
    ) {
      event.preventDefault();

      setOpen(true);

      const currentIndex = options.indexOf(value);

      setSelectedIndex(currentIndex >= 0 ? currentIndex : 0);

      return;
    }

    if (!open) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();

      setSelectedIndex((previous) => {
        if (options.length === 0) {
          return -1;
        }

        if (previous < 0) {
          return 0;
        }

        return Math.min(previous + 1, options.length - 1);
      });

      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();

      setSelectedIndex((previous) => {
        if (options.length === 0) {
          return -1;
        }

        if (previous <= 0) {
          return 0;
        }

        return previous - 1;
      });

      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();

      if (selectedIndex >= 0 && options[selectedIndex]) {
        selectOption(options[selectedIndex]);
      }

      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  };

  const hasValue = Boolean(value);

  return (
    <div
      ref={containerRef}
      className="relative w-full"
      onKeyDown={handleKeyDown}
    >
      {/* =================================================
          TRIGGER
      ================================================= */}

      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setOpen((current) => !current);

          const currentIndex = options.indexOf(value);

          setSelectedIndex(currentIndex >= 0 ? currentIndex : 0);
        }}
        className="
          flex
          h-10
          w-full
          items-center
          justify-between
          gap-2
          rounded-lg
          border-2
          border-[var(--autocomplete-border)]
          bg-[var(--autocomplete-input-bg)]
          px-3
          text-left
          text-sm
          outline-none
          transition-all
          focus:border-[var(--autocomplete-border-focus)]
          disabled:cursor-not-allowed
          disabled:opacity-60
        "
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span
          className={`
            min-w-0
            flex-1
            truncate
            ${
              hasValue
                ? "text-[var(--autocomplete-input-text)]"
                : "text-gray-400"
            }
          `}
        >
          {hasValue ? value : "Seleccioná la instancia"}
        </span>

        <ChevronDown
          className={`
            h-4
            w-4
            shrink-0
            text-[var(--autocomplete-dropdown-bg)]
            transition-transform
            ${open ? "rotate-180" : ""}
          `}
        />
      </button>

      {/* =================================================
          DROPDOWN
      ================================================= */}

      {open && !disabled && (
        <div
          className="
            fixed
            z-50
            overflow-hidden
            rounded-lg
            border-2
            border-[var(--autocomplete-dropdown-border)]
            bg-[var(--autocomplete-dropdown-bg)]
            shadow-md
          "
          style={{
            top: containerRef.current?.getBoundingClientRect().bottom + 1,
            left: containerRef.current?.getBoundingClientRect().left,
            width: containerRef.current?.getBoundingClientRect().width,
          }}
          role="listbox"
        >
          <div
            className={`
              ${options.length > 3 ? "overflow-y-auto" : "overflow-hidden"}
              autocomplete-scroll
            `}
            style={{
              maxHeight: Math.min(options.length, 3) * 48,
            }}
          >
            {options.length === 0 ? (
              <div
                className="
                  px-3
                  py-3
                  text-center
                  text-xs
                  text-[var(--autocomplete-item-secondary-text)]
                "
              >
                No hay instancias disponibles.
              </div>
            ) : (
              options.map((option, index) => {
                const selected = value === option;
                const highlighted = selectedIndex === index;

                return (
                  <button
                    key={option}
                    ref={(element) => {
                      itemRefs.current[index] = element;
                    }}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectOption(option)}
                    className={`
                      group
                      flex
                      h-12
                      w-full
                      cursor-pointer
                      items-center
                      gap-2
                      px-2
                      text-left
                      text-[13px]
                      text-[var(--autocomplete-item-text)]
                      transition-colors
                      ${
                        highlighted || selected
                          ? "bg-[var(--autocomplete-item-hover-bg)]"
                          : "hover:bg-[var(--autocomplete-item-hover-bg)]"
                      }
                    `}
                    role="option"
                    aria-selected={selected}
                  >
                    <span className="min-w-0 flex-1 truncate">{option}</span>

                    {selected && (
                      <Check
                        className="
                          h-4
                          w-4
                          shrink-0
                          text-[var(--autocomplete-item-text)]
                        "
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   MAIN
========================================================= */

export default function MatchGuessForm({
  question,
  selectedTeams = [],
  selectedScorers = [],
  cachedClubs = [],
  cachedNationalTeams = [],
  cachedPlayers = [],
  cachedCompetitions = [],
  selectedAnswer,
  stageOptions = [],
  competition,
  year,
  teamType,
  disabled = false,
  correctFields = {},
  onAnswerChange,
  onYearChange,
  onAddTeam,
  onRemoveTeam,
  onAddScorer,
  onRemoveScorer,
  onSubmit,
}) {
  const [teamInput, setTeamInput] = useState("");
  const [scorerInput, setScorerInput] = useState("");

  if (!question) {
    return null;
  }

  const correct = Boolean(correctFields?.[question.key]);

  /* =======================================================
     TEAM TYPE
  ======================================================= */

  if (question.type === "teamType") {
    const selected = typeof selectedAnswer === "string" ? selectedAnswer : "";

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAnswerChange?.("club")}
            className="
              rounded-xl
              border-2
              border-[var(--white)]
              px-4
              py-3
              font-bold
              text-[var(--white)]
              transition-all
              hover:bg-[var(--white)]
              hover:text-[var(--primary)]
              disabled:cursor-not-allowed
              disabled:opacity-40
            "
            style={
              selected === "club"
                ? {
                    backgroundColor: "var(--white)",
                    color: "var(--primary)",
                  }
                : undefined
            }
          >
            Clubes
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onAnswerChange?.("nationalTeam")}
            className="
              rounded-xl
              border-2
              border-[var(--white)]
              px-4
              py-3
              font-bold
              text-[var(--white)]
              transition-all
              hover:bg-[var(--white)]
              hover:text-[var(--primary)]
              disabled:cursor-not-allowed
              disabled:opacity-40
            "
            style={
              selected === "nationalTeam"
                ? {
                    backgroundColor: "var(--white)",
                    color: "var(--primary)",
                  }
                : undefined
            }
          >
            Selecciones
          </button>
        </div>

        <ConfirmButton disabled={disabled || !selected} onClick={onSubmit} />
      </div>
    );
  }

  /* =======================================================
     TEAMS
  ======================================================= */

  if (question.type === "teams") {
    const selected = Array.isArray(selectedTeams) ? selectedTeams : [];

    const homeFound = Boolean(correctFields?.homeTeam);
    const awayFound = Boolean(correctFields?.awayTeam);

    const foundCount = Number(homeFound) + Number(awayFound);

    const handleTeamSelect = (team) => {
      if (!team) {
        return;
      }

      onAddTeam?.(team);
      setTeamInput("");

      setTimeout(() => {
        onSubmit?.();
      }, 0);
    };

    return (
      <div className="w-full">
        <TeamAutocomplete
          type={teamType}
          value={teamInput}
          onChange={setTeamInput}
          onSelect={handleTeamSelect}
          cachedClubs={cachedClubs}
          cachedNationalTeams={cachedNationalTeams}
          onSubmit={() => {
            if (selected.length > 0) {
              onSubmit?.();
            }
          }}
          disabled={disabled || (homeFound && awayFound)}
        />

        <div className="mt-4">
          <ConfirmButton
            disabled={
              disabled || (homeFound && awayFound) || selected.length === 0
            }
            onClick={onSubmit}
          />
        </div>

        <p
          className="
            mt-2
            text-center
            text-[10px]
            text-[var(--panel-text)]
            opacity-70
          "
        >
          {foundCount === 0 && "Encontrá los dos equipos, uno por uno."}

          {foundCount === 1 && "¡Bien! Ahora encontrá el equipo que falta."}

          {foundCount === 2 && "Encontraste los dos equipos."}
        </p>
      </div>
    );
  }

  /* =======================================================
     TEAM
  ======================================================= */

  if (question.type === "team") {
    const value = getName(selectedAnswer);

    return (
      <div className="w-full">
        <TeamAutocomplete
          type={teamType}
          value={value}
          onChange={(nextValue) => onAnswerChange?.(nextValue)}
          onSelect={(item) => {
            if (item) {
              onAnswerChange?.(item);
            }
          }}
          cachedClubs={cachedClubs}
          cachedNationalTeams={cachedNationalTeams}
          onSubmit={onSubmit}
          disabled={disabled || correct}
        />

        <div className="mt-4">
          <ConfirmButton
            disabled={disabled || correct || !value?.trim()}
            onClick={onSubmit}
          />
        </div>
      </div>
    );
  }

  /* =======================================================
     OPPONENT
  ======================================================= */

  if (question.type === "opponent") {
    const value = getName(selectedAnswer);

    return (
      <div className="w-full">
        <TeamAutocomplete
          type={teamType}
          value={value}
          onChange={(nextValue) => onAnswerChange?.(nextValue)}
          onSelect={(item) => {
            if (item) {
              onAnswerChange?.(item);
            }
          }}
          cachedClubs={cachedClubs}
          cachedNationalTeams={cachedNationalTeams}
          onSubmit={onSubmit}
          disabled={disabled || correct}
        />

        <div className="mt-4">
          <ConfirmButton
            disabled={disabled || correct || !value?.trim()}
            onClick={onSubmit}
          />
        </div>
      </div>
    );
  }

  /* =======================================================
     COMPETITION
  ======================================================= */

  if (question.type === "competition") {
    const value = getName(selectedAnswer);

    return (
      <div className="w-full">
        <CompetitionAutocomplete
          value={value}
          onChange={(nextValue) => onAnswerChange?.(nextValue)}
          onSelect={(item) => {
            if (item) {
              onAnswerChange?.(item);
            }
          }}
          onSubmitTrigger={onSubmit}
          cachedCompetitions={cachedCompetitions}
          isGlobal={true}
          disabled={disabled || correct}
        />

        <div className="mt-4">
          <ConfirmButton
            disabled={disabled || correct || !value?.trim()}
            onClick={onSubmit}
          />
        </div>
      </div>
    );
  }

  /* =======================================================
     STAGE
  ======================================================= */

  if (question.type === "stage") {
    const value =
      typeof selectedAnswer === "string"
        ? selectedAnswer
        : getName(selectedAnswer);

    const cupCompetition = isCupCompetition(competition);

    if (!cupCompetition) {
      return null;
    }

    const options = getStageOptions(competition, stageOptions, value);

    return (
      <div className="w-full">
        <label
          htmlFor="match-stage"
          className="
            mb-2
            block
            text-sm
            font-semibold
            text-[var(--panel-card-text)]
          "
        >
          Instancia del torneo
        </label>

        <StageSelect
          value={value}
          options={options}
          onChange={(nextValue) => onAnswerChange?.(nextValue)}
          disabled={disabled || correct}
        />

        <p
          className="
            mt-1.5
            text-center
            text-[10px]
            text-[var(--panel-text)]
            opacity-70
          "
        >
          Seleccioná la instancia en la que se jugó el partido.
        </p>

        <div className="mt-3">
          <ConfirmButton
            disabled={disabled || correct || !value}
            onClick={onSubmit}
          />
        </div>
      </div>
    );
  }

  /* =======================================================
     DATE / YEAR
  ======================================================= */

  if (question.type === "year") {
    return (
      <DateInput
        value={year}
        onChange={onYearChange}
        onSubmit={onSubmit}
        disabled={disabled || correct}
      />
    );
  }

  /* =======================================================
     SCORERS
  ======================================================= */

  if (question.type === "scorers") {
    const selected = Array.isArray(selectedScorers) ? selectedScorers : [];

    const handlePlayerSelect = (player) => {
      if (!player) {
        return;
      }

      const exists = selected.some((item) => sameEntity(item, player));

      if (exists) {
        return;
      }

      onAddScorer?.(player);
      setScorerInput("");
    };

    return (
      <div className="w-full">
        <PlayerAutocomplete
          value={scorerInput}
          onChange={setScorerInput}
          onPlayerSelect={handlePlayerSelect}
          cachedPlayers={cachedPlayers}
          isGlobal={true}
          disabled={disabled}
        />

        {selected.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {selected.map((player, index) => (
              <button
                key={String(getId(player) || index)}
                type="button"
                disabled={disabled}
                onClick={() => onRemoveScorer?.(player)}
                className="
                  rounded-full
                  bg-[var(--secondary)]
                  px-3
                  py-1.5
                  text-xs
                  font-bold
                  text-[var(--secondary-foreground)]
                  transition-all
                  hover:opacity-80
                  disabled:opacity-50
                "
              >
                {getName(player)} ×
              </button>
            ))}
          </div>
        )}

        <p
          className="
            mt-2
            text-center
            text-[10px]
            text-[var(--panel-text)]
            opacity-70
          "
        >
          Agregá todos los goleadores del equipo objetivo.
        </p>

        <div className="mt-4">
          <ConfirmButton
            disabled={disabled || selected.length === 0}
            onClick={onSubmit}
          />
        </div>
      </div>
    );
  }

  /* =======================================================
     FALLBACK
  ======================================================= */

  const value = getName(selectedAnswer);

  return (
    <div className="w-full">
      <input
        value={value || ""}
        disabled={disabled || correct}
        onChange={(event) => onAnswerChange?.(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && value?.trim()) {
            event.preventDefault();
            onSubmit?.();
          }
        }}
        placeholder="Escribí tu respuesta..."
        className="
          w-full
          rounded-xl
          border-2
          border-[var(--white)]
          bg-[var(--white)]
          px-4
          py-3
          text-[var(--primary)]
          outline-none
          transition-all
          focus:border-[var(--white)]
          disabled:opacity-60
          dark:text-[var(--secondary)]
        "
      />

      <div className="mt-4">
        <ConfirmButton
          disabled={disabled || correct || !value?.trim()}
          onClick={onSubmit}
        />
      </div>
    </div>
  );
}
