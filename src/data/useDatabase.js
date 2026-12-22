import { useCallback, useEffect, useState } from "react";
import { useEmulator, firebaseConfig } from "./config.js";

const SLOW_MS = 4000;

// Where the people on screen come from:
//   "members"  the database, live and editable
//   "old-tree" the previous site's data, read-only until an admin copies it over
//   "bundled"  the copy shipped with the site, when the database cannot be read
export function useDatabase() {
  const [store, setStore] = useState(null);
  const [data, setData] = useState({ members: null, source: null });
  const [admin, setAdmin] = useState(null); // The signed-in admin's username.
  const [adminChecked, setAdminChecked] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let active = true;
    let loaded = false; // True once the database has answered with people.
    let stopMembers = () => {};
    let stopAdmin = () => {};

    async function showBundled(reason) {
      if (reason) console.warn("Không đọc được cơ sở dữ liệu, đang dùng bản lưu kèm trang.", reason);
      const [{ convertTree }, { default: tree }] = await Promise.all([
        import("../lib/convertTree.js"), import("../../family_tree.json")
      ]);
      if (active && !loaded) setData({ members: convertTree(tree), source: "bundled" });
    }

    function show(members, source) {
      if (!active) return;
      loaded = true;
      setData({ members, source });
    }

    // On a poor connection, show the bundled copy until the database answers.
    const slow = setTimeout(() => {
      if (!loaded) showBundled();
      setAdminChecked(true);
    }, SLOW_MS);

    async function connect() {
      if (!firebaseConfig) {
        setAdminChecked(true);
        return showBundled();
      }
      const { openStore } = await import("./openStore.js");
      const opened = openStore(firebaseConfig, useEmulator);
      if (!active) return;
      setStore(opened);
      stopAdmin = opened.onAdminChange(username => {
        if (!active) return;
        setAdmin(username);
        setAdminChecked(true);
      });
      // A device that already holds the members need not ask first where they are.
      if (opened.hasCompleteCopy() || await opened.hasMembers()) {
        if (!active) return;
        stopMembers = opened.watchMembers(members => show(members, "members"), showBundled);
        return;
      }
      const members = await opened.loadOldTree();
      if (!members) return showBundled();
      show(members, "old-tree");
    }

    connect().catch(error => {
      if (active) setAdminChecked(true);
      return showBundled(error);
    });
    return () => {
      active = false;
      clearTimeout(slow);
      stopMembers();
      stopAdmin();
    };
  }, [round]);

  const reload = useCallback(() => {
    setData({ members: null, source: null });
    setRound(value => value + 1);
  }, []);

  return {
    hasDatabase: Boolean(firebaseConfig), store, ...data, admin, adminChecked, canEdit: Boolean(admin) && data.source === "members", reload
  };
}
