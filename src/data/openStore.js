import { createStore } from "./store.js";

// Firebase can be started only once per page.
let store = null;

export function openStore(config, emulatorUser) {
  store ??= createStore(config, emulatorUser);
  return store;
}
