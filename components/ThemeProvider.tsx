
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

type Theme = "light";

type ThemeContextType = {
  theme: Theme;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const initialTheme: Theme = "light";
    localStorage.setItem("restaurant-theme", "light");
    setTheme(initialTheme);
    document.documentElement.dataset.theme = "light";
    setMounted(true);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme("light");
    document.documentElement.dataset.theme = "light";
    localStorage.setItem("restaurant-theme", "light");
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useRestaurantTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error(
      "useRestaurantTheme must be used inside ThemeProvider"
    );
  }

  return context;
}
