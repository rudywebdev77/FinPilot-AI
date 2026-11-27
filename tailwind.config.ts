import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#060b17",
          900: "#0b1329",
          850: "#0f172a",
          800: "#1e293b",
          700: "#334155",
        },
        fintech: {
          emerald: "#10b981",
          amber: "#f59e0b",
          rose: "#ef4444",
          indigo: "#6366f1",
          blue: "#3b82f6",
        },
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
