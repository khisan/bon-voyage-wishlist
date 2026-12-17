import type { Config } from "tailwindcss";

// Token warna dari desain Stitch "Bon Voyage — Wishlist"
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#FA9164",
        "primary-dark": "#F4774D",
        "primary-light": "#FFE9E1",
        "primary-soft": "#FFEAE3",
        "promo-bg": "#FFF0E9",
        "hero-tint": "#FFF6F2",
        secondary: "#404041",
        background: "#F4F5F9",
        surface: "#FFFFFF",
        "on-surface": "#25283A",
        "on-surface-variant": "#676C7E",
        border: "#E9EAF0",
        success: "#478261",
        rating: "#FFB547",
      },
      fontFamily: {
        display: ["var(--font-raleway)", "sans-serif"],
        body: ["var(--font-rubik)", "sans-serif"],
      },
      boxShadow: {
        card: "0 6px 24px -8px rgba(37,40,58,0.10)",
        soft: "0 10px 40px -12px rgba(37,40,58,0.12)",
      },
    },
  },
  plugins: [],
};
export default config;
