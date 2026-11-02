// =========================================================
// components/base-autocomplete.js
// =========================================================

"use client";

import { useState, useEffect, useRef, useMemo } from "react";

import { CircleQuestionMark } from "lucide-react";

// =========================================================
// HELPERS
// =========================================================

function normalizeText(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[''´]/g, "")
    .replace(/[^a-z0-9\s]/gi, "")
    .toLowerCase()
    .trim();
}

function toSafeText(value, fallback = "") {
  if (value === null || value === undefined) {
    return fallback;
  }

  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => toSafeText(item))
      .filter(Boolean)
      .join(", ");
  }

  if (typeof value === "object") {
    return (
      value?.name ||
      value?.shortName ||
      value?.fullName ||
      value?.title ||
      value?.label ||
      value?.code ||
      value?.value ||
      ""
    );
  }

  return fallback;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function highlightMatches(name, query) {
  const safeName = toSafeText(name);
  const safeQuery = toSafeText(query);

  if (!safeQuery || !safeName) {
    return escapeHtml(safeName);
  }

  const normalizedName = safeName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const normalizedQuery = safeQuery
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const index = normalizedName
    .toLowerCase()
    .indexOf(normalizedQuery.toLowerCase());

  if (index === -1) {
    return escapeHtml(safeName);
  }

  let originalIndex = 0;
  let normalizedIndex = 0;

  let start = null;
  let end = null;

  while (originalIndex < safeName.length) {
    const char = safeName[originalIndex];

    const normalizedChar = char
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    if (normalizedIndex === index) {
      start = originalIndex;
    }

    normalizedIndex += normalizedChar.length;

    if (normalizedIndex >= index + normalizedQuery.length) {
      end = originalIndex + 1;
      break;
    }

    originalIndex++;
  }

  if (start === null || end === null) {
    return escapeHtml(safeName);
  }

  return (
    escapeHtml(safeName.slice(0, start)) +
    `<span class="autocomplete-highlight">` +
    escapeHtml(safeName.slice(start, end)) +
    `</span>` +
    escapeHtml(safeName.slice(end))
  );
}

function getItemKey(item, index) {
  return (
    item?._id ||
    item?.id ||
    item?.entityId ||
    item?.entity?._id ||
    item?.entity?.id ||
    `${toSafeText(
      item?.shortName || item?.name || item?.fullName || item?.title,
    )}-${index}`
  );
}

// =========================================================
// SEARCH SCORE
// =========================================================

function getSearchScore(item, normalizedQuery, getLabel) {
  const label = normalizeText(getLabel(item));

  if (!label || !normalizedQuery) {
    return 0;
  }

  let score = 0;

  /* =======================================================
     MATCH
  ======================================================= */

  // Coincidencia exacta
  if (label === normalizedQuery) {
    score += 100000;
  }

  // Empieza exactamente por la búsqueda
  else if (label.startsWith(normalizedQuery)) {
    score += 10000;
  }

  // Alguna palabra empieza por la búsqueda
  else if (
    label.split(/\s+/).some((word) => word.startsWith(normalizedQuery))
  ) {
    score += 5000;
  }

  // Contiene la búsqueda
  else if (label.includes(normalizedQuery)) {
    score += 1000;
  }

  /* =======================================================
     POPULARITY
  ======================================================= */

  /*
   * Popularity solamente funciona como
   * ranking secundario.
   *
   * Nunca debe superar una diferencia
   * importante de relevancia textual.
   */
  score += Number(item?.popularity) || 0;

  return score;
}

// =========================================================
// COMPONENT
// =========================================================

