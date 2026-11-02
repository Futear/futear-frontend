"use client";

import BingoPlayingScreen from "./BingoPlayingScreen";
import BingoEndScreen from "./BingoEndScreen";

export function Playing(props) {
  return <BingoPlayingScreen {...props} />;
}

export function End({ result, state, homeUrl }) {
  return <BingoEndScreen result={result} state={state} homeUrl={homeUrl} />;
}
