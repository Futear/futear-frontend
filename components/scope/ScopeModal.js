"use client";

import Link from "next/link";
import Image from "next/image";

import { memo, useEffect, useMemo, useRef, useState } from "react";

import {
  Trophy,
  Shield,
  Globe,
  Flag,
  Building2,
  X,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";

const tabs = [
  {
    key: "competition",
    label: "Competiciones",
    icon: Trophy,
  },
  {
    key: "club",
    label: "Clubes",
    icon: Shield,
  },
  {
    key: "league",
    label: "Ligas",
    icon: Building2,
  },
  {
    key: "country",
    label: "Países",
    icon: Flag,
  },
];

const ScopeCard = memo(function ScopeCard({ scope, close }) {
  const imageSrc =
    scope.branding?.shield || scope.branding?.logo || "/images/logo.png";

  return (
    <Link
      href={`/${scope.slug}`}
      prefetch={false}
      onClick={close}
      className="
        group
        aspect-square

        flex
        items-center
        justify-center

        rounded-2xl

        shadow-md

        transition-all
        duration-200

        hover:z-10

        md:hover:scale-110
      "
      style={{
        backgroundColor: "var(--panel-card-bg)",
      }}
    >
      <Image
        src={imageSrc}
        alt={scope.name}
        width={90}
        height={90}
        loading="lazy"
        decoding="async"
        className="
          object-contain

          max-w-[65%]
          max-h-[65%]

          transition-transform
          duration-200

          group-hover:scale-105
        "
      />
    </Link>
  );
});

export default function ScopeModal({ open, onClose, scopes = [] }) {
  const [activeTab, setActiveTab] = useState("competition");

  const tabsRef = useRef(null);

  const [showLeftHint, setShowLeftHint] = useState(false);
  const [showRightHint, setShowRightHint] = useState(false);

  const updateTabsScroll = () => {
    const el = tabsRef.current;

    if (!el) return;

    const maxScroll = el.scrollWidth - el.clientWidth;

    setShowLeftHint(el.scrollLeft > 10);

    setShowRightHint(maxScroll > 10 && el.scrollLeft < maxScroll - 10);
  };

  const scrollTabs = (direction) => {
    const el = tabsRef.current;

    if (!el) return;

    el.scrollBy({
      left: direction === "right" ? 160 : -160,
      behavior: "smooth",
    });
  };

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleEscape);

    setTimeout(updateTabsScroll, 100);

    return () => {
      document.body.style.overflow = previousOverflow;

      window.removeEventListener("keydown", handleEscape);
    };
  }, [open, onClose]);

  const grouped = useMemo(() => {
    const result = {
      competition: [],
      club: [],
      league: [],
      country: [],
    };

    for (const scope of scopes) {
      if (result[scope.context]) {
        result[scope.context].push(scope);
      }
    }

    return result;
  }, [scopes]);

  if (!open) return null;

  const currentScopes = grouped[activeTab] || [];

  return (
    <div
      onClick={onClose}
      className="
        fixed
        inset-0

        z-50

        flex
        items-center
        justify-center

        p-2
        sm:p-6

        backdrop-blur-sm
      "
      style={{
        background: "color-mix(in srgb, var(--panel-bg) 80%, black)",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="
          relative

          w-full
          max-w-6xl

          h-[92vh]

          rounded-3xl

          p-4
          sm:p-8

          flex
          flex-col

          overflow-visible
        "
        style={{
          backgroundColor: "var(--panel-bg)",
          color: "var(--panel-text)",
        }}
      >
        <button
          onClick={onClose}
          className="
            absolute

            top-3
            right-3

            sm:top-6
            sm:right-6

            p-2

            rounded-xl

            hover:bg-black/10

            transition-colors
          "
        >
          <X size={22} />
        </button>

        <div
          className="
            flex
            items-center
            justify-center

            gap-2

            mb-5
            sm:mb-8
          "
        >
          <Globe className="w-5 h-5 sm:w-6 sm:h-6" />

          <h1
            className="
              text-2xl
              sm:text-3xl

              font-bold
            "
          >
            Explorar
          </h1>
        </div>

        <div
          className="
            relative

            mb-5
            sm:mb-8
          "
        >
          {showLeftHint && (
            <button
              onClick={() => scrollTabs("left")}
              className="
                sm:hidden

                absolute
                left-0
                top-0

                z-20

                h-full
                w-12

                flex
                items-center
                justify-start

                pl-1
              "
              style={{
                background:
                  "linear-gradient(to right,var(--panel-bg),transparent)",
              }}
            >
              <ChevronLeft size={22} className="opacity-70" />
            </button>
          )}

          <div
            ref={tabsRef}
            onScroll={updateTabsScroll}
            className="
              overflow-x-auto
              scrollbar-hide
              sm:flex
              sm:justify-center
            "
          >
            <div
              className="
                flex
                gap-2
                min-w-max
                px-1
              "
            >
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;

                return (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className="
                      flex
                      items-center

                      gap-2

                      px-4
                      py-2.5

                      rounded-xl

                      text-sm

                      whitespace-nowrap

                      border

                      transition-all
                    "
                    style={{
                      backgroundColor: active
                        ? "var(--panel-card-bg)"
                        : "var(--home-card-bg)",

                      color: "var(--panel-text)",

                      borderColor: "var(--panel-card-bg)",
                    }}
                  >
                    <Icon size={16} />

                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {showRightHint && (
            <button
              onClick={() => scrollTabs("right")}
              className="
                sm:hidden

                absolute
                right-0
                top-0

                z-20

                h-full
                w-12

                flex
                items-center
                justify-end

                pr-1
              "
              style={{
                background:
                  "linear-gradient(to left,var(--panel-bg),transparent)",
              }}
            >
              <ChevronRight size={22} className="opacity-70" />
            </button>
          )}
        </div>

        <div
          className="
            flex-1

            overflow-y-auto

            px-2
            py-2

            -mx-2

            scrollbar-hide
          "
        >
          {currentScopes.length > 0 ? (
            <div
              className="
                grid

                grid-cols-3

                sm:grid-cols-4

                md:grid-cols-5

                lg:grid-cols-6

                gap-4

                sm:gap-6

                py-2
              "
            >
              {currentScopes.map((scope) => (
                <ScopeCard key={scope.slug} scope={scope} close={onClose} />
              ))}
            </div>
          ) : (
            <div
              className="
                h-full

                flex
                items-center
                justify-center
              "
            >
              <p className="opacity-70">No hay scopes disponibles</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
