import { useRef, useState } from "react";
import { ROOT_ID } from "../lib/family.js";
import { Waves } from "./Waves.jsx";

// On phones the last three buttons sit in a menu.
export function Header({ family, view, admin, canSignIn, onView, onSelect, onSettings, onExport, onSignIn, onSignOut }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className="header">
      <div className="header-bar">
        <div className="brand">
          <h1>Gia phả họ Nguyễn Văn</h1>
          <p>Trưởng chi{family && ` · ${family.countDescendants(ROOT_ID) + 1} người qua ${family.generations} đời`}</p>
        </div>
        <nav className="tabs" aria-label="Cách xem">
          <button aria-pressed={view === "tree"} onClick={() => onView("tree")}>Cây</button>
          <button aria-pressed={view === "all"} onClick={() => onView("all")}>Toàn bộ</button>
          <button aria-pressed={view === "days"} onClick={() => onView("days")}>Lịch giỗ</button>
        </nav>
        <Search family={family} onSelect={onSelect} />
        <button className="header-button menu-button" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>Menu</button>
        <div className={menuOpen ? "header-actions open" : "header-actions"} onClick={() => setMenuOpen(false)}>
          {family && <button className="header-button" onClick={onExport}>Xuất</button>}
          {family && <button className="header-button" onClick={onSettings}>Cài đặt</button>}
          {canSignIn && (admin
            ? <button className="header-button admin signed-in" onClick={onSignOut}>Đăng xuất</button>
            : <button className="header-button admin" onClick={onSignIn}>Đăng nhập</button>)}
        </div>
      </div>
      <Waves />
    </header>
  );
}

function Search({ family, onSelect }) {
  const [query, setQuery] = useState("");
  const box = useRef(null);
  const results = family && query.trim() ? family.search(query) : null;

  function pick(result) {
    setQuery("");
    onSelect(result.treeId);
  }

  function handleKey(event) {
    if (event.key === "Escape") setQuery("");
    if (event.key === "Enter" && event.target.type === "search" && results?.length) pick(results[0]);
  }

  return (
    <div className="search" ref={box} onKeyDown={handleKey}
      onBlur={event => { if (!box.current.contains(event.relatedTarget)) setQuery(""); }}>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} autoComplete="off"
        aria-label="Tìm người trong gia phả" placeholder="Tìm tên hoặc hiệu, không cần dấu" />
      {results && (
        <div className="search-results">
          {/* Keeps focus in the field while pressing, so Safari does not close the list first. */}
          {results.map(result => (
            <button key={result.id} onMouseDown={event => event.preventDefault()} onClick={() => pick(result)}>
              {result.name}<small>{result.where}</small>
            </button>
          ))}
          {!results.length && <p role="status">Không tìm thấy ai có tên này.</p>}
        </div>
      )}
    </div>
  );
}
