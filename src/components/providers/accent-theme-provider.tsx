"use client";

import * as React from "react";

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
    name: "Droxcare Orange",
    primary: "#FF5800",
    secondary: "#4F46E5",
    soft: "#FFF2EA",
    gradient: "linear-gradient(135deg, #FF5800 0%, #4F46E5 100%)",
  },
  {
    id: "indigo",
    name: "Linear Indigo",
    primary: "#4F46E5",
    secondary: "#FF5800",
    soft: "#EEF2FF",
    gradient: "linear-gradient(135deg, #4338CA 0%, #4F46E5 100%)",
  },
  {
    id: "violet",
    name: "ClickUp Violet",
    primary: "#7C3AED",
    secondary: "#4F46E5",
    soft: "#F5F3FF",
    gradient: "linear-gradient(135deg, #6D28D9 0%, #7C3AED 100%)",
  },
  {
    id: "ocean",
    name: "Cobalt Blue",
    primary: "#2563EB",
    secondary: "#0EA5E9",
    soft: "#EFF6FF",
    gradient: "linear-gradient(135deg, #1D4ED8 0%, #2563EB 100%)",
  },
  {
    id: "emerald",
    name: "Emerald Teal",
    primary: "#0D9488",
    secondary: "#10B981",
    soft: "#F0FDFA",
    gradient: "linear-gradient(135deg, #0F766E 0%, #0D9488 100%)",
  },
  {
    id: "coral",
    name: "Crimson",
    primary: "#E11D48",
    secondary: "#FF5800",
    soft: "#FFF1F2",
    gradient: "linear-gradient(135deg, #BE123C 0%, #E11D48 100%)",
  },
  {
    id: "amber",
    name: "Amber Solar",
    primary: "#D97706",
    secondary: "#F59E0B",
    soft: "#FFFBEB",
    gradient: "linear-gradient(135deg, #B45309 0%, #D97706 100%)",
  },
  {
    id: "magenta",
    name: "Berry",
    primary: "#C026D3",
    secondary: "#7C3AED",
    soft: "#FDF4FF",
    gradient: "linear-gradient(135deg, #A21CAF 0%, #C026D3 100%)",
  },
  {
    id: "arctic",
    name: "Sky Blue",
    primary: "#0284C7",
    secondary: "#2563EB",
    soft: "#F0F9FF",
    gradient: "linear-gradient(135deg, #0369A1 0%, #0284C7 100%)",
  },
  {
    id: "gold",
    name: "Slate Gold",
    primary: "#CA8A04",
    secondary: "#FF5800",
    soft: "#FEFCE8",
    gradient: "linear-gradient(135deg, #A16207 0%, #CA8A04 100%)",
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
    <AccentContext.Provider value={{ accent, preset, setAccent }}>
      {children}
    </AccentContext.Provider>
  );
}

export function useAccentTheme() {
  return React.useContext(AccentContext);
}
