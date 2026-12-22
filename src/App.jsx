import { useCallback, useEffect, useMemo, useState } from "react";
import { useDatabase } from "./data/useDatabase.js";
import { useGuest, useIsPhone, useSettings } from "./hooks.js";
import { createFamily, ROOT_ID } from "./lib/family.js";
import { Anniversaries } from "./components/Anniversaries.jsx";
import { AdminBar } from "./components/AdminBar.jsx";
import { ComparePanel } from "./components/ComparePanel.jsx";
import { DeleteDialog } from "./components/DeleteDialog.jsx";
import { EditDialog } from "./components/EditDialog.jsx";
import { ExportDialog } from "./components/ExportDialog.jsx";
import { Header } from "./components/Header.jsx";
import { Icon } from "./components/Icon.jsx";
import { LoginPage } from "./components/LoginPage.jsx";
import { Overview } from "./components/Overview.jsx";
import { PersonPanel } from "./components/PersonPanel.jsx";
import { PhoneTree } from "./components/PhoneTree.jsx";
import { SettingsDialog } from "./components/SettingsDialog.jsx";
import { Tree } from "./components/Tree.jsx";

// The address ends in the selected person's ID, so it can be shared.
const personInAddress = () => location.hash.slice(1) || ROOT_ID;

export function App() {
  const database = useDatabase();
  const { members, canEdit, store } = database;
  const family = useMemo(() => (members ? createFamily(members) : null), [members]);
  const phone = useIsPhone();
  const [settings, changeSetting] = useSettings();
  const [guest, browseAsGuest] = useGuest();
  const [selectedId, setSelectedId] = useState(personInAddress);
  const [rootId, setRootId] = useState(ROOT_ID); // Whom the tree starts from.
  const [view, setView] = useState("tree"); // "tree", "all" or "days"
  const [panel, setPanel] = useState("person"); // "person" or "compare"
  const [sheetOpen, setSheetOpen] = useState(false); // On phones the panel replaces the tree.
  const [task, setTask] = useState(null); // { type: "edit" | "child" | "spouse" | "delete", id }
  const [exporting, setExporting] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const select = useCallback((id, { remember = true } = {}) => {
    setSelectedId(id);
    if (remember && id !== personInAddress()) history.pushState(null, "", `#${id}`);
    // Someone outside the shown part brings the whole tree back. A person who
    // was just added may not have arrived yet; they are always inside.
    if (family?.get(id) && !family.isWithin(id, rootId)) setRootId(ROOT_ID);
    setView("tree");
    setPanel("person");
    setSheetOpen(false);
  }, [family, rootId]);

  // The browser's back and forward buttons, or an edited address.
  useEffect(() => {
    const follow = () => select(personInAddress(), { remember: false });
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, [select]);

  async function signOut() {
    await store.signOut();
    browseAsGuest(false);
    setTask(null);
  }

  // Phones open their own share sheet; elsewhere the address is copied.
  async function share(person) {
    const url = `${location.origin}${location.pathname}#${person.id}`;
    try {
      if (phone && navigator.share) await navigator.share({ title: `${person.name}, gia phả họ Nguyễn Văn`, url });
      else {
        await navigator.clipboard.writeText(url);
        setToast("Đã chép liên kết.");
      }
    } catch (error) {
      if (error.name !== "AbortError") setToast("Không chia sẻ được. Hãy chép địa chỉ trên trình duyệt.");
    }
  }

  // Without a database there is nothing to sign in to.
  if (store && !database.admin && !guest) {
    if (!database.adminChecked) return <p className="loading" role="status">Đang tải gia phả…</p>;
    return <LoginPage store={store} onGuest={() => browseAsGuest(true)} />;
  }

  const header = (
    <Header
      family={family} view={view} admin={database.admin} canSignIn={Boolean(store)}
      onView={next => { setView(next); setSheetOpen(false); setPanel("person"); }}
      onSelect={select} onSettings={() => setSettingsOpen(true)} onExport={() => setExporting(true)}
      onSignIn={() => browseAsGuest(false)} onSignOut={signOut}
    />
  );

  if (!family) {
    return <div className="app">{header}<main className="loading" role="status">Đang tải gia phả…</main></div>;
  }

  // The selected person may have been deleted here or by another admin.
  const found = family.get(selectedId);
  const person = family.get(found?.spouseOf) || found || family.get(ROOT_ID);
  const root = family.isWithin(person.id, rootId) ? family.get(rootId) : family.get(ROOT_ID);
  const showTree = view === "tree";
  const showPanel = showTree && (!phone || sheetOpen);
  const taskPerson = task && family.get(task.id);

  function finish(text, nextId) {
    setTask(null);
    setToast(text);
    if (nextId) select(nextId);
  }

  return (
    <div className="app">
      {header}
      <AdminBar database={database} family={family} onDone={setToast} />
      {showTree && root.id !== ROOT_ID && (
        <div className="notice-bar">
          <span>Cây đang bắt đầu từ {root.name}, đời {family.generationOf(root.id)}.</span>
          <button className="button" onClick={() => setRootId(ROOT_ID)}>Xem từ cụ tổ</button>
        </div>
      )}
      <main className="main">
        {showTree && !phone && (
          <Tree family={family} root={root} person={person} editing={canEdit} settings={settings} onSelect={select} onTask={setTask} />
        )}
        {showTree && phone && !sheetOpen && (
          <PhoneTree family={family} root={root} person={person} editing={canEdit} settings={settings} onSelect={select} onTask={setTask}
            onDetails={() => setSheetOpen(true)} />
        )}
        {view === "all" && <Overview family={family} onSelect={select} />}
        {view === "days" && <Anniversaries family={family} onSelect={select} />}
        {showPanel && (
          <aside className="panel" aria-label="Thông tin">
            {phone && (
              <button className="link" onClick={() => { setSheetOpen(false); setPanel("person"); }}>
                <Icon name="back" />Về cây
              </button>
            )}
            {panel === "compare"
              ? <ComparePanel key={person.id} family={family} person={person} onClose={() => setPanel("person")} />
              : <PersonPanel family={family} person={person} editing={canEdit} onSelect={select} onTask={setTask}
                  onSetRoot={person.id === root.id || !family.childrenOf(person.id).length ? null
                    : () => { setRootId(person.id); setSheetOpen(false); }}
                  onCompare={() => setPanel("compare")} onShare={() => share(person)} />}
          </aside>
        )}
      </main>
      {taskPerson && task.type === "delete" && (
        <DeleteDialog family={family} person={taskPerson} store={store} onClose={() => setTask(null)}
          onDone={() => finish(`Đã xóa ${taskPerson.name}.`, taskPerson.id === person.id ? taskPerson.parentId : null)} />
      )}
      {taskPerson && task.type !== "delete" && (
        <EditDialog family={family} mode={task.type} person={taskPerson} store={store} onClose={() => setTask(null)}
          onDone={(name, newId) => finish(`Đã lưu ${name}.`, task.type === "child" ? newId : null)} />
      )}
      {settingsOpen && (
        <SettingsDialog family={family} settings={settings} onChange={changeSetting} onClose={() => setSettingsOpen(false)} />
      )}
      {exporting && (
        <ExportDialog family={family} person={person} settings={settings} onClose={() => setExporting(false)}
          onDone={() => { setExporting(false); setToast("Đã tạo tệp."); }} />
      )}
      <div className="toast" role="status">{toast}</div>
    </div>
  );
}
