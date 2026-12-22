// Turns the edit form into a member record, with checks and a list of changes.
const FIELDS = [
  ["name", "Họ tên"], ["gender", "Giới tính"], ["alias", "Tên tự, hiệu"],
  ["birthYear", "Năm sinh"], ["deathYear", "Năm mất"], ["death", "Ngày giỗ"],
  ["position", "Thứ tự"], ["otherParentId", "Cha hoặc mẹ còn lại"], ["adopted", "Con nuôi"], ["burialPlace", "Nơi an táng"], ["notes", "Ghi chú"]
];
const LIMITS = { name: 200, alias: 200, burialPlace: 300, notes: 5000 }; // Same limits as firestore.rules.

export const EMPTY_FORM = {
  name: "", gender: "male", alias: "", birthYear: "", deathYear: "", deathDay: "", deathMonth: "", position: "", otherParentId: "", adopted: false, burialPlace: "", notes: ""
};

export const siblingsInOrder = (member, family) =>
  (member.spouseOf ? family.spousesOf(member.spouseOf) : family.childrenOf(member.parentId));

// An empty position means last.
export function formFromMember(member, family) {
  return {
    name: member.name,
    gender: member.gender,
    alias: member.alias || "",
    birthYear: String(member.birthYear || ""),
    deathYear: String(member.deathYear || ""),
    deathDay: String(member.deathDay || ""),
    deathMonth: String(member.deathMonth || ""),
    position: String(siblingsInOrder(member, family).findIndex(sibling => sibling.id === member.id) + 1 || ""),
    otherParentId: member.otherParentId || "",
    adopted: member.adopted,
    burialPlace: member.burialPlace || "",
    notes: member.notes || ""
  };
}

// A new child gets the only spouse as other parent; a new spouse gets the other gender.
export function formForNew(mode, relative, family) {
  if (mode === "spouse") return { ...EMPTY_FORM, gender: relative.gender === "male" ? "female" : "male" };
  const partners = family.spousesOf(relative.id);
  return { ...EMPTY_FORM, otherParentId: partners.length === 1 ? partners[0].id : "" };
}

export function validateForm(form) {
  if (!form.name.trim()) return "Cần nhập họ tên.";
  for (const [key, label] of [["birthYear", "Năm sinh"], ["deathYear", "Năm mất"]]) {
    const year = form[key].trim();
    if (year && !(/^\d{4}$/.test(year) && Number(year) >= 1000 && Number(year) <= new Date().getFullYear())) {
      return `${label} cần là bốn chữ số và không ở tương lai.`;
    }
  }
  if (form.birthYear.trim() && form.deathYear.trim() && Number(form.deathYear) < Number(form.birthYear)) {
    return "Năm mất phải sau năm sinh.";
  }
  if (!form.deathDay !== !form.deathMonth) return "Ngày giỗ cần cả ngày và tháng.";
  for (const [key, limit] of Object.entries(LIMITS)) {
    if (form[key].trim().length > limit) return `${FIELDS.find(field => field[0] === key)[1]} dài quá ${limit} ký tự.`;
  }
  return "";
}

function display(form, key, family) {
  if (key === "gender") return form.gender === "male" ? "Nam" : "Nữ";
  if (key === "death") return form.deathDay || form.deathMonth ? `${form.deathDay} tháng ${form.deathMonth} âm lịch` : "";
  if (key === "otherParentId") return family.get(form.otherParentId)?.name || "";
  if (key === "position") return form.position && `thứ ${form.position}`;
  if (key === "adopted") return form.adopted ? "Có" : "";
  return form[key].trim();
}

// `before` is null for a new person.
export function listChanges(before, after, family) {
  return FIELDS
    .map(([key, label]) => ({
      key, label,
      from: before ? display(before, key, family) : "",
      to: display(after, key, family),
      changed: key === "otherParentId" && before
        ? before.otherParentId !== after.otherParentId
        : (before ? display(before, key, family) : "") !== display(after, key, family)
    }))
    .filter(change => change.changed)
    .map(({ key, label, from, to }) => ({ key, label, from: before ? from || "trống" : "", to: to || "trống" }));
}

// Optional fields are left out when empty, as firestore.rules expects.
export function recordFromForm(form, place) {
  const record = {
    name: form.name.trim(),
    gender: form.gender,
    parentId: place.parentId,
    otherParentId: form.otherParentId || null,
    spouseOf: place.spouseOf,
    order: place.order,
    adopted: form.adopted
  };
  if (form.alias.trim()) record.alias = form.alias.trim();
  if (form.burialPlace.trim()) record.burialPlace = form.burialPlace.trim();
  if (form.notes.trim()) record.notes = form.notes.trim();
  if (form.birthYear.trim()) record.birthYear = Number(form.birthYear);
  if (form.deathYear.trim()) record.deathYear = Number(form.deathYear);
  if (form.deathDay) {
    record.deathDay = Number(form.deathDay);
    record.deathMonth = Number(form.deathMonth);
  }
  if (place.source) record.source = place.source;
  return record;
}

export function placeForNew(mode, relative) {
  return { parentId: mode === "child" ? relative.id : null, spouseOf: mode === "spouse" ? relative.id : null };
}

// The order number for a place among siblings (or wives), and the siblings
// that have to move for it. `id` is null for a new person.
export function placeInOrder(siblings, id, position) {
  const now = siblings.findIndex(sibling => sibling.id === id) + 1;
  if (!position) return { order: Math.max(0, ...siblings.map(sibling => sibling.order)) + 1, moves: [] };
  if (now === Number(position)) return { order: siblings[now - 1].order, moves: [] };
  const line = siblings.filter(sibling => sibling.id !== id);
  line.splice(Number(position) - 1, 0, null);
  return {
    order: Number(position),
    moves: line.flatMap((sibling, index) =>
      (sibling && sibling.order !== index + 1 ? [{ id: sibling.id, order: index + 1 }] : []))
  };
}
