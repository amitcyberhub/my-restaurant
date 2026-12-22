
"use client";

import { useRestaurantTheme } from "./ThemeProvider";
import { Sun, Moon } from "lucide-react";

export default function ThemeToggle() {
  const { theme, toggleTheme } = useRestaurantTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "9px",
        minHeight: "42px",
        padding: "0 15px",
        borderRadius: "14px",
        border: "1px solid var(--pg-border)",
        background: "var(--pg-surface)",
        color: "var(--pg-text)",
        boxShadow: "var(--pg-shadow)",
        backdropFilter: "blur(16px)",
        cursor: "pointer",
        fontSize: "13px",
        fontWeight: 700,
      }}
    >
      {isDark ? (
        <Sun size={18} color="#fbbf24" />
      ) : (
        <Moon size={18} color="#635bff" />
      )}

      <span>{isDark ? "Light Mode" : "Dark Mode"}</span>
    </button>
  );
}