export default function AutocompleteBase({
  value,
  onChange,
  onSelect,

  placeholder,
  disabled = false,
  autoFocus = false,
  className = "",

  onValidSelectionChange,
  onSubmitTrigger,

  cachedItems = [],

  /*
   * false:
   *   únicamente cache local.
   *
   * true:
   *   únicamente búsqueda remota/global.
   */
  useGlobalSearch = false,

  fetchFn = null,

  getItemLabel,
  getItemImage,
  getItemMeta,
}) {
  /* =======================================================
     SAFE VALUE
  ======================================================= */

  const safeValue = typeof value === "string" ? value : toSafeText(value);

  /* =======================================================
     SAFE GETTERS
  ======================================================= */

  const safeGetLabel = (item) => {
    try {
      return toSafeText(getItemLabel?.(item), "");
    } catch {
      return "";
    }
  };

  const safeGetImage = (item) => {
    try {
      const image = getItemImage?.(item);

      return typeof image === "string" ? image : "";
    } catch {
      return "";
    }
  };

  const safeGetMeta = (item) => {
    try {
      return toSafeText(getItemMeta?.(item), "");
    } catch {
      return "";
    }
  };

  /* =======================================================
     LOCAL CACHE
  ======================================================= */

  const safeCached = useMemo(() => {
    /*
     * MUY IMPORTANTE:
     *
     * Si estamos en global, el cache local
     * no forma parte de la búsqueda.
     */
    if (useGlobalSearch) {
      return [];
    }

    const items = Array.isArray(cachedItems) ? cachedItems : [];

    return items.filter(Boolean).map((item) => ({
      ...item,

      /*
       * PlayerAutocomplete usa shortName
       * como getItemLabel.
       */
      _normalized: normalizeText(safeGetLabel(item)),
    }));
  }, [cachedItems, getItemLabel, useGlobalSearch]);

  /* =======================================================
     STATE
  ======================================================= */

  const [suggestions, setSuggestions] = useState([]);

  const [showSuggestions, setShowSuggestions] = useState(false);

  const [selectedIndex, setSelectedIndex] = useState(-1);

  const [selectedItem, setSelectedItem] = useState(null);

  const [hasEnteredOnce, setHasEnteredOnce] = useState(false);

  /* =======================================================
     REFS
  ======================================================= */

  const containerRef = useRef(null);

  const inputRef = useRef(null);

  const itemRefs = useRef([]);

  const abortRef = useRef(null);

  const debounceRef = useRef(null);

  /*
   * Evita llamar continuamente al callback
   * con el mismo valor.
   *
   * Esto también protege Career contra:
   *
   * effect
   * → dispatch(false)
   * → render
   * → effect
   * → dispatch(false)
   * → ...
   */
  const lastValidityRef = useRef(null);

  itemRefs.current = [];

  /* =======================================================
     AUTO FOCUS
  ======================================================= */

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  /* =======================================================
     VALID SELECTION
  ======================================================= */

  useEffect(() => {
    const valid = Boolean(selectedItem);

    if (lastValidityRef.current === valid) {
      return;
    }

    lastValidityRef.current = valid;

    onValidSelectionChange?.(valid);
  }, [selectedItem, onValidSelectionChange]);

  /* =======================================================
     SEARCH
  ======================================================= */

  useEffect(() => {
    const query = safeValue.trim();

    /* -------------------------------------------------------
       MENOS DE 3 CARACTERES
    ------------------------------------------------------- */

    if (query.length < 3) {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }

      setSuggestions([]);
      setShowSuggestions(false);
      setSelectedItem(null);
      setHasEnteredOnce(false);
      setSelectedIndex(-1);

      return;
    }

    /* -------------------------------------------------------
       YA SELECCIONADO
    ------------------------------------------------------- */

    if (hasEnteredOnce && selectedItem) {
      return;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(async () => {
      const normalizedQuery = normalizeText(query);

      /* ===================================================
           CANCEL PREVIOUS REQUEST
        =================================================== */

      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }

      /* ===================================================
           GLOBAL SEARCH
        =================================================== */

      if (useGlobalSearch) {
        /*
         * GLOBAL NO USA cachedItems.
         *
         * La búsqueda va directamente al Worker.
         */
        if (typeof fetchFn !== "function") {
          setSuggestions([]);
          setShowSuggestions(false);
          setSelectedIndex(-1);
          return;
        }

        const controller = new AbortController();

        abortRef.current = controller;

        try {
          const matches = await fetchFn({
            query,
            signal: controller.signal,
          });

          if (controller.signal.aborted) {
            return;
          }

          const safeMatches = Array.isArray(matches)
            ? matches.filter(Boolean)
            : [];

          setSuggestions(safeMatches.slice(0, 10));

          setShowSuggestions(safeMatches.length > 0);

          setSelectedIndex(-1);
        } catch (error) {
          if (error?.name === "AbortError") {
            return;
          }

          console.error("Autocomplete backend error:", error);

          setSuggestions([]);
          setShowSuggestions(false);
          setSelectedIndex(-1);
        }

        return;
      }

      /* ===================================================
           LOCAL SEARCH
        =================================================== */

      const localMatches = safeCached
        .filter((item) => item._normalized.includes(normalizedQuery))
        .sort(
          (a, b) =>
            getSearchScore(b, normalizedQuery, safeGetLabel) -
            getSearchScore(a, normalizedQuery, safeGetLabel),
        )
        .slice(0, 10);

      setSuggestions(localMatches);

      setShowSuggestions(localMatches.length > 0);

      setSelectedIndex(-1);
    }, 350);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }

      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
  }, [
    safeValue,
    safeCached,
    useGlobalSearch,
    fetchFn,
    hasEnteredOnce,
    selectedItem,
  ]);

  /* =======================================================
     INPUT CHANGE
  ======================================================= */

  const handleInputChange = (event) => {
    const nextValue = event.target.value;

    onChange?.(nextValue);

    setSelectedIndex(-1);
    setHasEnteredOnce(false);
    setSelectedItem(null);
  };

  /* =======================================================
     SELECT
  ======================================================= */

  const handleSelect = (item) => {
    if (!item) {
      return;
    }

    const label = safeGetLabel(item);

    onChange?.(label);
    onSelect?.(item);

    setSelectedItem(item);
    setShowSuggestions(false);
    setSuggestions([]);
    setSelectedIndex(-1);
    setHasEnteredOnce(true);
  };

  /* =======================================================
     KEYBOARD SCROLL
  ======================================================= */

  useEffect(() => {
    if (selectedIndex >= 0 && itemRefs.current[selectedIndex]) {
      itemRefs.current[selectedIndex].scrollIntoView({
        block: "nearest",
      });
    }
  }, [selectedIndex]);

  /* =======================================================
     KEYBOARD
  ======================================================= */

  const handleKeyDown = (event) => {
    /* -------------------------------------------------------
       ENTER SOBRE ELEMENTO YA SELECCIONADO
    ------------------------------------------------------- */

    if (event.key === "Enter" && selectedItem && onSubmitTrigger) {
      event.preventDefault();

      onSubmitTrigger();

      return;
    }

    /* -------------------------------------------------------
       NO HAY SUGERENCIAS
    ------------------------------------------------------- */

    if (!showSuggestions || suggestions.length === 0) {
      return;
    }

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();

        setSelectedIndex((previous) =>
          previous < suggestions.length - 1 ? previous + 1 : previous,
        );

        break;

      case "ArrowUp":
        event.preventDefault();

        setSelectedIndex((previous) => (previous > 0 ? previous - 1 : 0));

        break;

      case "Enter":
        event.preventDefault();

        if (selectedIndex >= 0 && suggestions[selectedIndex]) {
          handleSelect(suggestions[selectedIndex]);
        } else if (suggestions.length === 1) {
          handleSelect(suggestions[0]);
        }

        break;

      case "Escape":
        event.preventDefault();

        setShowSuggestions(false);
        setSelectedIndex(-1);

        break;

      default:
        break;
    }
  };

  /* =======================================================
     BLUR
  ======================================================= */

  const handleBlur = () => {
    setTimeout(() => {
      setShowSuggestions(false);
    }, 120);
  };

  /* =======================================================
     UI
  ======================================================= */

  const ITEM_HEIGHT = 48;
  const MAX_VISIBLE_ITEMS = 3;

  const shouldScroll = suggestions.length > MAX_VISIBLE_ITEMS;

  const maxHeight =
    Math.min(suggestions.length, MAX_VISIBLE_ITEMS) * ITEM_HEIGHT;

  return (
    <div className="relative" ref={containerRef}>
      {/* =================================================
          INPUT
      ================================================= */}

      <input
        ref={inputRef}
        type="text"
        value={safeValue}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        onFocus={() => {
          if (safeValue.trim().length >= 3 && suggestions.length > 0) {
            setShowSuggestions(true);
          }
        }}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        className={`w-full p-2 border-2 border-[var(--autocomplete-border)] rounded-lg bg-[var(--autocomplete-input-bg)] text-[var(--autocomplete-input-text)] text-sm md:text-base focus:border-[var(--autocomplete-border-focus)] focus:outline-none ${className}`}
      />

      {/* =================================================
          DROPDOWN
      ================================================= */}

      {showSuggestions &&
        suggestions.length > 0 &&
        !hasEnteredOnce &&
        inputRef.current && (
          <div
            className="fixed z-50 border-2 rounded-lg shadow-md overflow-hidden bg-[var(--autocomplete-dropdown-bg)] border-[var(--autocomplete-dropdown-border)]"
            style={{
              top: inputRef.current.getBoundingClientRect().bottom + 1,

              left: inputRef.current.getBoundingClientRect().left,

              width: inputRef.current.offsetWidth,
            }}
          >
            <div
              className={`${
                shouldScroll ? "overflow-y-auto" : "overflow-hidden"
              } autocomplete-scroll`}
              style={{
                maxHeight,
              }}
            >
              {suggestions.map((item, index) => {
                const label = safeGetLabel(item);

                const image = safeGetImage(item);

                const meta = safeGetMeta(item);

                return (
                  <div
                    key={getItemKey(item, index)}
                    ref={(element) => {
                      itemRefs.current[index] = element;
                    }}
                    className={`group flex items-center gap-2 py-1.5 px-2 cursor-pointer transition-colors ${
                      selectedIndex === index
                        ? "bg-[var(--autocomplete-item-hover-bg)]"
                        : "hover:bg-[var(--autocomplete-item-hover-bg)]"
                    }`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => handleSelect(item)}
                  >
                    {/* IMAGE */}

                    <div className="w-7 h-7 rounded-full overflow-hidden bg-[var(--avatar-bg)] flex-shrink-0">
                      {image ? (
                        <img
                          src={image}
                          alt={label}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <CircleQuestionMark className="w-3.5 h-3.5 text-[var(--placeholder-icon)]" />
                        </div>
                      )}
                    </div>

                    {/* TEXT */}

                    <div className="flex-1 min-w-0">
                      <div
                        className="font-medium text-[13px] text-[var(--autocomplete-item-text)] [&_.autocomplete-highlight]:bg-[var(--secondary)] dark:[&_.autocomplete-highlight]:bg-[var(--primary)] group-hover:[&_.autocomplete-highlight]:bg-[var(--primary)] dark:group-hover:[&_.autocomplete-highlight]:bg-[var(--secondary)]"
                        dangerouslySetInnerHTML={{
                          __html: highlightMatches(label, safeValue),
                        }}
                      />

                      {meta && (
                        <div className="text-[10px] text-[var(--autocomplete-item-secondary-text)]">
                          {meta}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
    </div>
  );
}
