// Admin editing: add, edit and delete family members directly on the tree.
// The site is static, so the password only hides the editing tools: anyone who
// reads this file can bypass it. Edits are stored in this browser
// (localStorage) until they are downloaded and committed to the repository.
// Change the password with: node tools/set-admin-password.js "<new password>"
const ADMIN_PASSWORD = {
  salt: "e31f3fb99549d76e",
  hash: "1512ed6becb987d769d0262ba48186b8dc95d5e453aee9e4a3403f1f4610bd66"
};

class GiaPhaAdmin {
  static STORAGE_KEY = "giapha-admin-data";
  static SESSION_KEY = "giapha-admin-session";
  static ROLES = [["husband", "Chồng"], ["wife", "Vợ"]];
  static PERSON_FIELDS = [["name", "Họ tên"], ["title", "Vai vế"], ["alias", "Hiệu"], ["anniversary", "Ngày giỗ (ngày-tháng âm lịch)"], ["notes", "Ghi chú"]];

  static loadSavedData() {
    try {
      const saved = JSON.parse(localStorage.getItem(GiaPhaAdmin.STORAGE_KEY));
      return saved?.id && saved.children ? saved : null;
    } catch {
      return null;
    }
  }

  static async hashPassword(password) {
    const bytes = new TextEncoder().encode(`${ADMIN_PASSWORD.salt}:${password}`);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
  }

  static slug(text) {
    return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d")
      .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "member";
  }

  static find(root, id, parent = null) {
    if (root.id === id) return { node: root, parent };
    for (const child of root.children || []) {
      const found = GiaPhaAdmin.find(child, id, root);
      if (found) return found;
    }
    return null;
  }

  static count(node) {
    return 1 + (node.children || []).reduce((sum, child) => sum + GiaPhaAdmin.count(child), 0);
  }

  constructor(visualizer, publishedData) {
    this.visualizer = visualizer;
    this.publishedData = publishedData;
    this.isAdmin = sessionStorage.getItem(GiaPhaAdmin.SESSION_KEY) === "1";
    this.buildUi();
    visualizer.onAdminAction = (action, nodeId) => this.handleAction(action, nodeId);
    this.refresh();
  }

  get data() {
    return this.visualizer.rawData;
  }

  buildUi() {
    this.loginButton = document.createElement("button");
    this.loginButton.id = "btn-admin";
    this.loginButton.type = "button";
    this.loginButton.className = "btn-control btn-admin";
    this.loginButton.addEventListener("click", () => this.isAdmin ? this.logout() : this.openLogin());
    document.querySelector(".header-actions").append(this.loginButton);

    this.banner = document.createElement("div");
    this.banner.className = "admin-banner";
    this.banner.hidden = true;
    this.bannerText = document.createElement("span");
    const download = this.makeButton("Tải family_tree.json", "tool-button", () => this.download());
    this.discardButton = this.makeButton("Bỏ mọi thay đổi", "tool-button admin-danger", () => this.discard());
    this.banner.append(this.bannerText, download, this.discardButton);
    document.querySelector(".view-toolbar").after(this.banner);

    this.dialog = document.createElement("dialog");
    this.dialog.className = "admin-dialog";
    this.dialog.addEventListener("keydown", event => event.stopPropagation());
    document.body.append(this.dialog);
  }

  makeButton(label, className, onClick, type = "button") {
    const button = document.createElement("button");
    button.type = type;
    button.className = className;
    button.textContent = label;
    if (onClick) button.addEventListener("click", onClick);
    return button;
  }

  refresh() {
    document.body.classList.toggle("is-admin", this.isAdmin);
    this.loginButton.textContent = this.isAdmin ? "Thoát quản trị" : "Quản trị";
    this.loginButton.title = this.isAdmin ? "Thoát chế độ quản trị" : "Đăng nhập quản trị";
    const hasLocalEdits = Boolean(localStorage.getItem(GiaPhaAdmin.STORAGE_KEY));
    this.banner.hidden = !this.isAdmin && !hasLocalEdits;
    this.discardButton.hidden = !hasLocalEdits;
    this.bannerText.textContent = hasLocalEdits
      ? "Bản gia phả trên máy này có thay đổi chưa xuất bản. Tải family_tree.json và cập nhật kho mã để mọi người cùng thấy."
      : "Chế độ quản trị: dùng các nút ✎ + ✕ trên từng thẻ để sửa cây. Mọi thay đổi đều cần xác nhận trước khi lưu.";
    this.visualizer.render(this.visualizer.rootNode);
  }

