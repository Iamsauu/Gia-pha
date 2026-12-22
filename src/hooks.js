import { useEffect, useState, useSyncExternalStore } from "react";
import { read, save } from "./lib/storage.js";

const phone = window.matchMedia("(max-width: 759px)");

export function useIsPhone() {
  return useSyncExternalStore(onChange => {
    phone.addEventListener("change", onChange);
    return () => phone.removeEventListener("change", onChange);
  }, () => phone.matches);
}

// Remembered, so the family sees the login page only once on each device.
export function useGuest() {
  const [guest, setGuest] = useState(() => read("guest") === "yes");
  return [guest, value => {
    setGuest(value);
    save("guest", value ? "yes" : "no");
  }];
}

// Pixels. The tree keeps at least `tree`, also in styles.css.
export const PANEL = { usual: 352, min: 280, tree: 360 };

// The width of the panel beside the tree, remembered on this device.
export function usePanelWidth() {
  const [width, setWidth] = useState(() => Math.max(PANEL.min, Number(read("panel-width")) || PANEL.usual));
  return [width, value => {
    setWidth(value);
    save("panel-width", String(value));
  }];
}

// What the settings panel controls, with the names used in the browser's storage.
const SETTINGS = { vertical: "vertical-tree", showYears: "show-years", showAlias: "show-alias", dark: "dark" };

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
