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

// What the settings panel controls, with the names used in the browser's storage.
const SETTINGS = { showYears: "show-years", showAlias: "show-alias", dark: "dark" };

export function useSettings() {
  const [settings, setSettings] = useState(() =>
    Object.fromEntries(Object.entries(SETTINGS).map(([key, name]) => [key, read(name) === "yes"])));
  useEffect(() => {
    document.documentElement.dataset.theme = settings.dark ? "dark" : "light";
  }, [settings.dark]);
  const change = (key, value) => {
    setSettings(current => ({ ...current, [key]: value }));
    save(SETTINGS[key], value ? "yes" : "no");
  };
  return [settings, change];
}
