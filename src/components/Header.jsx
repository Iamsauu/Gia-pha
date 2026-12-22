import { useState } from "react";
import { ROOT_ID } from "../lib/family.js";
import { PersonSearch } from "./PersonSearch.jsx";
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
        <PersonSearch family={family} label="Tìm người trong gia phả" placeholder="Tìm tên hoặc hiệu, không cần dấu"
          onPick={result => onSelect(result.treeId)} />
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
