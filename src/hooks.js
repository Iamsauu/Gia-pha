import { useEffect, useState, useSyncExternalStore } from "react";

const phone = window.matchMedia("(max-width: 759px)");

export function useIsPhone() {
  return useSyncExternalStore(onChange => {
    phone.addEventListener("change", onChange);
    return () => phone.removeEventListener("change", onChange);
  }, () => phone.matches);
}

// Storage can be blocked by the browser; choices then last until the page is closed.
function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Nothing to do.
  }
}

// Remembered, so the family sees the login page only once on each device.
export function useGuest() {
  const [guest, setGuest] = useState(() => read("guest") === "yes");
  return [guest, value => {
    setGuest(value);
    save("guest", value ? "yes" : "no");
  }];
}

export function useTheme() {
  const [theme, setTheme] = useState(() => (read("theme") === "dark" ? "dark" : "light"));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    save("theme", theme);
  }, [theme]);
  return [theme, () => setTheme(current => (current === "dark" ? "light" : "dark"))];
}
