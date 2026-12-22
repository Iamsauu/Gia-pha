import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ROOT_ID } from "./lib/family.js";

// What is on screen, kept in the browser's history so that back, forward and
// reload work. The address shows the person or the page, so it can be shared.
const PAGES = { "toan-bo": "all", "lich-gio": "days" };
const START = {
  view: "tree", // "tree", "all" or "days"
  personId: ROOT_ID,
  rootId: ROOT_ID, // Whom the tree starts from.
  panel: "person", // "person" or "compare"
  sheet: false // On phones, whether the panel covers the tree.
};

function readRoute() {
  if (history.state?.view) return history.state;
  const name = location.hash.slice(1);
  return PAGES[name] ? { ...START, view: PAGES[name] } : { ...START, personId: name || ROOT_ID };
}

export const addressOf = ({ view, personId }) =>
  `#${view === "tree" ? personId : Object.keys(PAGES).find(name => PAGES[name] === view)}`;

export function useRoute() {
  const [route, setRoute] = useState(readRoute);
  const latest = useRef(route);
  const moved = useRef(false);

  const go = useCallback((changes, { replace = false } = {}) => {
    const next = { ...latest.current, ...changes };
    if (Object.keys(next).every(key => next[key] === latest.current[key])) return;
    history[replace ? "replaceState" : "pushState"](next, "", addressOf(next));
    latest.current = next;
    moved.current = true;
    setRoute(next);
  }, []);

  // A new screen starts at the top; going back keeps the browser's position.
  useLayoutEffect(() => {
    if (moved.current) window.scrollTo(0, 0);
    moved.current = false;
  }, [route]);

  useEffect(() => {
    const follow = () => {
      latest.current = readRoute();
      setRoute(latest.current);
    };
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, []);

  return [route, go];
}

// Remembers how far a page was scrolled while another one is open.
const positions = new Map();

export function useKeptScroll(name) {
  const element = useRef(null);
  useLayoutEffect(() => {
    const scroller = element.current;
    scroller.scrollTop = positions.get(name) || 0;
    return () => positions.set(name, scroller.scrollTop);
  }, [name]);
  return element;
}
