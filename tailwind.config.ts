import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        brand: {
          orange: "#F47B45",
          "orange-hover": "#E26934",
          "orange-soft": "#FFF3ED",
          peach: "#FAB798",
          ink: "#20212B",
          plum: "#171923",
          graphite: "#777B88",
          cloud: "#F8F9FB",
          snow: "#FFFFFF",
          // Legacy aliases mapped coherently to the Draxcare design system
          navy: "#171923",
          "navy-light": "#1E212E",
          "navy-border": "#2A2E3F",
          indigo: "#6965C9",
          "indigo-hover": "#5854B8",
          "indigo-soft": "#F1F0FB",
          slate: "#777B88",
          surface: "#F8F9FB",
        },
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      boxShadow: {
        card: "0 1px 2px rgba(18, 18, 20, 0.05), 0 6px 20px rgba(18, 18, 20, 0.04)",
        elevated: "0 12px 32px rgba(18, 18, 20, 0.12), 0 3px 8px rgba(18, 18, 20, 0.06)",
        glow: "0 8px 28px rgba(255, 88, 0, 0.28)",
      },
      keyframes: {
        "wedge-drift": {
          "0%, 100%": { transform: "translateY(0px) rotate(0deg)" },
          "50%": { transform: "translateY(-10px) rotate(2deg)" },
        },
        "pulse-glow": {
          "0%, 100%": { opacity: "0.45", transform: "scale(1)" },
          "50%": { opacity: "0.85", transform: "scale(1.06)" },
        },
        "gradient-shift": {
          "0%, 100%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
        },
      },
      animation: {
        "wedge-drift": "wedge-drift 7s ease-in-out infinite",
        "pulse-glow": "pulse-glow 5s ease-in-out infinite",
        "gradient-shift": "gradient-shift 10s ease infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
