// =========================================================
// components/coach-autocomplete.js
// =========================================================

"use client";

import AutocompleteBase from "./base-autocomplete";

export default function CoachAutocomplete(props) {
  return (
    <AutocompleteBase
      {...props}
      cachedItems={props.cachedCoaches}
      fetchFn={props.fetchCoaches}
      onSelect={props.onCoachSelect}
      getItemLabel={(coach) =>
        coach?.fullName || coach?.shortName || coach?.name || ""
      }
      getItemImage={(coach) =>
        coach?.profileImage || coach?.image || coach?.photo || ""
      }
      getItemMeta={() => "Director Técnico"}
    />
  );
}
