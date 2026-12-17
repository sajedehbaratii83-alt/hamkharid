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
          50: "rgb(var(--c-brand-50) / <alpha-value>)",
          100: "rgb(var(--c-brand-100) / <alpha-value>)",
          200: "rgb(var(--c-brand-200) / <alpha-value>)",
          600: "rgb(var(--c-brand-600) / <alpha-value>)",
          700: "rgb(var(--c-brand-700) / <alpha-value>)", // primary button background (white text)
          900: "rgb(var(--c-brand-900) / <alpha-value>)",
        },
        accent: {
          50: "rgb(var(--c-accent-50) / <alpha-value>)",
          100: "rgb(var(--c-accent-100) / <alpha-value>)",
          500: "rgb(var(--c-accent-500) / <alpha-value>)", // decorative fills only
          600: "rgb(var(--c-accent-600) / <alpha-value>)", // AA: buttons with white text
          700: "rgb(var(--c-accent-700) / <alpha-value>)",
        },
        info: { 100: "rgb(var(--c-info-100) / <alpha-value>)", 700: "rgb(var(--c-info-700) / <alpha-value>)" },
        danger: { 50: "rgb(var(--c-danger-50) / <alpha-value>)", 700: "rgb(var(--c-danger-700) / <alpha-value>)" },
        cream: "rgb(var(--c-cream) / <alpha-value>)",
        surface: "rgb(var(--c-surface) / <alpha-value>)", // cards and panels (white in light mode)
        ink: "rgb(var(--c-ink) / <alpha-value>)",
        muted: "rgb(var(--c-muted) / <alpha-value>)",
        line: "rgb(var(--c-line) / <alpha-value>)",
      },
      // Text colors have their own variables so dark mode can use LIGHT greens/oranges for text
      // while the same names keep DARK fills for buttons and banners.
      textColor: {
        brand: { 600: "rgb(var(--c-t-brand-600) / <alpha-value>)", 700: "rgb(var(--c-t-brand-700) / <alpha-value>)", 900: "rgb(var(--c-t-brand-900) / <alpha-value>)" },
        accent: { 600: "rgb(var(--c-t-accent-600) / <alpha-value>)", 700: "rgb(var(--c-t-accent-700) / <alpha-value>)" },
        info: { 700: "rgb(var(--c-t-info-700) / <alpha-value>)" },
        danger: { 700: "rgb(var(--c-t-danger-700) / <alpha-value>)" },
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
        soft: "var(--shadow-soft)",
      },
    },
  },
  plugins: [],
};

export default config;
