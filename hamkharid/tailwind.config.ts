import type { Config } from "tailwindcss";

/**
 * Design tokens come from the 7 UI reference images (docs/ui-reference).
 * Colors marked "AA" were darkened slightly from the mockups so that
 * text on them meets WCAG AA contrast (4.5:1).
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#F4FBF5",
          100: "#ECFCEE",
          200: "#CFEBD6",
          600: "#117055",
          700: "#0A5B42", // primary (white text: 8.1:1)
          900: "#0F493C",
        },
        accent: {
          50: "#FBF4EF",
          100: "#FDE7D6",
          500: "#F67626", // decorative fills only
          600: "#C2500E", // AA: buttons with white text (4.7:1), orange text on white
          700: "#9A3F0A",
        },
        info: { 100: "#E3F0FB", 700: "#1D5E9B" },
        danger: { 50: "#FEF3F2", 700: "#B42318" },
        cream: "#FEFBF6",
        ink: "#1B2B26",
        muted: "#5E6F68",
        line: "#E6E2D8",
      },
      fontFamily: {
        sans: [
          "var(--font-vazirmatn)",
          "Tahoma",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "sans-serif",
        ],
      },
      borderRadius: {
        card: "1.25rem",
        control: "0.875rem",
      },
      boxShadow: {
        soft: "0 1px 2px rgba(15, 73, 60, 0.04), 0 8px 24px rgba(15, 73, 60, 0.06)",
      },
    },
  },
  plugins: [],
};

export default config;
