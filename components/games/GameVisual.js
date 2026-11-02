"use client";

import Image from "next/image";
import { GameIcon } from "@/components/icons/gameIcons";

function isSvg(src = "") {
  return typeof src === "string" && src.endsWith(".svg");
}

/**
 * IMPORTANTE:
 * No generar xs: dinámicamente porque Tailwind no las detecta.
 * Las clases deben existir literalmente en el código.
 */
const sizeMap = {
  10: "w-10 h-10",
  12: "w-12 h-12",
  14: "w-14 h-14",
  16: "w-16 h-16",
  20: "w-20 h-20",
  24: "w-24 h-24",
  28: "w-28 h-28",
  32: "w-32 h-32",
  36: "w-36 h-36",
  40: "w-40 h-40",
  48: "w-48 h-48",
};

const desktopSizeMap = {
  10: "xs:w-10 xs:h-10",
  12: "xs:w-12 xs:h-12",
  14: "xs:w-14 xs:h-14",
  16: "xs:w-16 xs:h-16",
  20: "xs:w-20 xs:h-20",
  24: "xs:w-24 xs:h-24",
  28: "xs:w-28 xs:h-28",
  32: "xs:w-32 xs:h-32",
  36: "xs:w-36 xs:h-36",
  40: "xs:w-40 xs:h-40",
  48: "xs:w-48 xs:h-48",
};

function getSizeClass(size) {
  if (!size) {
    return "w-16 h-16 xs:w-20 xs:h-20";
  }

  const mobile = sizeMap[size.mobile] ?? sizeMap[16];

  const desktop = desktopSizeMap[size.desktop] ?? "";

  return `${mobile} ${desktop}`;
}

export function GameVisual({
  visual,
  scope,
  variant = "home",
  disabled = false,
}) {
  if (!visual?.layers?.length) {
    return <GameIcon name="HelpCircle" className="w-16 h-16 xs:w-24 xs:h-24" />;
  }

  const filterPrefix = variant === "event" ? "event" : "home";

  return (
    <div
      className="flex items-center justify-center gap-1 xs:gap-2"
      style={{
        filter: disabled ? "grayscale(1) brightness(.6) opacity(.5)" : "none",
        transition: "filter .2s ease",
      }}
    >
      {visual.layers.map((layer, index) => {
        const filter =
          layer.filter === "primary"
            ? `var(--${filterPrefix}-image-filter-primary)`
            : layer.filter === "secondary"
              ? `var(--${filterPrefix}-image-filter-secondary)`
              : `var(--${filterPrefix}-image-filter-base)`;

        let imageSrc = layer.value;

        if (layer.type === "scope-federation") {
          imageSrc =
            scope?.identity?.federation?.logo ??
            "/images/federations/default.webp";
        }

        if (layer.type === "scope-league") {
          imageSrc =
            scope?.identity?.league?.logo ?? "/images/leagues/default.webp";
        }

        const sizeClass = getSizeClass(layer.size);

        const wrapperClass = `
          relative
          shrink-0
          ${sizeClass}
          ${layer.className ?? ""}
        `;

        if (layer.type === "icon") {
          return (
            <div key={index} className={wrapperClass} style={{ filter }}>
              <GameIcon name={layer.value} className="w-full h-full" />
            </div>
          );
        }

        if (
          layer.type === "image" ||
          layer.type === "scope-federation" ||
          layer.type === "scope-league"
        ) {
          return (
            <div key={index} className={wrapperClass} style={{ filter }}>
              {isSvg(imageSrc) ? (
                <img
                  src={imageSrc}
                  alt=""
                  draggable={false}
                  className="w-full h-full object-contain"
                />
              ) : (
                <Image
                  src={imageSrc}
                  alt=""
                  fill
                  className="object-contain"
                  sizes="200px"
                />
              )}
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}
