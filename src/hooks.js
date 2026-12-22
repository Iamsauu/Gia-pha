import { useEffect, useState, useSyncExternalStore } from "react";

const phone = window.matchMedia("(max-width: 759px)");

export function useIsPhone() {
  return useSyncExternalStore(onChange => {
    phone.addEventListener("change", onChange);
    return () => phone.removeEventListener("change", onChange);
  }, () => phone.matches);
}

const THEME_KEY = "theme";

function savedTheme() {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null; // Storage can be blocked by the browser.
  }
}

export function useTheme() {
  const [theme, setTheme] = useState(() => (savedTheme() === "dark" ? "dark" : "light"));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // The choice then lasts until the page is closed.
    }
  }, [theme]);
  return [theme, () => setTheme(current => (current === "dark" ? "light" : "dark"))];
}
