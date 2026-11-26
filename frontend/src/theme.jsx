// Night (dark) or day (light) look. Remembered in the browser.

import { createContext, useContext, useEffect, useState } from "react";
import { storage } from "./api";

const ThemeContext = createContext({ theme: "night", toggle: () => {} });

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => storage.get("theme") || "night");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    storage.set("theme", theme);
  }, [theme]);

  // switch the page colours at once, so charts that redraw now read the new colours
  const toggle = () =>
    setTheme((t) => {
      const next = t === "night" ? "day" : "night";
      document.documentElement.dataset.theme = next;
      return next;
    });
  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

// Read the current CSS colours (the chart library needs real colour values)
export function themeColors() {
  const css = getComputedStyle(document.documentElement);
  const get = (name) => css.getPropertyValue(name).trim();
  return {
    bg: get("--panel"),
    text: get("--muted"),
    grid: get("--chart-grid"),
    line: get("--line"),
    up: get("--up"),
    down: get("--down"),
    accent: get("--accent"),
    info: get("--info"),
    strong: get("--text"),
  };
}
