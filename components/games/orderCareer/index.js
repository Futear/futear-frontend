"use client";

import OrderCareerPlayingScreen from "./OrderCareerPlayingScreen";
import OrderCareerEndScreen from "./OrderCareerEndScreen";

export function Playing(props) {
  return <OrderCareerPlayingScreen {...props} />;
}

export function End({ result, state, homeUrl }) {
  return <OrderCareerEndScreen result={result} state={state} homeUrl={homeUrl} />;
}
