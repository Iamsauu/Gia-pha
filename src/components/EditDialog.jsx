import { useState } from "react";
import { ConflictError } from "../data/errors.js";
import { formForNew, formFromMember, listChanges, placeForNew, recordFromForm, validateForm } from "../lib/memberForm.js";
import { spouseWord } from "../lib/family.js";
import { describeError, Dialog } from "./Dialog.jsx";

const numbers = count => Array.from({ length: count }, (_, index) => String(index + 1));

// Edits a person, or adds a child or spouse to them. Nothing is saved until
// the list of changes has been confirmed.
export function EditDialog({ family, mode, person, store, onClose, onDone }) {
  // The version that was opened, so a change made elsewhere meanwhile is noticed.
  const [opened] = useState(person);
  const [before] = useState(() => (mode === "edit" ? formFromMember(person) : null));
  const [form, setForm] = useState(() => before || formForNew(mode, person, family));
  const [step, setStep] = useState("form");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const word = spouseWord(person);
  const title = { edit: `Sửa ${opened.name}`, child: `Thêm con của ${opened.name}`, spouse: `Thêm ${word} của ${opened.name}` }[mode];
  const parent = mode === "child" ? person : family.get(person.parentId);
  const changes = listChanges(before, form, family);

  function change(event) {
    const { name, type, checked, value } = event.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
    setError("");
  }

  function review(event) {
    event.preventDefault();
    const problem = validateForm(form) || (!changes.length && "Chưa có thay đổi nào.");
    if (problem) setError(problem);
    else setStep("review");
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      let newId = null;
      if (mode === "edit") await store.updateMember(opened, recordFromForm(form, opened));
      else newId = await store.addMember(recordFromForm(form, placeForNew(mode, person, family)));
      onDone(form.name.trim(), newId);
    } catch (problem) {
      if (!(problem instanceof ConflictError)) console.error(problem);
      setSaving(false);
      setError(problem instanceof ConflictError
        ? "Người khác vừa sửa hoặc xóa người này. Hãy đóng lại, xem bản mới rồi sửa lại."
        : describeError(problem));
    }
  }

  if (step === "review") {
    return (
      <Dialog title="Xác nhận thay đổi" lead={`${title}. Kiểm tra lại rồi mới lưu.`} busy={saving} onClose={onClose}>
        <dl className="changes">
          {changes.map(({ key, label, from, to }) => (
            <div key={key}><dt>{label}</dt><dd>{from && <del>{from}</del>}<ins>{to}</ins></dd></div>
          ))}
        </dl>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button" disabled={saving} autoFocus onClick={() => { setStep("form"); setError(""); }}>Quay lại sửa</button>
          <button className="button save" disabled={saving} onClick={save}>{saving ? "Đang lưu…" : "Xác nhận lưu"}</button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={title} lead="Bạn sẽ xem lại trước khi lưu." onClose={onClose}>
      <form onSubmit={review} noValidate>
        <label className="field">Họ tên
          <input name="name" value={form.name} onChange={change} autoFocus autoComplete="off" />
        </label>
        <div className="field-pair">
          <label className="field">Giới tính
            <select name="gender" value={form.gender} onChange={change}><option value="male">Nam</option><option value="female">Nữ</option></select>
          </label>
          <label className="field">Tên tự, hiệu
            <input name="alias" value={form.alias} onChange={change} autoComplete="off" />
          </label>
          <label className="field">Năm sinh
            <input name="birthYear" value={form.birthYear} onChange={change} inputMode="numeric" maxLength="4" autoComplete="off" />
          </label>
          <label className="field">Năm mất
            <input name="deathYear" value={form.deathYear} onChange={change} inputMode="numeric" maxLength="4" autoComplete="off" />
          </label>
          <label className="field">Giỗ, ngày âm
            <select name="deathDay" value={form.deathDay} onChange={change}>
              <option value="">Chưa rõ</option>{numbers(30).map(day => <option key={day}>{day}</option>)}
            </select>
          </label>
          <label className="field">Giỗ, tháng âm
            <select name="deathMonth" value={form.deathMonth} onChange={change}>
              <option value="">Chưa rõ</option>{numbers(12).map(month => <option key={month}>{month}</option>)}
            </select>
          </label>
        </div>
        {parent && mode !== "spouse" && (
          <>
            <label className="field">{parent.gender === "male" ? "Mẹ" : "Cha"}
              <select name="otherParentId" value={form.otherParentId} onChange={change}>
                <option value="">Chưa rõ</option>
                {family.spousesOf(parent.id).map(spouse => <option key={spouse.id} value={spouse.id}>{spouse.name}</option>)}
              </select>
            </label>
            <label className="check"><input type="checkbox" name="adopted" checked={form.adopted} onChange={change} />Con nuôi</label>
          </>
        )}
        <label className="field">Nơi an táng
          <input name="burialPlace" value={form.burialPlace} onChange={change} autoComplete="off" />
        </label>
        <label className="field">Ghi chú
          <textarea name="notes" rows="2" value={form.notes} onChange={change} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button" type="button" onClick={onClose}>Hủy</button>
          <button className="button save" type="submit">Xem lại</button>
        </div>
      </form>
    </Dialog>
  );
}
