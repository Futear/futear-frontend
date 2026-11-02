// =========================================================
// components/competition-autocomplete.js
// =========================================================

"use client";

import AutocompleteBase from "./base-autocomplete";

export default function CompetitionAutocomplete(props) {
  return (
    <AutocompleteBase
      {...props}
      cachedItems={props.cachedCompetitions}
      fetchFn={props.fetchCompetitions}
      onSelect={props.onSelect}
      getItemLabel={(competition) =>
        competition?.shortName ||
        competition?.name ||
        competition?.fullName ||
        ""
      }
      getItemImage={(competition) =>
        competition?.logoUrl ||
        competition?.image ||
        competition?.icon ||
        competition?.logo ||
        ""
      }
      getItemMeta={(competition) => {
        const country = competition?.country;

        if (typeof country === "string") {
          return (
            country || competition?.region || competition?.type || "Competición"
          );
        }

        if (country && typeof country === "object") {
          return (
            country?.name ||
            country?.shortName ||
            country?.code ||
            competition?.region ||
            competition?.type ||
            "Competición"
          );
        }

        return competition?.region || competition?.type || "Competición";
      }}
    />
  );
}
