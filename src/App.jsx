import { useEffect, useMemo, useState } from "react";
import { useDatabase } from "./data/useDatabase.js";
import { useGuest, useIsPhone, usePanelWidth, useSettings } from "./hooks.js";
import { createFamily, ROOT_ID } from "./lib/family.js";
import { useExpanded } from "./useExpanded.js";
import { addressOf, useRoute } from "./useRoute.js";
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
import { PanelResizer } from "./components/PanelResizer.jsx";
import { PersonPanel } from "./components/PersonPanel.jsx";
import { PhoneTree } from "./components/PhoneTree.jsx";
import { SettingsDialog } from "./components/SettingsDialog.jsx";
import { Tree } from "./components/Tree.jsx";

export function App() {
  const database = useDatabase();
  const { members, canEdit, store } = database;
  const family = useMemo(() => (members ? createFamily(members) : null), [members]);
  const phone = useIsPhone();
  const [settings, changeSetting] = useSettings();
  const [panelWidth, setPanelWidth] = usePanelWidth();
  const [guest, browseAsGuest] = useGuest();
  const [route, go] = useRoute();
  const { view, panel, sheet } = route;
  const [zoom, setZoom] = useState(1); // Of the tree, on wide screens.
  const [branchId, setBranchId] = useState(ROOT_ID); // The filter in the two lists.
  const [task, setTask] = useState(null); // { type: "edit" | "child" | "spouse" | "delete", id, … }
  const [exporting, setExporting] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  // The selected person may have been deleted here or by another admin.
  const found = family?.get(route.personId);
  const person = family && (family.get(found?.spouseOf) || found || family.get(ROOT_ID));
  const expanded = useExpanded(family, person?.id);

  // Someone outside the shown part brings the whole tree back.
  function select(id, changes) {
    if (!phone) expanded.openTo(id);
    const rootId = family.isWithin(id, route.rootId) ? route.rootId : ROOT_ID;
    go({ view: "tree", personId: id, rootId, panel: "person", sheet: false, ...changes });
  }

  async function signOut() {
    await store.signOut();
    browseAsGuest(false);
    setTask(null);
  }

  // Phones open their own share sheet; elsewhere the address is copied.
  async function share(person) {
    const url = `${location.origin}${location.pathname}${addressOf({ view: "tree", personId: person.id })}`;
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
  if (database.hasDatabase && !database.admin && !guest) {
    if (!database.adminChecked) return <p className="loading" role="status">Đang tải gia phả…</p>;
    if (store) return <LoginPage store={store} onGuest={() => browseAsGuest(true)} />;
  }

  const header = (
    <Header
      family={family} view={view} admin={database.admin} canSignIn={Boolean(store)}
      onView={next => go({ view: next, panel: "person", sheet: false })}
      onSelect={select} onSettings={() => setSettingsOpen(true)} onExport={() => setExporting(true)}
      onSignIn={() => browseAsGuest(false)} onSignOut={signOut}
    />
  );

  if (!family) {
    return <div className="app">{header}<main className="loading" role="status">Đang tải gia phả…</main></div>;
  }

  const root = family.isWithin(person.id, route.rootId) ? family.get(route.rootId) : family.get(ROOT_ID);
  const showTree = view === "tree";
  const showPanel = showTree && (!phone || sheet);
  const taskPerson = task && family.get(task.id);

  // Closing a branch that holds the selected person selects its first person.
  function toggle(id, open) {
    expanded.set(id, open);
    if (!open && family.isWithin(person.id, id)) go({ personId: id, panel: "person" });
  }

  function finishDelete() {
    setTask(null);
    setToast(`Đã xóa ${taskPerson.name}.`);
    if (taskPerson.id === person.id) go({ personId: taskPerson.parentId, panel: "person" }, { replace: true });
  }

  // `again` keeps the form open for the next child of the same parents.
  function finishEdit(name, newId, again) {
    setToast(`Đã lưu ${name}.`);
    setTask(again ? { ...task, ...again, round: (task.round || 0) + 1 } : null);
  }

  return (
    <div className="app">
      {header}
      <AdminBar database={database} onDone={setToast} />
      {showTree && root.id !== ROOT_ID && (
        <div className="notice-bar">
          <span>Cây đang bắt đầu từ {root.name}, đời {family.generationOf(root.id)}.</span>
          <button className="button" onClick={() => go({ rootId: ROOT_ID })}>Xem từ cụ tổ</button>
        </div>
      )}
      <main className="main" style={{ "--panel-width": `${panelWidth}px` }}>
        {showTree && !phone && (
          <Tree family={family} root={root} person={person} editing={canEdit} settings={settings} expanded={expanded} zoom={zoom}
            onZoom={setZoom} onSelect={select} onToggle={toggle} onVertical={value => changeSetting("vertical", value)} onTask={setTask} />
        )}
        {showTree && phone && !sheet && (
          <PhoneTree family={family} root={root} person={person} editing={canEdit} settings={settings} expanded={expanded}
            onSelect={select} onTask={setTask} onDetails={() => go({ sheet: true })} />
        )}
        {view === "all" && <Overview family={family} branchId={branchId} onBranch={setBranchId} onSelect={select} />}
        {view === "days" && <Anniversaries family={family} branchId={branchId} onBranch={setBranchId}
          onSelect={id => select(id, { sheet: true })} />}
        {showPanel && !phone && <PanelResizer width={panelWidth} onChange={setPanelWidth} />}
        {showPanel && (
          <aside className="panel" aria-label="Thông tin">
            {phone && (
              <button className="link" onClick={() => go({ sheet: false, panel: "person" })}>
                <Icon name="back" />Về cây
              </button>
            )}
            {panel === "compare"
              ? <ComparePanel key={person.id} family={family} person={person} onClose={() => go({ panel: "person" })} />
              : <PersonPanel family={family} person={person} editing={canEdit} onSelect={id => select(id, { sheet })} onTask={setTask}
                  onSetRoot={person.id === root.id || !family.childrenOf(person.id).length ? null
                    : () => go({ rootId: person.id, sheet: false })}
                  onCompare={() => go({ panel: "compare" })} onShare={() => share(person)} />}
          </aside>
        )}
      </main>
      {taskPerson && task.type === "delete" && (
        <DeleteDialog family={family} person={taskPerson} store={store} onClose={() => setTask(null)}
          onDone={finishDelete} />
      )}
      {taskPerson && task.type !== "delete" && (
        <EditDialog key={task.round} family={family} mode={task.type} person={taskPerson} otherParentId={task.otherParentId}
          store={store} onClose={() => setTask(null)} onDone={finishEdit} />
      )}
      {settingsOpen && (
        <SettingsDialog family={family} settings={settings} onChange={changeSetting} onClose={() => setSettingsOpen(false)} />
      )}
      {exporting && (
        <ExportDialog family={family} person={person} root={root} settings={settings} onClose={() => setExporting(false)}
          onDone={() => { setExporting(false); setToast("Đã tạo tệp."); }} />
      )}
      <div className="toast" role="status">{toast}</div>
    </div>
  );
}