  // Generic dialog: title, body nodes and action buttons. Resolves with the action value.
  showDialog(title, body, actions) {
    return new Promise(resolve => {
      const form = document.createElement("form");
      form.method = "dialog";
      const heading = document.createElement("h2");
      heading.textContent = title;
      const footer = document.createElement("div");
      footer.className = "admin-dialog-actions";
      for (const action of actions) {
        const button = this.makeButton(action.label, `tool-button ${action.className || ""}`, null, action.submit ? "submit" : "button");
        button.value = action.value;
        if (!action.submit) button.addEventListener("click", () => this.dialog.close(action.value));
        footer.append(button);
      }
      form.append(heading, ...body, footer);
      form.addEventListener("submit", event => {
        event.preventDefault();
        const submitter = event.submitter?.value || "submit";
        const error = actions.find(action => action.value === submitter)?.validate?.(form);
        const errorBox = form.querySelector(".admin-error");
        if (error) {
          errorBox.textContent = error;
          errorBox.hidden = false;
          return;
        }
        this.dialog.close(submitter);
      });
      const errorBox = document.createElement("p");
      errorBox.className = "admin-error";
      errorBox.setAttribute("role", "alert");
      errorBox.hidden = true;
      footer.before(errorBox);
      this.dialog.replaceChildren(form);
      this.dialog.returnValue = "cancel";
      this.dialog.addEventListener("close", () => resolve({ value: this.dialog.returnValue, form }), { once: true });
      this.dialog.showModal();
      form.querySelector("input, select, textarea, button[type=submit]")?.focus();
    });
  }

  field(label, name, value = "", { type = "text", options = null, required = false } = {}) {
    const wrapper = document.createElement("label");
    wrapper.className = "admin-field";
    const caption = document.createElement("span");
    caption.textContent = label;
    let input;
    if (options) {
      input = document.createElement("select");
      for (const [optionValue, optionLabel] of options) {
        const option = document.createElement("option");
        option.value = optionValue;
        option.textContent = optionLabel;
        input.append(option);
      }
    } else if (type === "textarea") {
      input = document.createElement("textarea");
      input.rows = 2;
    } else {
      input = document.createElement("input");
      input.type = type;
    }
    input.name = name;
    input.value = value;
    input.required = required;
    wrapper.append(caption, input);
    return wrapper;
  }

  async openLogin() {
    const password = this.field("Mật khẩu quản trị", "password", "", { type: "password", required: true });
    password.querySelector("input").autocomplete = "current-password";
    let ok = false;
    const { value } = await this.showDialog("Đăng nhập quản trị", [password], [
      { label: "Hủy", value: "cancel" },
      { label: "Đăng nhập", value: "login", submit: true, className: "admin-primary" }
    ]);
    if (value !== "login") return;
    const entered = this.dialog.querySelector("input[name=password]").value;
    try {
      ok = await GiaPhaAdmin.hashPassword(entered) === ADMIN_PASSWORD.hash;
    } catch {
      await this.notice("Không thể kiểm tra mật khẩu", "Trình duyệt cần mở trang qua https hoặc localhost.");
      return;
    }
    if (!ok) {
      await this.notice("Sai mật khẩu", "Mật khẩu không đúng. Vui lòng thử lại.");
      return;
    }
    this.isAdmin = true;
    sessionStorage.setItem(GiaPhaAdmin.SESSION_KEY, "1");
    this.refresh();
  }

  logout() {
    this.isAdmin = false;
    sessionStorage.removeItem(GiaPhaAdmin.SESSION_KEY);
    this.refresh();
  }

  notice(title, message) {
    const text = document.createElement("p");
    text.textContent = message;
    return this.showDialog(title, [text], [{ label: "Đóng", value: "close", className: "admin-primary" }]);
  }

  handleAction(action, nodeId) {
    if (!this.isAdmin) return;
    if (action === "edit") this.openEditor(nodeId, false);
    if (action === "add") this.openEditor(nodeId, true);
    if (action === "delete") this.confirmDelete(nodeId);
  }

