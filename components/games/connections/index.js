"use client";

import ConnectionsPlayingScreen from "./ConnectionsPlayingScreen";
import ConnectionsEndScreen from "./ConnectionsEndScreen";

export function Playing(props) {
  return <ConnectionsPlayingScreen {...props} />;
}

export function End({ result, state, homeUrl }) {
  return (
    <ConnectionsEndScreen result={result} state={state} homeUrl={homeUrl} />
  );
}
