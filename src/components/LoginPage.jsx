import { useState } from "react";
import { NotAdminError } from "../data/errors.js";
import { Waves } from "./Waves.jsx";

export function LoginPage({ store, onGuest }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.target);
    if (!form.get("username").trim() || !form.get("password")) {
      setError("Cần nhập tên đăng nhập và mật khẩu.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await store.signIn(form.get("username"), form.get("password"));
      // The app replaces this page once it knows the admin.
    } catch (problem) {
      setError(describe(problem));
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <div className="login-top">
        <h1>Gia phả họ Nguyễn Văn</h1>
        <p>Trưởng chi</p>
        <Waves />
      </div>
      <div className="login-body">
        <form onSubmit={submit} noValidate>
          <h2>Đăng nhập quản trị</h2>
          <label className="field">Tên đăng nhập
            <input name="username" autoComplete="username" autoCapitalize="none" spellCheck="false" />
          </label>
          <label className="field">Mật khẩu
            <input name="password" type="password" autoComplete="current-password" />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="button save" type="submit" disabled={busy}>{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
        </form>
        <div className="login-guest">
          <p className="soft">Chỉ quản trị viên cần đăng nhập để sửa gia phả.</p>
          <button className="button" type="button" onClick={onGuest}>Tiếp tục với tư cách khách, chỉ xem</button>
        </div>
      </div>
    </main>
  );
}

function describe(error) {
  if (error instanceof NotAdminError) return "Tài khoản này không có quyền quản trị.";
  switch (error.code) {
    case "auth/invalid-credential":
    case "auth/invalid-email":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Sai tên đăng nhập hoặc mật khẩu.";
    case "auth/user-disabled":
      return "Tài khoản này đã bị khóa.";
    case "auth/too-many-requests":
      return "Đã thử sai quá nhiều lần. Đợi vài phút rồi thử lại.";
    default:
      console.error(error);
      return "Không đăng nhập được. Kiểm tra kết nối mạng rồi thử lại.";
  }
}
