import { useRef, useState } from "react";
import { ROOT_ID } from "../lib/family.js";

export function Header({ family, view, theme, user, canSignIn, onView, onSelect, onToggleTheme, onSignIn, onSignOut }) {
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
        </nav>
        <Search family={family} onSelect={onSelect} />
        <div className="header-actions">
          <button className="header-button" onClick={onToggleTheme}>{theme === "dark" ? "Sáng" : "Tối"}</button>
          {canSignIn && (user
            ? <button className="header-button admin signed-in" title={user.email} onClick={onSignOut}>Đăng xuất</button>
            : <button className="header-button admin" onClick={onSignIn}>Quản trị</button>)}
        </div>
      </div>
      <svg className="waves" aria-hidden="true">
        <defs>
          <pattern id="wave" width="20" height="10" patternUnits="userSpaceOnUse">
            <circle cx="10" cy="11" r="9" /><circle cx="10" cy="11" r="6" /><circle cx="10" cy="11" r="3" />
          </pattern>
        </defs>
        <rect width="100%" height="10" fill="url(#wave)" />
      </svg>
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