  // Form for editing a member, or adding a child under parentId.
  async openEditor(nodeId, isNew) {
    const found = GiaPhaAdmin.find(this.data, nodeId);
    if (!found) return;
    const current = isNew ? { bloodline: "husband" } : found.node;
    const body = [];
    const intro = document.createElement("p");
    intro.className = "admin-intro";
    intro.textContent = isNew
      ? `Thêm con của ${found.node.name} (đời ${found.node.generation + 1}).`
      : `Đời ${current.generation} · ${current.name}`;
    body.push(intro, this.field("Người thuộc dòng họ", "bloodline", current.bloodline, { options: GiaPhaAdmin.ROLES }));
    for (const [role, roleLabel] of GiaPhaAdmin.ROLES) {
      const fieldset = document.createElement("fieldset");
      const legend = document.createElement("legend");
      legend.textContent = roleLabel;
      fieldset.append(legend);
      for (const [key, label] of GiaPhaAdmin.PERSON_FIELDS) {
        const defaultTitle = role === "husband" ? "Ông" : "Bà";
        const value = current[role]?.[key] ?? (isNew && key === "title" ? defaultTitle : "");
        fieldset.append(this.field(label, `${role}.${key}`, value, { type: key === "notes" ? "textarea" : "text" }));
      }
      body.push(fieldset);
    }
    body.push(
      this.field("Ghi chú chung", "notes", current.notes || "", { type: "textarea" }),
      this.field("Nguồn (trang:đời.ô, có thể bỏ trống)", "source", current.source || "")
    );
    const { value, form } = await this.showDialog(isNew ? "Thêm thành viên" : "Sửa thành viên", body, [
      { label: "Hủy", value: "cancel" },
      { label: "Tiếp tục", value: "next", submit: true, className: "admin-primary", validate: form => this.validate(form) }
    ]);
    if (value !== "next") return;

    const draft = this.readForm(form, isNew ? null : current, found.node);
    const changes = this.describeChanges(isNew ? {} : current, draft);
    if (!isNew && !changes.length) return this.notice("Không có thay đổi", "Thông tin chưa được sửa.");
    const confirmed = await this.confirmSave(
      isNew ? `Thêm ${draft.name} vào đời ${draft.generation}?` : `Lưu thay đổi cho ${current.name}?`,
      changes
    );
    if (!confirmed) return;
    const next = structuredClone(this.data);
    const target = GiaPhaAdmin.find(next, nodeId);
    if (isNew) {
      target.node.children = [...(target.node.children || []), draft];
    } else if (target.parent) {
      target.parent.children[target.parent.children.indexOf(target.node)] = draft;
    } else {
      Object.keys(target.node).forEach(key => delete target.node[key]);
      Object.assign(target.node, draft);
    }
    this.save(next, isNew ? draft.id : nodeId);
  }

  validate(form) {
    const values = Object.fromEntries(new FormData(form));
    const primary = values.bloodline;
    if (!values[`${primary}.name`]?.trim()) {
      return `Cần nhập họ tên ${primary === "wife" ? "vợ" : "chồng"} (người thuộc dòng họ).`;
    }
    for (const [role, roleLabel] of GiaPhaAdmin.ROLES) {
      const hasDetails = GiaPhaAdmin.PERSON_FIELDS.some(([key]) => key !== "name" && key !== "title" && values[`${role}.${key}`]?.trim());
      if (hasDetails && !values[`${role}.name`]?.trim()) return `Cần nhập họ tên ${roleLabel.toLowerCase()} hoặc xóa các thông tin khác của người này.`;
      const anniversary = values[`${role}.anniversary`]?.trim();
      if (anniversary) {
        const match = anniversary.match(/^(\d{1,2})-(\d{1,2})$/);
        if (!match || +match[1] < 1 || +match[1] > 30 || +match[2] < 1 || +match[2] > 12) {
          return `Ngày giỗ của ${roleLabel.toLowerCase()} phải có dạng ngày-tháng, ví dụ 16-12.`;
        }
      }
    }
    return null;
  }

  // Build a node with the repository's key order: id, name, generation, bloodline, source, husband, wife, notes, children.
  readForm(form, existing, parent) {
    const values = Object.fromEntries(new FormData(form));
    const people = {};
    for (const [role] of GiaPhaAdmin.ROLES) {
      const person = {};
      for (const [key] of GiaPhaAdmin.PERSON_FIELDS) {
        const value = values[`${role}.${key}`]?.trim();
        if (value) person[key] = value;
      }
      if (person.name) people[role] = person;
    }
    const name = [people.husband?.name, people.wife?.name].filter(Boolean).join(" & ");
    const generation = existing ? existing.generation : parent.generation + 1;
    const node = {
      id: existing ? existing.id : this.uniqueId(`gen${generation}_${GiaPhaAdmin.slug(people[values.bloodline].name)}`),
      name,
      generation,
      bloodline: values.bloodline
    };
    if (values.source?.trim()) node.source = values.source.trim();
    if (people.husband) node.husband = people.husband;
    if (people.wife) node.wife = people.wife;
    if (values.notes?.trim()) node.notes = values.notes.trim();
    if (existing?.children) node.children = existing.children;
    return node;
  }

