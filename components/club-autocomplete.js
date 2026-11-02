// =========================================================
// components/club-autocomplete.js
// =========================================================

"use client";

import AutocompleteBase from "./base-autocomplete";

export default function ClubAutocomplete(props) {
  return (
    <AutocompleteBase
      {...props}
      cachedItems={props.cachedClubs}
      fetchFn={props.fetchClubs}
      onSelect={props.onSelect}
      getItemLabel={(club) =>
        club?.shortName || club?.name || club?.fullName || ""
      }
      getItemImage={(club) => club?.logoUrl || club?.logo || club?.image || ""}
      getItemMeta={(club) => {
        const country = club?.country;

        if (typeof country === "string") {
          return country || "Club";
        }

        if (country && typeof country === "object") {
          return country?.name || country?.shortName || country?.code || "Club";
        }

        return club?.region || club?.confederation || "Club";
      }}
    />
  );
}
