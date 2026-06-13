import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Galx landing visual system (dark, neon-accented).
        ink: "#07070b",
        panel: "#101019",
        panelMuted: "#16161f",
        edge: "#23232f",
        neon: "#7c5cff",
        neonSoft: "#a78bff",
        gold: "#ffd166",
        // Rarity tier accents (UR/SSR/SR/R) used across forge + marketplace.
        ur: "#ff5ca8",
        ssr: "#ffb347",
        sr: "#9b8cff",
        r: "#6b7280",
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        glow: "0 0 40px -12px rgba(124, 92, 255, 0.55)",
      },
    },
  },
  plugins: [],
};

export default config;
