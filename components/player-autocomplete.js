"use client";

import { useCallback } from "react";

import AutocompleteBase from "./base-autocomplete";

export default function PlayerAutocomplete(props) {
  const getItemLabel = useCallback((player) => player?.shortName || "", []);

  const getItemImage = useCallback((player) => player?.profileImage || "", []);

  const getItemMeta = useCallback((player) => {
    const positions = Array.isArray(player?.positions) ? player.positions : [];

    const nationality = player?.nationality?.name || "";

    return [positions.join(", "), nationality].filter(Boolean).join(" • ");
  }, []);

  return (
    <AutocompleteBase
      {...props}
      cachedItems={props.cachedPlayers || []}
      fetchFn={props.fetchPlayers}
      onSelect={props.onPlayerSelect}
      getItemLabel={getItemLabel}
      getItemImage={getItemImage}
      getItemMeta={getItemMeta}
    />
  );
}
