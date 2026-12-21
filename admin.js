// Admin editing: add, edit and delete family members directly on the tree.
// Visitors read the tree from Firestore; admins sign in with Google and may
// write only if their UID is listed in the "admins" collection (see
// firestore.rules and docs/admin.md). Without a Firebase config the page shows
// the embedded data read-only.
class GiaPhaAdmin {
  static ROLES = [["husband", "Chồng"], ["wife", "Vợ"]];
  static PERSON_FIELDS = [["name", "Họ tên"], ["title", "Vai vế"], ["alias", "Hiệu"], ["anniversary", "Ngày giỗ (ngày-tháng âm lịch)"], ["notes", "Ghi chú"]];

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

  constructor(visualizer) {
    this.visualizer = visualizer;
    this.store = null;
    this.user = null;
    this.isAdmin = false;
    this.version = 0; // Database version the page shows; 0 means the embedded copy.
    this.status = "";
    this.buildUi();
    visualizer.onAdminAction = (action, nodeId) => this.handleAction(action, nodeId);
    this.refresh();
    this.connect();
  }

  get data() {
    return this.visualizer.rawData;
  }

  async connect() {
    const config = window.GIAPHA_FIREBASE_CONFIG;
    if (!config) {
      this.loginButton.hidden = true;
      return;
    }
    try {
      const { createStore, ConflictError } = await import("./firebase-store.js");
      this.ConflictError = ConflictError;
      this.store = createStore(config);
    } catch (error) {
      console.warn("Không tải được Firebase, đang dùng dữ liệu có sẵn.", error);
      this.loginButton.hidden = true;
      return;
    }
    this.store.onUserChange(user => this.handleUser(user));
    await this.reload();
  }

  async reload() {
    try {
      const stored = await this.store.loadTree();
      if (stored) {
        this.version = stored.version;
        this.visualizer.replaceData(stored.data);
      }
      return true;
    } catch (error) {
      console.warn("Không đọc được dữ liệu từ Firestore, đang dùng dữ liệu có sẵn.", error);
      return false;
    }
  }

  async handleUser(user) {
    this.user = user;
    this.isAdmin = false;
    if (user) {
      try {
        this.isAdmin = await this.store.isAdmin(user);
      } catch (error) {
        console.warn("Không kiểm tra được quyền quản trị.", error);
      }
    }
    this.refresh();
    if (user && !this.isAdmin && this.signingIn) this.showNotAdmin(user);
    this.signingIn = false;
  }

  buildUi() {
    this.loginButton = document.createElement("button");
    this.loginButton.id = "btn-admin";
    this.loginButton.type = "button";
    this.loginButton.className = "btn-control btn-admin";
    this.loginButton.addEventListener("click", () => this.user ? this.logout() : this.login());
    document.querySelector(".header-actions").append(this.loginButton);

    this.banner = document.createElement("div");
    this.banner.className = "admin-banner";
    this.banner.hidden = true;
    this.bannerText = document.createElement("span");
    this.bannerText.setAttribute("role", "status");
    const download = this.makeButton("Tải bản sao JSON", "tool-button", () => this.download());
    this.banner.append(this.bannerText, download);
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
    this.loginButton.textContent = this.user ? "Đăng xuất" : "Quản trị";
    this.loginButton.title = this.user ? `Đăng xuất ${this.user.email}` : "Đăng nhập quản trị bằng Google";
    this.banner.hidden = !this.isAdmin;
    this.bannerText.textContent = this.status || `Đang quản trị: ${this.user?.email || ""}. Dùng các nút ✎ + ✕ trên từng thẻ để sửa cây; mọi thay đổi đều cần xác nhận trước khi lưu.`;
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

  async login() {
    if (!this.store) return;
    this.signingIn = true;
    try {
      await this.store.signIn();
    } catch (error) {
      this.signingIn = false;
      if (error?.code === "auth/popup-closed-by-user" || error?.code === "auth/cancelled-popup-request") return;
      await this.notice("Không đăng nhập được", error?.message || String(error));
    }
  }

  async logout() {
    await this.store?.signOut();
  }

  showNotAdmin(user) {
    const text = document.createElement("p");
    text.textContent = `Tài khoản ${user.email} chưa có quyền quản trị. Người quản lý Firebase cần thêm tài liệu admins/${user.uid} trong Firestore để cấp quyền.`;
    const uid = this.field("UID của tài khoản", "uid", user.uid);
    uid.querySelector("input").readOnly = true;
    return this.showDialog("Chưa có quyền quản trị", [text, uid], [{ label: "Đóng", value: "close", className: "admin-primary" }]);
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
    await this.save(next, isNew ? draft.id : nodeId, isNew ? `Thêm ${draft.name}` : `Sửa ${current.name}`);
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
    await this.save(next, target.parent.id, `Xóa ${found.node.name}`);
  }

  // Runs only after the admin confirmed. The tree on screen changes only once the database accepted the write.
  async save(next, focusId, summary) {
    if (!this.isAdmin || !this.store) return;
    this.status = "Đang lưu…";
    this.refresh();
    try {
      this.version = await this.store.saveTree(next, this.version, summary);
      this.visualizer.replaceData(next, focusId);
      this.status = `Đã lưu: ${summary}.`;
    } catch (error) {
      this.status = "";
      if (error instanceof this.ConflictError) {
        await this.reload();
        await this.notice("Chưa lưu", "Dữ liệu vừa được người khác thay đổi. Cây đã được tải lại bản mới nhất; hãy làm lại thay đổi của bạn.");
      } else {
        await this.notice("Không lưu được", `Thay đổi chưa được lưu: ${error?.message || error}`);
      }
    }
    this.refresh();
    setTimeout(() => {
      if (this.status.startsWith("Đã lưu")) {
        this.status = "";
        this.refresh();
      }
    }, 5000);
  }

  download() {
    const blob = new Blob([`${JSON.stringify(this.data, null, 2)}\n`], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "family_tree.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
}
