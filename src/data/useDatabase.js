import { useCallback, useEffect, useState } from "react";
import { emulatorUser, firebaseConfig } from "./config.js";

const SLOW_MS = 4000;

// Where the people on screen come from:
//   "members"  the database, live and editable
//   "old-tree" the previous site's data, read-only until an admin copies it over
//   "bundled"  the copy shipped with the site, when the database cannot be read
export function useDatabase() {
  const [store, setStore] = useState(null);
  const [data, setData] = useState({ members: null, source: null });
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let active = true;
    let loaded = false; // True once the database has answered with people.
    let stopMembers = () => {};
    let stopUser = () => {};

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
      clearTimeout(slow);
      setData({ members, source });
    }

    // On a poor connection, show the bundled copy until the database answers.
    const slow = setTimeout(showBundled, SLOW_MS);

    async function connect() {
      if (!firebaseConfig) return showBundled();
      const { openStore } = await import("./openStore.js");
      const opened = openStore(firebaseConfig, emulatorUser);
      if (!active) return;
      setStore(opened);
      stopUser = opened.onUserChange(async nextUser => {
        const allowed = await opened.isAdmin(nextUser).catch(error => {
          console.warn("Không kiểm tra được quyền quản trị.", error);
          return false;
        });
        if (!active) return;
        setUser(nextUser);
        setIsAdmin(allowed);
      });
      if (await opened.hasMembers()) {
        if (!active) return;
        stopMembers = opened.watchMembers(members => show(members, "members"), showBundled);
        return;
      }
      const members = await opened.loadOldTree();
      if (!members) return showBundled();
      show(members, "old-tree");
    }

    connect().catch(showBundled);
    return () => {
      active = false;
      clearTimeout(slow);
      stopMembers();
      stopUser();
    };
  }, [round]);

  const reload = useCallback(() => {
    setData({ members: null, source: null });
    setRound(value => value + 1);
  }, []);

  return { store, ...data, user, isAdmin, canEdit: isAdmin && data.source === "members", reload };
}
