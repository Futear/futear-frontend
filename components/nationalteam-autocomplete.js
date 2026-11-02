// =========================================================
// components/national-team-autocomplete.js
// =========================================================

"use client";

import AutocompleteBase from "./base-autocomplete";

export default function NationalTeamAutocomplete(props) {
  return (
    <AutocompleteBase
      {...props}
      cachedItems={props.cachedNationalTeams}
      fetchFn={props.fetchTeams}
      onSelect={props.onSelect}
      getItemLabel={(team) =>
        team?.name || team?.shortName || team?.fullName || ""
      }
      getItemImage={(team) => team?.logoUrl || team?.logo || team?.image || ""}
      getItemMeta={(team) => {
        const confederation = team?.confederation;

        if (typeof confederation === "string") {
          return confederation || "Selección";
        }

        if (confederation && typeof confederation === "object") {
          return (
            confederation?.name ||
            confederation?.shortName ||
            confederation?.code ||
            "Selección"
          );
        }

        return team?.region || team?.continent || "Selección";
      }}
    />
  );
}
