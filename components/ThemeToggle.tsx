
"use client";

import { useRestaurantTheme } from "./ThemeProvider";
import { Sun, Moon } from "lucide-react";

export default function ThemeToggle() {
  const { theme, toggleTheme } = useRestaurantTheme();
  const isDark = theme === "dark";

  return null;
}
