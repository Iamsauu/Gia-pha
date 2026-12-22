import { useState } from "react";
import { ConflictError } from "../data/errors.js";
import { formForNew, formFromMember, listChanges, placeForNew, placeInOrder, recordFromForm, siblingsInOrder, validateForm } from "../lib/memberForm.js";
import { spouseWord } from "../lib/family.js";
import { describeError, Dialog } from "./Dialog.jsx";

const numbers = count => Array.from({ length: count }, (_, index) => String(index + 1));

// Edits a person, or adds a child or spouse to them. Nothing is saved until
// the list of changes has been confirmed.
export function EditDialog({ family, mode, person, otherParentId, store, onClose, onDone }) {
  // The version that was opened, so a change made elsewhere meanwhile is noticed.
  const [opened, setOpened] = useState(person);
  const [before, setBefore] = useState(() => (mode === "edit" ? formFromMember(person, family) : null));
  const [form, setForm] = useState(() => before || { ...formForNew(mode, person, family), ...(otherParentId && { otherParentId }) });
  const [step, setStep] = useState("form");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const word = spouseWord(person);
  const title = { edit: `Sửa ${opened.name}`, child: `Thêm con của ${opened.name}`, spouse: `Thêm ${word} của ${opened.name}` }[mode];
  const parent = mode === "child" ? person : family.get(person.parentId);
  const siblings = mode === "edit" ? siblingsInOrder(person, family) : family[mode === "child" ? "childrenOf" : "spousesOf"](person.id);
  const isSpouse = mode === "spouse" || Boolean(mode === "edit" && person.spouseOf);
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

  // Esc is easy to press by accident, so it does not throw away what was typed.
  function escape() {
    if (changes.length && mode === "edit" || form.name.trim() && mode !== "edit") {
      setError("Có thay đổi chưa lưu. Nhấn Hủy nếu muốn bỏ.");
      setStep("form");
    } else onClose();
  }

  // Someone else saved first: their version becomes the starting point, and only
  // the fields changed here are put on top, to be confirmed again.
  function takeOver(member) {
    const latest = formFromMember(member, family);
    const mine = Object.entries(form).filter(([key, value]) => value !== before[key]);
    setOpened(member);
    setBefore(latest);
    setForm({ ...latest, ...Object.fromEntries(mine) });
    setError("Người khác vừa sửa người này. Đã nạp bản mới và giữ các thay đổi của bạn. Hãy kiểm tra lại rồi lưu.");
  }

  async function save(addAnother) {
    setSaving(true);
    setError("");
    try {
      let newId = null;
      const { order, moves } = placeInOrder(siblings, mode === "edit" ? opened.id : null, form.position);
      const place = mode === "edit" ? opened : placeForNew(mode, person);
      const record = recordFromForm(form, { ...place, order });
      if (mode === "edit") await store.updateMember(opened, record, moves);
      else newId = await store.addMember(record, moves);
      onDone(form.name.trim(), newId, addAnother === true && { otherParentId: form.otherParentId });
    } catch (problem) {
      if (!(problem instanceof ConflictError)) console.error(problem);
      setSaving(false);
      if (problem.latest) takeOver(problem.latest);
      else if (problem instanceof ConflictError) setError("Người khác vừa xóa người này, nên không lưu được.");
      else setError(describeError(problem));
    }
  }

  if (step === "review") {
    return (
      <Dialog title="Xác nhận thay đổi" lead={`${title}. Kiểm tra lại rồi mới lưu.`} busy={saving} onClose={escape}>
        <dl className="changes">
          {changes.map(({ key, label, from, to }) => (
            <div key={key}><dt>{label}</dt><dd>{from && <del>{from}</del>}<ins>{to}</ins></dd></div>
          ))}
        </dl>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button" disabled={saving} autoFocus onClick={() => { setStep("form"); setError(""); }}>Quay lại sửa</button>
          {mode === "child" && (
            <button className="button" disabled={saving} onClick={() => save(true)}>Lưu và thêm con nữa</button>
          )}
          <button className="button save" disabled={saving} onClick={save}>{saving ? "Đang lưu…" : "Xác nhận lưu"}</button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={title} lead="Bạn sẽ xem lại trước khi lưu." onClose={escape}>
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
        {(siblings.length > 1 || mode !== "edit" && siblings.length > 0) && (
          <label className="field">{isSpouse ? "Thứ tự vợ, chồng" : "Con thứ"}
            <select name="position" value={form.position} onChange={change}>
              {mode !== "edit" && <option value="">Cuối cùng</option>}
              {numbers(siblings.length).map(number => <option key={number}>{number}</option>)}
            </select>
          </label>
        )}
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
