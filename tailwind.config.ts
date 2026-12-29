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
          orange: "#FF5800",
          "orange-hover": "#E04D00",
          "orange-soft": "#FFF2EA",
          peach: "#FFAC80",
          ink: "#121214",
          plum: "#1B1319",
          graphite: "#424242",
          cloud: "#F4F5F7",
          snow: "#F8F9FA",
          // Legacy aliases kept mapped to Droxcare palette for full consistency
          navy: "#1B1319",
          "navy-light": "#241A21",
          "navy-border": "#2E222B",
          indigo: "#FF5800",
          "indigo-hover": "#E04D00",
          "indigo-soft": "#FFF2EA",
          slate: "#424242",
          surface: "#F8F9FA",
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
