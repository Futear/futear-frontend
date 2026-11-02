"use client";

import MatchPlayingScreen from "./MatchPlayingScreen";
import MatchEndScreen from "./MatchEndScreen";

export function Playing(props) {
  return <MatchPlayingScreen {...props} />;
}

export function End({ result, state, homeUrl }) {
  return <MatchEndScreen result={result} state={state} homeUrl={homeUrl} />;
}
