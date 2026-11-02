"use client";

import {
  CalendarDays,
  CircleDollarSign,
  CircleHelp,
  Flag,
  Goal,
  HandHelping,
  MapPinned,
  Shield,
  Swords,
  Trophy,
  User,
  UserRound,
} from "lucide-react";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/* =========================================
NORMALIZE
========================================= */

export function normalize(str = "") {
  return String(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

/* =========================================
ENTITY HELPERS
========================================= */

export function getEntityName(entity) {
  if (!entity) {
    return "Desconocido";
  }

  return entity.shortName || entity.fullName || entity.name || "Desconocido";
}

export function getEntityImage(entity) {
  if (!entity) {
    return null;
  }

  return (
    entity.image ||
    entity.profileImage ||
    entity.logo ||
    entity.logoUrl ||
    entity.shieldImage ||
    null
  );
}

export function getEntityFromAnswer(answer) {
  if (!answer || answer.type !== "entity") {
    return null;
  }

  return answer.entity || null;
}

export function getEntityId(answer) {
  if (!answer) {
    return null;
  }

  if (answer.entityId) {
    return String(answer.entityId);
  }

  if (answer.entity?._id) {
    return String(answer.entity._id);
  }

  return null;
}

/* =========================================
MARKET VALUE
========================================= */

export function isMarketValueKey(key = "") {
  const normalizedKey = normalize(key);

  return normalizedKey === "marketvalue" || normalizedKey === "marketvaluepeak";
}

export function formatMarketValue(value) {
  if (value === undefined || value === null || value === "") {
    return "";
  }

  const text = String(value).trim();

  if (!text) {
    return "";
  }

  return text.startsWith("$") ? text : `$${text}`;
}

export function formatValueLabel(key, label = "") {
  const normalizedKey = normalize(key);
  const normalizedLabel = normalize(label);

  if (
    normalizedKey === "marketvalue" ||
    normalizedLabel === "valor de mercado actual"
  ) {
    return "Valor actual";
  }

  if (
    normalizedKey === "marketvaluepeak" ||
    normalizedLabel === "valor de mercado maximo"
  ) {
    return "Valor máx";
  }

  return label;
}

/* =========================================
DATE
========================================= */

export function formatDate(value) {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(date)
    .replace(/\./g, "");
}

/* =========================================
NATIONALITIES
========================================= */

export function getNationalities(value) {
  if (!value) {
    return [];
  }

  if (Array.isArray(value)) {
    return value.filter(Boolean);
  }

  if (typeof value === "object") {
    return [value];
  }

  return [];
}

export function getFlagUrl(code) {
  if (!code) {
    return null;
  }

  return `https://flagcdn.com/${String(code).toLowerCase()}.svg`;
}

export function getNationalityNames(value) {
  return getNationalities(value)
    .map((nationality) => {
      if (typeof nationality === "string") {
        return nationality;
      }

      return nationality?.name || nationality?.code || "";
    })
    .filter(Boolean);
}

/* =========================================
CONFEDERATIONS
========================================= */

const CONFEDERATION_ALIASES = {
  uefa: "uefa",
  conmebol: "conmebol",
  conmebols: "conmebol",
  concacaf: "concacaf",
  caf: "caf",
  afc: "afc",
  ofc: "ofc",

  "union of european football associations": "uefa",
  "south american football confederation": "conmebol",
  "confederacion sudamericana de futbol": "conmebol",
  "confederation of north central american and caribbean association football":
    "concacaf",
  "confederation of african football": "caf",
  "asian football confederation": "afc",
  "oceania football confederation": "ofc",
};

const CONFEDERATION_NAMES = {
  uefa: "UEFA",
  conmebol: "CONMEBOL",
  concacaf: "CONCACAF",
  caf: "CAF",
  afc: "AFC",
  ofc: "OFC",
};

export function getConfederationCode(value) {
  if (!value) {
    return null;
  }

  const rawValue =
    typeof value === "object"
      ? value.code ||
        value.slug ||
        value.shortName ||
        value.name ||
        value.label ||
        ""
      : value;

  const normalizedValue = normalize(rawValue)
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (CONFEDERATION_ALIASES[normalizedValue]) {
    return CONFEDERATION_ALIASES[normalizedValue];
  }

  const compactValue = normalizedValue.replace(/[^a-z0-9]/g, "");

  if (CONFEDERATION_ALIASES[compactValue]) {
    return CONFEDERATION_ALIASES[compactValue];
  }

  return null;
}

export function getConfederationLogoUrl(value) {
  const code = getConfederationCode(value);

  if (!code) {
    return null;
  }

  return `/images/confederations/${code}.png`;
}

export function getConfederationName(value) {
  const code = getConfederationCode(value);

  if (code) {
    return CONFEDERATION_NAMES[code];
  }

  if (typeof value === "object" && value) {
    return value.name || value.shortName || value.code || "";
  }

  return value ? String(value) : "";
}

/* =========================================
VALUE ICON
========================================= */

export function getValueIcon(data, size = "w-3.5 h-3.5") {
  if (!data) {
    return <CircleHelp className={size} />;
  }

  const key = normalize(data.key || "");

  switch (key) {
    case "goals":
      return <Goal className={size} />;

    case "appearances":
    case "matches":
      return <Swords className={size} />;

    case "assists":
    case "assistance":
      return <HandHelping className={size} />;

    case "marketvalue":
    case "marketvaluepeak":
      return <CircleDollarSign className={size} />;

    case "birthdate":
    case "debut":
    case "retirement":
    case "deathdate":
      return <CalendarDays className={size} />;

    case "positions":
    case "position":
      return <UserRound className={size} />;

    case "nationalities":
    case "nationality":
      return <Flag className={size} />;

    case "country":
      return <MapPinned className={size} />;

    case "confederation":
    case "manual":
    default:
      return <CircleHelp className={size} />;
  }
}

/* =========================================
ENTITY ICON
========================================= */

export function getEntityIcon(entityType, size = "w-3.5 h-3.5") {
  switch (entityType) {
    case "player":
    case "coach":
      return <User className={size} />;

    case "club":
      return <Shield className={size} />;

    case "competition":
      return <Trophy className={size} />;

    case "nationalTeam":
      return <Flag className={size} />;

    default:
      return <CircleHelp className={size} />;
  }
}

/* =========================================
VALUE FORMAT
========================================= */

export function formatValue(data) {
  if (!data) {
    return "";
  }

  const key = normalize(data.key || "");

  if (
    key === "birthdate" ||
    key === "debut" ||
    key === "retirement" ||
    key === "deathdate"
  ) {
    return formatDate(data.value);
  }

  if (key === "nationalities" || key === "nationality") {
    return getNationalityNames(data.value).join(", ");
  }

  if (key === "confederation") {
    return getConfederationName(data.value);
  }

  if (isMarketValueKey(key)) {
    return formatMarketValue(data.value);
  }

  if (Array.isArray(data.value)) {
    return data.value
      .map((item) =>
        typeof item === "object"
          ? item?.name || item?.code || ""
          : String(item),
      )
      .filter(Boolean)
      .join(", ");
  }

  if (data.value === undefined || data.value === null) {
    return "";
  }

  if (typeof data.value === "object") {
    return data.value.name || data.value.shortName || data.value.code || "";
  }

  return String(data.value);
}

/* =========================================
PRIMARY VALUE
========================================= */

export function getPrimaryValueData(primaryValue, rankingLabel = "") {
  if (!primaryValue) {
    return {
      key: "",
      icon: <CircleHelp className="w-3.5 h-3.5" />,
      value: "",
      label: rankingLabel || "",
    };
  }

  const key = normalize(primaryValue.key || "");

  return {
    key: primaryValue.key || "",
    icon: getValueIcon(primaryValue),
    value:
      primaryValue.value !== undefined && primaryValue.value !== null
        ? isMarketValueKey(key)
          ? formatMarketValue(primaryValue.value)
          : key === "confederation"
            ? getConfederationName(primaryValue.value)
            : String(primaryValue.value)
        : "",
    label: formatValueLabel(key, primaryValue.label || rankingLabel || ""),
  };
}

/* Compatibilidad con el formato que usaba TopEndScreen. */

export function getPrimaryValue(entry) {
  if (!entry?.primaryValue) {
    return null;
  }

  return getPrimaryValueData(entry.primaryValue, "");
}

/* =========================================
HINT DATA
========================================= */

export function getHintData(hint) {
  if (!hint) {
    return {
      type: "value",
      icon: <CircleHelp className="w-3.5 h-3.5" />,
      image: null,
      flags: [],
      text: "?",
    };
  }

  /* ENTITY */

  if (hint.type === "entity") {
    const entity = hint.entity;

    if (!entity) {
      return {
        type: "entity",
        icon: getEntityIcon(hint.entityType),
        image: null,
        flags: [],
        text: "?",
      };
    }

    return {
      type: "entity",
      icon: getEntityIcon(hint.entityType),
      image: getEntityImage(entity),
      flags: [],
      text: getEntityName(entity),
    };
  }

  /* VALUE */

  const key = normalize(hint.key || "");
  const value = formatValue(hint);
  const label = formatValueLabel(key, hint.label || "");

  /* NATIONALITIES */

  if (key === "nationalities" || key === "nationality") {
    const nationalities = getNationalities(hint.value);

    return {
      type: "nationalities",
      icon: <Flag className="w-3.5 h-3.5" />,
      image: null,
      flags: nationalities
        .map((nationality) => {
          if (typeof nationality === "string") {
            return {
              code: "",
              name: nationality,
              url: null,
            };
          }

          return {
            code: nationality?.code,
            name: nationality?.name || nationality?.code || "",
            url: getFlagUrl(nationality?.code),
          };
        })
        .filter((item) => item.url),
      text:
        getNationalityNames(hint.value).join(", ") || label || "Nacionalidad",
    };
  }

  /* CONFEDERATION */

  if (key === "confederation") {
    return {
      type: "confederation",
      icon: <CircleHelp className="w-3.5 h-3.5" />,
      image: getConfederationLogoUrl(hint.value),
      flags: [],
      text: value || label || "Confederación",
    };
  }

  return {
    type: "value",
    icon: getValueIcon(hint),
    image: null,
    flags: [],
    text: label && value ? `${label}: ${value}` : value || label || "?",
  };
}

/* =========================================
REVEAL DATA
========================================= */

export function getRevealData(reveal) {
  if (!reveal) {
    return {
      type: "value",
      icon: <CircleHelp className="w-4 h-4" />,
      image: null,
      flags: [],
      label: "",
      value: "",
      text: "",
    };
  }

  /* ENTITY */

  if (reveal.type === "entity") {
    const entity = reveal.entity;

    if (!entity) {
      return {
        type: "entity",
        icon: getEntityIcon(reveal.entityType, "w-4 h-4"),
        image: null,
        flags: [],
        label: "",
        value: "",
        text: "?",
      };
    }

    return {
      type: "entity",
      icon: getEntityIcon(reveal.entityType, "w-4 h-4"),
      image: getEntityImage(entity),
      flags: [],
      label: "",
      value: "",
      text: getEntityName(entity),
    };
  }

  /* VALUE */

  const key = normalize(reveal.key || "");
  const value = formatValue(reveal);
  const label = formatValueLabel(key, reveal.label || "");

  /* NATIONALITIES */

  if (key === "nationalities" || key === "nationality") {
    const nationalities = getNationalities(reveal.value);
    const nationalityText = getNationalityNames(reveal.value).join(", ");

    return {
      type: "nationalities",
      icon: <Flag className="w-4 h-4" />,
      image: null,
      flags: nationalities
        .map((nationality) => {
          if (typeof nationality === "string") {
            return {
              code: "",
              name: nationality,
              url: null,
            };
          }

          return {
            code: nationality?.code,
            name: nationality?.name || nationality?.code || "",
            url: getFlagUrl(nationality?.code),
          };
        })
        .filter((item) => item.url),
      label: label || "Nacionalidad",
      value: nationalityText,
      text: nationalityText || label || "Nacionalidad",
    };
  }

  /* CONFEDERATION */

  if (key === "confederation") {
    return {
      type: "confederation",
      icon: <CircleHelp className="w-4 h-4" />,
      image: getConfederationLogoUrl(reveal.value),
      flags: [],
      label: label || "Confederación",
      value: value || "",
      text: value || label || "Confederación",
    };
  }

  return {
    type: "value",
    icon: getValueIcon(reveal, "w-4 h-4"),
    image: null,
    flags: [],
    label,
    value,
    text: value || label || "?",
  };
}

/* =========================================
ROW INFO TOOLTIP
========================================= */

export function TopRowInfoTooltip({ reveals, children }) {
  if (!Array.isArray(reveals) || reveals.length === 0) {
    return children;
  }

  const data = reveals
    .map(getRevealData)
    .filter((item) => item && (item.text || item.value));

  if (data.length === 0) {
    return children;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>

      <TooltipContent
        side="top"
        align="center"
        sideOffset={8}
        className="z-50 max-w-[300px] rounded-xl border border-white/10 bg-[var(--navbar-tooltip-bg)] px-3 py-2.5 text-[var(--navbar-tooltip-text)] shadow-2xl"
      >
        <div className="flex flex-col gap-2">
          <div className="text-[10px] font-black uppercase tracking-wide opacity-80">
            Información
          </div>

          {data.map((item, index) => (
            <div
              key={`top-row-info-${index}`}
              className="flex items-center gap-2 text-sm"
            >
              {item.type === "nationalities" && item.flags.length > 0 ? (
                <div
                  className="
                  flex
                  items-center
                  gap-1
                  shrink-0
                "
                >
                  {item.flags.map((flag, flagIndex) => (
                    <img
                      key={`${flag.code}-${flagIndex}`}
                      src={flag.url}
                      alt={flag.name}
                      title={flag.name}
                      className="
                          w-5
                          h-3.5
                          rounded-sm
                          object-cover
                        "
                      loading="lazy"
                      decoding="async"
                    />
                  ))}
                </div>
              ) : item.image ? (
                <img
                  src={item.image}
                  alt={item.text}
                  className="
                    w-4
                    h-4
                    rounded-full
                    object-cover
                    shrink-0
                  "
                  loading="lazy"
                  decoding="async"
                />
              ) : item.icon ? (
                <span
                  className="shrink-0"
                  style={{ color: "var(--top-hint-icon)" }}
                >
                  {item.icon}
                </span>
              ) : null}

              <span className="font-semibold leading-tight">
                {item.type === "entity"
                  ? item.text
                  : item.label && item.value
                    ? `${item.label}: ${item.value}`
                    : item.text}
              </span>
            </div>
          ))}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

/* =========================================
HINT LIST
========================================= */

export function TopHints({
  hints = [],
  entryId = "entry",
  interactive = false,
}) {
  if (!Array.isArray(hints) || hints.length === 0) {
    return null;
  }

  return (
    <div className="flex items-center gap-1">
      {hints.map((hint, hintIndex) => {
        const hintData = getHintData(hint);

        const content = (
          <div
            className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-2xl border shadow-md ${
              interactive
                ? "cursor-pointer transition-all duration-300 hover:scale-105"
                : "cursor-default"
            }`}
            style={{
              backgroundColor: "var(--top-hint-bg)",
              borderColor: "var(--top-hint-border)",
            }}
          >
            {hintData.type === "nationalities" && hintData.flags.length > 0 ? (
              <div className="flex items-center justify-center gap-0">
                {hintData.flags.slice(0, 2).map((flag, flagIndex) => (
                  <img
                    key={`${flag.code || flag.name}-${flagIndex}`}
                    src={flag.url}
                    alt={flag.name}
                    title={flag.name}
                    className="h-[13px] w-[18px] rounded-sm border border-black/20 object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                ))}
              </div>
            ) : hintData.image ? (
              <img
                src={hintData.image}
                alt={hintData.text}
                title={hintData.text}
                className={`${
                  hintData.type === "confederation"
                    ? "h-6 w-6 object-contain"
                    : "h-5 w-5 rounded-full object-cover"
                }`}
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div style={{ color: "var(--top-hint-icon)" }}>
                {hintData.icon || <CircleHelp className="h-3.5 w-3.5" />}
              </div>
            )}
          </div>
        );

        return (
          <Tooltip key={`${entryId}-hint-${hintIndex}`}>
            <TooltipTrigger asChild>{content}</TooltipTrigger>

            <TooltipContent className="rounded-xl border border-white/10 bg-[var(--navbar-tooltip-bg)] px-3 py-2 text-center text-[var(--navbar-tooltip-text)] shadow-2xl">
              <span className="text-sm font-semibold">{hintData.text}</span>
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}

/* =========================================
TOP ROW
========================================= */

export function TopRow({
  entry,
  visible = false,
  showAnswer = false,
  rankingLabel = "",
  reveals = [],
  hints = [],
  entryId = "entry",
  interactiveHints = false,
}) {
  const entity = entry?.entity || null;
  const primaryValue = entry?.primaryValue || null;
  const primaryData = getPrimaryValueData(primaryValue, rankingLabel);

  const shouldShowInfo = visible || showAnswer;
  const hasRevealHover = shouldShowInfo && reveals.length > 0;

  return (
    <div className="w-full">
      <div className="flex items-center justify-center gap-1.5">
        <TopRowInfoTooltip reveals={shouldShowInfo ? reveals : []}>
          <div
            className={`relative flex min-h-[38px] w-full max-w-[450px] items-center gap-2 rounded-2xl border px-2 py-1 shadow-md transition-all duration-300 ${
              hasRevealHover ? "hover:scale-[1.01]" : ""
            }`}
            style={{
              backgroundColor: visible
                ? "var(--top-row-revealed-bg)"
                : "var(--top-row-bg)",
              borderColor: visible
                ? "var(--top-row-revealed-border)"
                : "var(--top-row-border)",
            }}
          >
            {/* POSITION */}

            <div
              className="flex h-[22px] w-[30px] min-w-[30px] shrink-0 items-center justify-center rounded-md text-[12px] font-black tabular-nums"
              style={{
                backgroundColor: visible
                  ? "var(--top-rank-revealed-bg)"
                  : "var(--top-rank-bg)",
                color: "var(--top-text)",
              }}
            >
              <span className="leading-none">#{entry?.position}</span>
            </div>

            {/* IMAGE */}
            <div
              className="flex h-8 w-8 min-h-8 min-w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border p-0.5"
              style={{
                backgroundColor: "var(--top-image-bg)",
                borderColor: "var(--top-image-border)",
              }}
            >
              {(showAnswer || visible) && getEntityImage(entity) ? (
                <img
                  src={getEntityImage(entity)}
                  alt={getEntityName(entity)}
                  className="block h-full w-full object-contain"
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <div
                  className="flex h-full w-full items-center justify-center text-[9px] font-black opacity-60"
                  style={{ color: "var(--top-hidden-text)" }}
                >
                  ?
                </div>
              )}
            </div>

            {/* NAME */}

            <div className="min-w-0 flex-1">
              <div
                className="truncate text-[11px] font-bold leading-none"
                style={{
                  color:
                    showAnswer || visible
                      ? "var(--top-text)"
                      : "var(--top-hidden-text)",
                }}
              >
                {showAnswer || visible ? getEntityName(entity) : ""}
              </div>
            </div>

            {/* PRIMARY VALUE */}

            <div
              className="flex shrink-0 items-center gap-1 whitespace-nowrap font-black leading-none"
              style={{
                color:
                  showAnswer || visible
                    ? "var(--top-stat-text)"
                    : "var(--top-hidden-text)",
              }}
            >
              {showAnswer || visible ? (
                primaryValue ? (
                  <>
                    {primaryData.icon && (
                      <span className="flex items-center">
                        {primaryData.icon}
                      </span>
                    )}

                    <span className="text-[12px]">{primaryData.value}</span>

                    {primaryData.label && (
                      <span className="text-[11px]">{primaryData.label}</span>
                    )}
                  </>
                ) : (
                  <span className="text-[12px]">—</span>
                )
              ) : (
                <span className="mr-3 text-[12px]">?</span>
              )}
            </div>
          </div>
        </TopRowInfoTooltip>

        <TopHints
          hints={hints}
          entryId={entryId}
          interactive={interactiveHints}
        />
      </div>
    </div>
  );
}

/* =========================================
TOOLTIP PROVIDER
========================================= */

export function TopTooltipProvider({ children }) {
  return <TooltipProvider delayDuration={0}>{children}</TooltipProvider>;
}