  uniqueId(base) {
    let id = base;
    for (let index = 2; GiaPhaAdmin.find(this.data, id); index++) id = `${base}_${index}`;
    return id;
  }

  describeChanges(before, after) {
    const labels = { bloodline: "Người thuộc dòng họ", notes: "Ghi chú chung", source: "Nguồn" };
    const roleNames = Object.fromEntries(GiaPhaAdmin.ROLES);
    const show = (key, value) => key === "bloodline" ? roleNames[value] : value;
    const changes = [];
    for (const key of ["bloodline", "notes", "source"]) {
      if ((before[key] || "") !== (after[key] || "")) changes.push([labels[key], show(key, before[key]), show(key, after[key])]);
    }
    for (const [role, roleLabel] of GiaPhaAdmin.ROLES) {
      for (const [key, label] of GiaPhaAdmin.PERSON_FIELDS) {
        const old = before[role]?.[key] || "";
        const next = after[role]?.[key] || "";
        if (old !== next) changes.push([`${roleLabel} · ${label.replace(/ \(.*\)/, "")}`, old, next]);
      }
    }
    return changes;
  }

  async confirmSave(title, changes, warning = "") {
    const body = [];
    if (warning) {
      const text = document.createElement("p");
      text.className = "admin-warning";
      text.textContent = warning;
      body.push(text);
    }
    if (changes.length) {
      const list = document.createElement("dl");
      list.className = "admin-changes";
      for (const [label, before, after] of changes) {
        const term = document.createElement("dt");
        term.textContent = label;
        const detail = document.createElement("dd");
        const oldValue = document.createElement("del");
        oldValue.textContent = before || "(trống)";
        const newValue = document.createElement("ins");
        newValue.textContent = after || "(trống)";
        detail.append(oldValue, " → ", newValue);
        list.append(term, detail);
      }
      body.push(list);
    }
    const { value } = await this.showDialog(title, body, [
      { label: "Hủy", value: "cancel" },
      { label: "Xác nhận lưu", value: "save", className: warning ? "admin-danger" : "admin-primary" }
    ]);
    return value === "save";
  }

  async confirmDelete(nodeId) {
    const found = GiaPhaAdmin.find(this.data, nodeId);
    if (!found?.parent) return;
    const descendants = GiaPhaAdmin.count(found.node) - 1;
    const warning = descendants
      ? `Xóa ${found.node.name} sẽ xóa luôn ${descendants} hậu duệ trong nhánh này.`
      : `Xóa ${found.node.name} khỏi gia phả.`;
    if (!await this.confirmSave(`Xóa ${found.node.name}?`, [], warning)) return;
    const next = structuredClone(this.data);
    const target = GiaPhaAdmin.find(next, nodeId);
    target.parent.children = target.parent.children.filter(child => child.id !== nodeId);
    if (!target.parent.children.length) delete target.parent.children;
    this.save(next, target.parent.id);
  }

  save(next, focusId) {
    try {
      localStorage.setItem(GiaPhaAdmin.STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      this.notice("Không lưu được", `Trình duyệt từ chối lưu dữ liệu: ${error.message}`);
      return;
    }
    this.visualizer.replaceData(next, focusId);
    this.refresh();
  }

  download() {
    const blob = new Blob([`${JSON.stringify(this.data, null, 2)}\n`], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "family_tree.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  async discard() {
    const text = document.createElement("p");
    text.className = "admin-warning";
    text.textContent = "Mọi thay đổi chưa xuất bản trên máy này sẽ bị xóa và cây trở về bản đang công bố. Hãy tải family_tree.json trước nếu cần giữ lại.";
    const { value } = await this.showDialog("Bỏ mọi thay đổi?", [text], [
      { label: "Hủy", value: "cancel" },
      { label: "Bỏ thay đổi", value: "discard", className: "admin-danger" }
    ]);
    if (value !== "discard") return;
    localStorage.removeItem(GiaPhaAdmin.STORAGE_KEY);
    this.visualizer.replaceData(structuredClone(this.publishedData));
    this.refresh();
  }
}
