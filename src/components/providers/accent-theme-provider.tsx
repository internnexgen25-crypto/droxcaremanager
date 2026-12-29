"use client";

import * as React from "react";
import { MotionConfig } from "framer-motion";

export type AccentThemeId =
  | "orange"
  | "violet"
  | "ocean"
  | "emerald"
  | "coral"
  | "indigo"
  | "amber"
  | "magenta"
  | "arctic"
  | "gold";

export interface AccentThemePreset {
  id: AccentThemeId;
  name: string;
  primary: string;
  secondary: string;
  soft: string;
  gradient: string;
}

export const ACCENT_THEMES: AccentThemePreset[] = [
  {
    id: "orange",
    name: "Droxcare + Electric",
    primary: "#FF5800",
    secondary: "#38BDF8",
    soft: "#FFF2EA",
    gradient: "linear-gradient(135deg, #FF5800 0%, #7C3AED 55%, #2563EB 100%)",
  },
  {
    id: "violet",
    name: "Electric Violet",
    primary: "#7C3AED",
    secondary: "#22D3EE",
    soft: "#F5F3FF",
    gradient: "linear-gradient(135deg, #4F46E5 0%, #7C3AED 52%, #06B6D4 100%)",
  },
  {
    id: "ocean",
    name: "Cobalt Cyan",
    primary: "#2563EB",
    secondary: "#22D3EE",
    soft: "#EFF6FF",
    gradient: "linear-gradient(135deg, #1D4ED8 0%, #3B82F6 52%, #06B6D4 100%)",
  },
  {
    id: "emerald",
    name: "Emerald Teal",
    primary: "#0D9488",
    secondary: "#34D399",
    soft: "#F0FDFA",
    gradient: "linear-gradient(135deg, #0F766E 0%, #0D9488 52%, #22D3EE 100%)",
  },
  {
    id: "coral",
    name: "Crimson Horizon",
    primary: "#E11D48",
    secondary: "#FB923C",
    soft: "#FFF1F2",
    gradient: "linear-gradient(135deg, #BE123C 0%, #F43F5E 52%, #FF5800 100%)",
  },
  {
    id: "indigo",
    name: "Midnight Indigo",
    primary: "#4338CA",
    secondary: "#818CF8",
    soft: "#EEF2FF",
    gradient: "linear-gradient(135deg, #312E81 0%, #4338CA 55%, #0EA5E9 100%)",
  },
  {
    id: "amber",
    name: "Amber Solar",
    primary: "#D97706",
    secondary: "#FBBF24",
    soft: "#FFFBEB",
    gradient: "linear-gradient(135deg, #B45309 0%, #F59E0B 52%, #FB7185 100%)",
  },
  {
    id: "magenta",
    name: "Cyber Magenta",
    primary: "#C026D3",
    secondary: "#38BDF8",
    soft: "#FDF4FF",
    gradient: "linear-gradient(135deg, #86198F 0%, #D946EF 52%, #2563EB 100%)",
  },
  {
    id: "arctic",
    name: "Arctic Sapphire",
    primary: "#0284C7",
    secondary: "#2DD4BF",
    soft: "#F0F9FF",
    gradient: "linear-gradient(135deg, #0369A1 0%, #0EA5E9 52%, #2DD4BF 100%)",
  },
  {
    id: "gold",
    name: "Obsidian Gold",
    primary: "#CA8A04",
    secondary: "#FDE047",
    soft: "#FEFCE8",
    gradient: "linear-gradient(135deg, #854D0E 0%, #CA8A04 52%, #FF5800 100%)",
  },
];

interface AccentContextValue {
  accent: AccentThemeId;
  preset: AccentThemePreset;
  setAccent: (id: AccentThemeId) => void;
}

const AccentContext = React.createContext<AccentContextValue>({
  accent: "orange",
  preset: ACCENT_THEMES[0],
  setAccent: () => {},
});

const STORAGE_KEY = "droxcare-dashboard-accent";

function applyAccentCss(preset: AccentThemePreset) {
  const root = document.documentElement;
  root.style.setProperty("--drox-accent", preset.primary);
  root.style.setProperty("--drox-accent-2", preset.secondary);
  root.style.setProperty("--drox-accent-soft", preset.soft);
  root.style.setProperty("--drox-accent-gradient", preset.gradient);
}

export function AccentThemeProvider({ children }: { children: React.ReactNode }) {
  const [accent, setAccentState] = React.useState<AccentThemeId>("orange");

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) as AccentThemeId | null;
      const match = ACCENT_THEMES.find((t) => t.id === saved) ?? ACCENT_THEMES[0];
      setAccentState(match.id);
      applyAccentCss(match);
    } catch {
      applyAccentCss(ACCENT_THEMES[0]);
    }
  }, []);

  const setAccent = React.useCallback((id: AccentThemeId) => {
    const match = ACCENT_THEMES.find((t) => t.id === id) ?? ACCENT_THEMES[0];
    setAccentState(match.id);
    applyAccentCss(match);
    try {
      window.localStorage.setItem(STORAGE_KEY, match.id);
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  const preset = React.useMemo(
    () => ACCENT_THEMES.find((t) => t.id === accent) ?? ACCENT_THEMES[0],
    [accent]
  );

  return (
    <MotionConfig reducedMotion="user">
      <AccentContext.Provider value={{ accent, preset, setAccent }}>
        {children}
      </AccentContext.Provider>
    </MotionConfig>
  );
}

export function useAccentTheme() {
  return React.useContext(AccentContext);
}
