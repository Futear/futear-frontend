"use client";

import LinkPlayingScreen from "./LinkPlayingScreen";
import LinkEndScreen from "./LinkEndScreen";

export function Playing(props) {
  return <LinkPlayingScreen {...props} />;
}

export function End({ result, state, homeUrl }) {
  return <LinkEndScreen result={result} state={state} homeUrl={homeUrl} />;
}
