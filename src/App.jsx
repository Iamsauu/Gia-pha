import { useCallback, useEffect, useMemo, useState } from "react";
import { useDatabase } from "./data/useDatabase.js";
import { useIsPhone, useTheme } from "./hooks.js";
import { createFamily, ROOT_ID } from "./lib/family.js";
import { AdminBar } from "./components/AdminBar.jsx";
import { ComparePanel } from "./components/ComparePanel.jsx";
import { DeleteDialog } from "./components/DeleteDialog.jsx";
import { EditDialog } from "./components/EditDialog.jsx";
import { Header } from "./components/Header.jsx";
import { Icon } from "./components/Icon.jsx";
import { MessageDialog } from "./components/Dialog.jsx";
import { Overview } from "./components/Overview.jsx";
import { PersonPanel } from "./components/PersonPanel.jsx";
import { PhoneTree } from "./components/PhoneTree.jsx";
import { Tree } from "./components/Tree.jsx";

export function App() {
  const database = useDatabase();
  const { members, canEdit, store } = database;
  const family = useMemo(() => (members ? createFamily(members) : null), [members]);
  const phone = useIsPhone();
  const [theme, toggleTheme] = useTheme();
  const [selectedId, setSelectedId] = useState(ROOT_ID);
  const [view, setView] = useState("tree"); // "tree" or "all"
  const [panel, setPanel] = useState("person"); // "person" or "compare"
  const [sheetOpen, setSheetOpen] = useState(false); // On phones the panel replaces the tree.
  const [task, setTask] = useState(null); // { type: "edit" | "child" | "spouse" | "delete", id }
  const [message, setMessage] = useState(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const select = useCallback(id => {
    setSelectedId(id);
    setView("tree");
    setPanel("person");
    setSheetOpen(false);
  }, []);

  async function signIn() {
    try {
      const { user } = await store.signIn();
      if (!await store.isAdmin(user)) {
        setMessage({
          title: "Chưa có quyền quản trị",
          text: `Tài khoản ${user.email} chưa có trong danh sách quản trị. Người quản lý gia phả cần thêm email này trước.`
        });
      }
    } catch (error) {
      if (["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(error.code)) return;
      console.error(error);
      setMessage({ title: "Không đăng nhập được", text: "Kiểm tra kết nối mạng và cho phép trang mở cửa sổ mới, rồi thử lại." });
    }
  }

  const header = (
    <Header
      family={family} view={view} theme={theme} user={database.user} canSignIn={Boolean(store)}
      onView={next => { setView(next); setSheetOpen(false); setPanel("person"); }}
      onSelect={select} onToggleTheme={toggleTheme} onSignIn={signIn} onSignOut={() => store.signOut()}
    />
  );

  if (!family) {
    return <div className="app">{header}<main className="loading" role="status">Đang tải gia phả…</main></div>;
  }

  // The selected person may have been deleted here or by another admin.
  const person = family.get(selectedId) || family.get(ROOT_ID);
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
      <main className="main">
        {showTree && !phone && (
          <Tree family={family} person={person} editing={canEdit} onSelect={select} onTask={setTask} />
        )}
        {showTree && phone && !sheetOpen && (
          <PhoneTree family={family} person={person} editing={canEdit} onSelect={select} onTask={setTask}
            onDetails={() => setSheetOpen(true)} />
        )}
        {view === "all" && <Overview family={family} onSelect={select} />}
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
                  onCompare={() => setPanel("compare")} />}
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
      {message && <MessageDialog {...message} onClose={() => setMessage(null)} />}
      <div className="toast" role="status">{toast}</div>
    </div>
  );
}
