// Drives the real app against the Firebase emulators: npm run test:app
// Set SCREENSHOTS=<folder> to keep pictures of each screen.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { createServer } from "vite";

const { chromium } = createRequire(import.meta.url)("playwright");
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const shots = process.env.SCREENSHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const env = await initializeTestEnvironment({
  projectId: "demo-giapha",
  firestore: { rules: read("../firestore.rules"), host: "127.0.0.1", port: 8080 }
});
const direct = work => env.withSecurityRulesDisabled(context => work(context.firestore()));
const readMember = async id => {
  let data;
  await direct(async db => { data = (await getDoc(doc(db, "members", id))).data(); });
  return data;
};

await env.clearFirestore();

// Accounts are made in the Firebase console on the real project.
const AUTH = "http://127.0.0.1:9099";
await fetch(`${AUTH}/emulator/v1/projects/demo-giapha/accounts`, { method: "DELETE" });
async function createAccount(email, password) {
  const response = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password })
  });
  return (await response.json()).localId;
}
const adminId = await createAccount("quantri@gia-pha.local", "mat-khau-1");
await createAccount("nguoila@gia-pha.local", "mat-khau-2");
await direct(async db => {
  await setDoc(doc(db, "admins", adminId), { name: "Admin" });
  await setDoc(doc(db, "family/tree"), {
    data: JSON.stringify(JSON.parse(read("../family_tree.json"))), version: 1,
    updatedAt: serverTimestamp(), updatedBy: "x"
  });
});

const server = await createServer({ root: new URL("..", import.meta.url).pathname, logLevel: "error" });
await server.listen();
const browser = await chromium.launch();
const problems = [];

async function open(options) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => problems.push(String(error)));
  page.on("console", message => { if (message.type() === "error") problems.push(`${message.text()} ${message.location().url}`); });
  await page.goto(`http://127.0.0.1:8000/?emulator`);
  await page.getByRole("heading", { name: "Đăng nhập quản trị" }).waitFor();
  return page;
}
async function signIn(page, username, password) {
  await page.getByLabel("Tên đăng nhập").fill(username);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByLabel("Mật khẩu").press("Enter");
}
const asGuest = page => button(page, "Tiếp tục với tư cách khách, chỉ xem").click();
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
const button = (page, name, exact = true) => page.getByRole("button", { name, exact });
const dialog = page => page.getByRole("dialog");
const toast = (page, text) => page.locator(".toast", { hasText: text }).waitFor();
const fitsWidth = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
// On phones these buttons are in a menu.
async function press(page, name) {
  if (page.viewportSize().width < 760) await button(page, "Menu").click();
  await button(page, name).click();
}
// `branches` are the only names to tick; without them the whole tree is saved.
async function exportFile(page, branches, format, extras = []) {
  await press(page, "Xuất");
  if (branches.length) {
    await page.getByRole("radio", { name: "Chọn nhánh" }).check();
    for (const chip of await page.getByRole("button", { name: /^Bỏ nhánh/ }).all()) await chip.click();
    const field = page.getByRole("combobox", { name: "Người đứng đầu nhánh" });
    for (const name of branches) {
      await field.fill(name);
      await page.getByRole("option", { name }).first().click();
    }
    await field.press("Escape");
  } else await page.getByRole("radio", { name: "Toàn bộ cây, 232 người" }).check();
  await page.getByRole("radio", { name: format }).check();
  for (const extra of extras) await page.getByLabel(extra).check();
  if (branches.length) await shot(page, `export-${page.viewportSize().width}`);
  const [file] = await Promise.all([page.waitForEvent("download"), button(page, "Tải xuống").click()]);
  await toast(page, "Đã tạo tệp.");
  if (shots) await file.saveAs(`${shots}/${page.viewportSize().width}-${file.suggestedFilename()}`);
  return { name: file.suggestedFilename(), data: readFileSync(await file.path()) };
}
const isInView = tile => tile.evaluate(element => {
  const { left, right, top, bottom } = element.getBoundingClientRect();
  const box = element.closest(".tree").getBoundingClientRect();
  return left >= box.left && right <= box.right && top >= box.top && bottom <= box.bottom;
});
async function find(page, query, name) {
  await page.getByRole("searchbox", { name: "Tìm người trong gia phả" }).fill(query);
  await page.locator(".search-results button", { hasText: name }).first().click();
}

const step = async (name, work) => {
  await work();
  console.log(`✓ ${name}`);
};

try {
  let page = await open();

  await step("wrong passwords and accounts outside the admin list are refused", async () => {
    await shot(page, "login");
    await button(page, "Đăng nhập").click();
    await page.getByText("Cần nhập tên đăng nhập và mật khẩu.").waitFor();
    await signIn(page, "quantri", "sai");
    await page.getByText("Sai tên đăng nhập hoặc mật khẩu.").waitFor();
    await signIn(page, "khong-co", "sai");
    await page.getByText("Sai tên đăng nhập hoặc mật khẩu.").waitFor();
    await signIn(page, "nguoila", "mat-khau-2");
    await page.getByText("Tài khoản này không có quyền quản trị.").waitFor();
    await shot(page, "login-error");
    await page.reload();
    await page.getByLabel("Tên đăng nhập").waitFor();
    problems.length = 0; // Browsers log the refused requests.
  });

  await step("a guest sees the old tree, read-only, and is remembered", async () => {
    await asGuest(page);
    await page.locator(".tile").first().waitFor();
    await page.reload();
    await page.getByText("Trưởng chi · 232 người qua 5 đời").waitFor();
    assert.equal(await page.getByText("Thêm con").count(), 0);
    assert.equal(await page.locator(".admin-bar").count(), 0);
    await shot(page, "visitor");
  });

  await step("search ranks the given name first and works with the arrow keys", async () => {
    const field = page.getByRole("searchbox");
    await field.fill("tự");
    assert.match(await page.locator(".search-results button").first().textContent(), /^Nguyễn Công Tự/);
    await field.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.locator(".panel h2", { hasText: "Nguyễn Văn Tự" }).waitFor();
    await field.fill("nguyen");
    await page.getByText("người nữa. Gõ thêm để lọc.").waitFor();
    await field.fill("");
  });

  await step("search without accents, by keyboard", async () => {
    await page.getByRole("searchbox").fill("nguyen van trang");
    await shot(page, "search");
    await page.getByRole("searchbox").press("Enter");
    await page.locator(".panel h2", { hasText: "Nguyễn Văn Tráng" }).waitFor();
    assert.equal(await page.locator(".search-results").count(), 0);
    assert.ok(await isInView(page.locator(".tile.selected")));
    await shot(page, "person");
  });

  await step("the tree can start from the selected person, and back", async () => {
    await page.locator(".tile", { hasText: "Nguyễn Văn Cường" }).click();
    await button(page, "Xem cây từ người này").click();
    await page.getByText("Cây đang bắt đầu từ Nguyễn Văn Cường, đời 3.").waitFor();
    assert.equal(await page.locator(".tile").first().locator(".tile-name").textContent(), "Nguyễn Văn Cường");
    assert.match(await page.locator(".tree-heads div").first().textContent(), /^Đời 3/);
    await page.locator(".tile", { hasText: "Nguyễn Văn Tráng" }).click();
    assert.match(await page.locator(".tree-heads div").first().textContent(), /^Đời 3/, "stays while inside");
    await shot(page, "root");
    await button(page, "Xem từ cụ tổ").click();
    await page.locator(".tile.selected", { hasText: "Nguyễn Văn Tráng" }).waitFor();
    assert.match(await page.locator(".tree-heads div").first().textContent(), /^Đời 1/);
    await page.locator(".tile", { hasText: "Nguyễn Văn Cường" }).click();
    await button(page, "Xem cây từ người này").click();
    await find(page, "cai con", "Cai Cỏn");
    assert.equal(await page.getByText("Cây đang bắt đầu từ").count(), 0, "someone outside brings the whole tree back");
    await find(page, "nguyen van trang", "Nguyễn Văn Tráng");
  });

  await step("several branches stay open, and one can be closed", async () => {
    await button(page, "Thu gọn").click();
    const tile = name => page.locator(".tile-main").filter({ has: page.locator(".tile-name", { hasText: new RegExp(`^${name}$`) }) });
    const toggle = (action, name) => page.getByRole("button", { name: `${action} nhánh ${name},` });
    const before = await page.locator(".tile").count();
    await toggle("Mở", "Nguyễn Văn Ngọ").click();
    await toggle("Mở", "Lý Vân").click();
    assert.ok(await page.locator(".tile").count() > before);
    await page.locator(".tile.selected", { hasText: "Nguyễn Văn Tráng" }).waitFor();
    await tile("Nguyễn Văn Hào").click();
    await tile("Tu").waitFor(); // A child of Tráng, still open.
    await shot(page, "several");
    await button(page, "Dọc").click();
    await page.locator(".tree.vertical").waitFor();
    assert.ok(await isInView(page.locator(".tile.selected")));
    await shot(page, "vertical");
    await page.reload();
    await page.locator(".tree.vertical").waitFor(); // The direction is remembered.
    await toggle("Thu gọn", "Nguyễn Văn Lượng").click();
    await page.locator(".tile.selected", { hasText: "Nguyễn Văn Lượng" }).waitFor();
    assert.equal(await tile("Nguyễn Văn Hào").count(), 0);
    await button(page, "Mở tất cả").click();
    assert.equal(await page.locator(".tile").count(), 232);
    assert.ok(await isInView(page.locator(".tile.selected")));
    await shot(page, "vertical-all");
    await button(page, "Ngang").click();
    assert.ok(await isInView(page.locator(".tile.selected")));
    await shot(page, "all-open");
    await button(page, "Thu gọn").click();
    await find(page, "nguyen van trang", "Nguyễn Văn Tráng");
  });

  await step("the panel can be made wider and narrower, and is remembered", async () => {
    const panel = page.locator(".panel");
    const edge = page.getByRole("separator");
    const width = () => panel.evaluate(element => element.offsetWidth);
    const drag = async by => {
      const { x, y } = await edge.boundingBox();
      await page.mouse.move(x + 4, y + 300);
      await page.mouse.down();
      await page.mouse.move(x + 4 + by / 2, y + 300);
      await page.mouse.move(x + 4 + by, y + 300);
      await page.mouse.up();
    };
    assert.equal(await width(), 352);
    await drag(-150);
    assert.equal(await width(), 502);
    await shot(page, "panel-wide");
    await page.reload();
    await panel.waitFor();
    assert.equal(await width(), 502, "remembered");
    await drag(-2000);
    assert.equal(await width(), 1440 - 360, "the tree keeps some room");
    await page.setViewportSize({ width: 1000, height: 900 });
    assert.equal(await width(), 640, "also in a smaller window");
    await page.setViewportSize({ width: 1440, height: 900 });
    await drag(2000);
    assert.equal(await width(), 280);
    await edge.press("ArrowLeft");
    assert.equal(await width(), 304);
    await edge.press("ArrowRight");
    assert.equal(await width(), 280);
    await edge.dblclick();
    assert.equal(await width(), 352, "a double click brings the usual width back");
    assert.ok(await fitsWidth(page));
  });

  await step("the tree zooms by itself, with buttons, the wheel and a pinch", async () => {
    const chosen = page.locator(".tile.selected");
    const header = await page.locator(".header").boundingBox();
    const full = await chosen.boundingBox();
    await button(page, "Phóng to").click();
    await page.getByText("125%", { exact: true }).waitFor();
    const larger = await chosen.boundingBox();
    assert.ok(Math.abs(larger.width / full.width - 1.25) < .01, "tiles grow");
    assert.deepEqual(await page.locator(".header").boundingBox(), header, "the rest of the page keeps its size");
    await page.getByRole("button", { name: /^Cỡ 125%/ }).click();
    await page.getByText("100%", { exact: true }).waitFor();

    await button(page, "Mở tất cả").click();
    const box = await page.locator(".tree").boundingBox();
    const pointer = { x: box.x + box.width * .6, y: box.y + box.height * .6 };
    const under = () => page.evaluate(({ x, y }) => {
      const tree = document.querySelector(".tree-scale");
      const area = tree.getBoundingClientRect();
      const size = area.width / tree.offsetWidth;
      return { x: (x - area.left) / size, y: (y - area.top) / size };
    }, pointer);
    // In the middle of the tree, away from its edges.
    await page.locator(".tree").evaluate(tree => tree.scrollTo(tree.scrollWidth / 2, tree.scrollHeight / 2));
    const from = await under();
    await page.mouse.move(pointer.x, pointer.y);
    await page.keyboard.down("Control");
    for (let turn = 0; turn < 3; turn++) await page.mouse.wheel(0, 10);
    await page.keyboard.up("Control");
    await page.getByText("74%", { exact: true }).waitFor();
    // Sideways the smaller tree nearly fits, so there its edge decides.
    assert.ok(Math.abs((await under()).y - from.y) < 3, "the point under the pointer stays");
    await shot(page, "zoom-out");

    await page.locator(".tree").evaluate((tree, { x, y }) => {
      const send = (type, apart) => tree.dispatchEvent(new TouchEvent(type, {
        cancelable: true,
        touches: [-apart, apart].map((side, identifier) => new Touch({ identifier, target: tree, clientX: x + side, clientY: y }))
      }));
      send("touchstart", 50);
      send("touchmove", 75);
      send("touchmove", 100);
    }, pointer);
    await page.getByText("148%", { exact: true }).waitFor();
    assert.ok(Math.abs((await under()).y - from.y) < 5, "the point between the fingers stays");
    for (let press = 0; press < 2; press++) await button(page, "Phóng to").click();
    assert.ok(await button(page, "Phóng to").isDisabled(), "200% is the largest");
    await page.getByRole("button", { name: /^Cỡ 200%/ }).click();
    await button(page, "Thu gọn").click();
  });

  await step("export the whole tree and one branch, as PDF and PNG", async () => {
    const whole = await exportFile(page, [], "PDF, để in");
    assert.equal(whole.name, "gia-pha-toan-bo.pdf");
    assert.equal(whole.data.subarray(0, 5).toString(), "%PDF-");
    const branch = await exportFile(page, ["Nguyễn Văn Tráng"], "PNG, ảnh để gửi");
    const detailed = await exportFile(page, ["Nguyễn Văn Tráng"], "PNG, ảnh để gửi", ["Tên tự, hiệu"]);
    assert.ok(detailed.data.readUInt32BE(20) > branch.data.readUInt32BE(20), "extra lines make the picture taller");
    assert.equal(await page.locator(".tile", { hasText: "Hiệu Phúc Ngôn" }).count(), 0, "the screen keeps its own settings");
    assert.equal(branch.name, "gia-pha-nguyen-van-trang.png");
    assert.equal(branch.data.subarray(1, 4).toString(), "PNG");
    assert.ok(branch.data.readUInt32BE(16) > 1000, "wide enough to read");
    if (shots) {
      await exportFile(page, [], "PNG, ảnh để gửi", ["Tên tự, hiệu"]);
      await exportFile(page, ["Nguyễn Văn Tráng"], "PDF, để in");
    }
  });

  await step("export several branches at once, without repeating anyone", async () => {
    await button(page, "Xuất").click();
    await page.getByRole("radio", { name: "Chọn nhánh" }).check();
    await button(page, "Bỏ nhánh Nguyễn Văn Tráng").click(); // The selected person was ticked.
    await page.getByText("Chưa chọn nhánh nào.").waitFor();
    await button(page, "Tải xuống").click();
    await page.getByRole("alert").getByText("Hãy đánh dấu ít nhất một nhánh.").waitFor();
    const field = page.getByRole("combobox", { name: "Người đứng đầu nhánh" });
    const option = name => page.getByRole("option", { name });
    const list = page.getByRole("listbox");
    assert.equal(await list.count(), 0, "closed at first");
    await field.click();
    const heads = await page.getByRole("option").allTextContents();
    assert.ok(heads.length > 20 && heads.length < 100, String(heads.length));
    assert.ok(heads.every(text => !text.endsWith("· 1 người")), "only people with children");
    await field.fill("khong co ai");
    await list.getByText("Không có người đứng đầu nhánh nào có tên này.").waitFor();
    await field.press("Enter"); // Does not start the export.
    await field.press("Escape"); // Closes the list and keeps the window open.
    assert.equal(await list.count(), 0);
    assert.equal(await field.inputValue(), "");
    await field.fill("nguyen thi don");
    await option("Nguyễn Văn Tráng").getByText("vợ Nguyễn Thị Dọn").waitFor(); // Found by his wife.
    await option("Nguyễn Văn Tráng").click();
    await page.keyboard.type("cai con"); // Replaces the search before.
    await field.press("Enter");
    await page.getByText("Đã chọn 2 nhánh, 34 người.").waitFor();
    await field.press("Escape");
    await field.press("ArrowDown");
    await shot(page, "export-branches");
    await field.press("ArrowDown");
    assert.equal(await page.locator(".option.active").getAttribute("id"), await field.getAttribute("aria-activedescendant"));
    await field.fill("nguyen van cuong");
    await option("Nguyễn Văn Cường").filter({ hasText: "Đời 3" }).click();
    await field.fill("nguyen van trang");
    await list.getByText("Đã có trong nhánh Nguyễn Văn Cường").waitFor(); // His father brings him along.
    await option("Nguyễn Văn Tráng").click({ force: true }); // Changes nothing.
    await page.getByText("Đã chọn 2 nhánh").waitFor();
    await page.getByRole("heading", { name: "Xuất cây gia phả" }).click();
    assert.equal(await list.count(), 0, "closes after a click elsewhere");
    await button(page, "Hủy").click();

    const both = ["Nguyễn Văn Tráng", "Cai Cỏn"];
    const pdf = await exportFile(page, both, "PDF, để in");
    assert.equal(pdf.name, "gia-pha-2-nhanh.pdf");
    assert.ok(pdf.data.includes("/Count 2"), "a page for each branch");
    const picture = await exportFile(page, both, "PNG, ảnh để gửi");
    assert.equal(picture.name, "gia-pha-2-nhanh.png");
    const table = await exportFile(page, both, "CSV, bảng để mở bằng Excel");
    const ids = table.data.toString().trim().split("\r\n").slice(1).map(row => row.split(",")[0]);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.length >= 34);
  });

  await step("export a table and a GEDCOM file", async () => {
    const table = await exportFile(page, [], "CSV, bảng để mở bằng Excel");
    assert.equal(table.name, "gia-pha-toan-bo.csv");
    assert.equal(table.data.toString().trim().split("\r\n").length, 281);
    const branch = await exportFile(page, ["Nguyễn Văn Tráng"], "GEDCOM, cho phần mềm gia phả khác");
    assert.equal(branch.name, "gia-pha-nguyen-van-trang.ged");
    assert.equal(branch.data.toString().match(/ INDI/g).length, 17);
    if (shots) await exportFile(page, [], "GEDCOM, cho phần mềm gia phả khác");
  });

  await step("parents and siblings lead on, and the address follows with back and forward", async () => {
    await page.locator(".panel .chips button", { hasText: "Nguyễn Văn Sự" }).click();
    await page.locator(".panel h2", { hasText: "Nguyễn Văn Sự" }).waitFor();
    await page.goBack();
    await page.locator(".panel h2", { hasText: "Nguyễn Văn Tráng" }).waitFor();
    const address = page.url();
    await page.locator(".tile").first().click();
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(address);
    await page.reload();
    await page.locator(".panel h2", { hasText: "Nguyễn Văn Tráng" }).waitFor();
    await button(page, "Chia sẻ").click();
    await toast(page, "Đã chép liên kết.");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), address.replace("?emulator", ""));
  });

  await step("the calendar of anniversaries filters, downloads and opens a person", async () => {
    await button(page, "Lịch giỗ").click();
    assert.equal(await page.locator(".anniversaries li").count(), 62);
    await shot(page, "days");
    const [file] = await Promise.all([page.waitForEvent("download"), button(page, "Tải vào lịch điện thoại").click()]);
    assert.equal(file.suggestedFilename(), "lich-gio.ics");
    if (shots) await file.saveAs(`${shots}/lich-gio.ics`);
    await page.locator(".filters button", { hasText: "Nguyễn Văn Ngọ" }).click();
    assert.ok(await page.locator(".anniversaries li").count() < 62);
    await button(page, "Lịch giỗ").click();
    await page.locator(".filters button").first().click();
    await page.locator(".anniversaries li button", { hasText: "Phùng Thị Đặc" }).click();
    await page.locator(".panel h2", { hasText: "Nguyễn Văn Tráng" }).waitFor();
    // Back returns to the list at the same place, with the same filter.
    await page.goBack();
    await page.locator(".filters button", { hasText: "Nguyễn Văn Ngọ" }).click();
    await page.locator(".overview").evaluate(list => { list.scrollTop = 120; });
    await page.locator(".anniversaries li button").nth(4).click();
    await page.goBack();
    await page.locator(".filters button[aria-pressed=true]", { hasText: "Nguyễn Văn Ngọ" }).waitFor();
    assert.equal(await page.locator(".overview").evaluate(list => list.scrollTop), 120);
    await page.reload();
    await page.locator(".anniversaries li").first().waitFor();
    await find(page, "nguyen van trang", "Nguyễn Văn Tráng");
  });

  await step("compare two people", async () => {
    await button(page, "So vai vế với người khác").click();
    await page.getByRole("searchbox", { name: "Tìm người để so" }).fill("nguyen van ho");
    await page.locator(".panel .search-results button").first().click();
    await page.locator(".relation-term", { hasText: "chú họ" }).waitFor();
    await page.getByText("Nguyễn Văn Hỗ là cháu họ của Nguyễn Văn Tráng").waitFor();
    await page.locator(".shared-name", { hasText: "Nguyễn Văn Lượng" }).waitFor();
    await shot(page, "compare");
  });

  await step("overview lists everyone once and opens a person", async () => {
    await button(page, "Toàn bộ").click();
    assert.equal(await page.locator(".overview :is(h2, h3, h4, .overview-names) button").count(), 231);
    // Every block starts below the one before, in one column.
    for (const block of [".overview-branch", ".overview-family"]) {
      const boxes = await page.locator(block).evaluateAll(all => all.map(each => each.getBoundingClientRect().toJSON()));
      assert.ok(boxes.every((box, index) => !index || (box.left === boxes[0].left && box.top >= boxes[index - 1].bottom)), block);
    }
    await shot(page, "overview");
    await page.locator(".overview").evaluate(list => { list.scrollTop = 900; });
    assert.ok(await page.locator(".overview-branch h2").first().evaluate(heading =>
      heading.getBoundingClientRect().top >= heading.closest(".overview").getBoundingClientRect().top), "the branch stays in view");
    await page.locator(".overview").evaluate(list => { list.scrollTop = 0; });
    await page.getByText("Thống kê").click();
    await page.getByText("Đã có ngày giỗ").waitFor();
    await shot(page, "statistics");
    await page.locator(".filters button").nth(2).click();
    assert.equal(await page.locator(".overview h2").count(), 1);
    await page.locator(".overview h3 button").first().click();
    await page.locator(".tile.selected").waitFor();
  });

  await step("settings show the other name on the tiles and are remembered", async () => {
    await find(page, "nguyen van cuong", "Nguyễn Văn Cường");
    const tile = page.locator(".tile.selected");
    assert.equal(await tile.getByText("Hiệu Phúc Khang").count(), 0);
    await button(page, "Cài đặt").click();
    await page.getByText("Chưa có ai được ghi năm sinh hoặc năm mất.").waitFor();
    await page.getByLabel("Tên tự, hiệu").check();
    await page.getByLabel("Năm sinh, năm mất").check();
    await shot(page, "settings");
    await button(page, "Đóng").click();
    await tile.getByText("Hiệu Phúc Khang").waitFor();
    await shot(page, "tiles");
    await page.reload();
    await page.locator(".tile", { hasText: "Hiệu Phúc Ngôn" }).first().waitFor();
  });

  await step("dark theme is remembered", async () => {
    await button(page, "Cài đặt").click();
    await page.getByLabel("Nền tối").check();
    await button(page, "Đóng").click();
    await page.reload();
    await page.locator(".tile").first().waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
    await shot(page, "dark");
  });
  await page.context().close();

  page = await open();
  await step("an admin copies the old tree into the new database after confirming", async () => {
    await signIn(page, "QuanTri", "mat-khau-1");
    await page.getByText("Hãy chuyển sang cơ sở dữ liệu mới trước.").waitFor();
    assert.equal(await page.getByText("Thêm con").count(), 0, "the old tree stays read-only");
    await button(page, "Chuyển dữ liệu").click();
    await shot(page, "import");
    await button(page, "Xác nhận chuyển").click();
    await page.locator(".toast", { hasText: "Đã chuyển 280 người." }).waitFor({ timeout: 60000 });
    await button(page, "Thêm con").waitFor();
    await direct(async db => {
      assert.equal((await getDocs(collection(db, "members"))).size, 280);
      assert.ok((await getDoc(doc(db, "meta/members"))).exists());
      assert.equal((await getDoc(doc(db, "family/tree"))).data().version, 1);
    });
    await shot(page, "admin");
  });

  let newId;
  await step("add a child: checked, reviewed, then saved", async () => {
    await find(page, "nguyen van trang", "Nguyễn Văn Tráng");
    await button(page, "Thêm con").click();
    await button(page, "Xem lại").click();
    await page.getByText("Cần nhập họ tên.").waitFor();
    await page.getByLabel("Họ tên").fill("Nguyễn Văn Thử");
    await page.getByLabel("Giỗ, ngày âm").selectOption("14");
    await button(page, "Xem lại").click();
    await page.getByText("Ngày giỗ cần cả ngày và tháng.").waitFor();
    await page.getByLabel("Giỗ, tháng âm").selectOption("5");
    await shot(page, "form");
    await button(page, "Xem lại").click();
    await dialog(page).getByText("14 tháng 5 âm lịch").waitFor();
    await direct(async db => assert.equal((await getDocs(collection(db, "members"))).size, 280, "nothing is saved yet"));
    await shot(page, "review");
    await button(page, "Xác nhận lưu").click();
    await toast(page, "Đã lưu Nguyễn Văn Thử.");
    await page.locator(".panel h2", { hasText: "Nguyễn Văn Tráng" }).waitFor(); // Ready for the next child.
    await page.locator(".tile", { hasText: "Nguyễn Văn Thử" }).click();
    assert.ok(await isInView(page.locator(".tile.selected")) && await isInView(page.locator(".add-tile")));
    await direct(async db => {
      const added = (await getDocs(collection(db, "members"))).docs.find(entry => entry.data().name === "Nguyễn Văn Thử");
      newId = added.id;
      assert.equal(added.data().deathMonth, 5);
    });
  });

  await step("add children one after another, then change their order", async () => {
    await page.locator(".tile.on-path").last().click();
    const names = () => page.locator(".tile.gen-5 .tile-name").allTextContents();
    await button(page, "Thêm con").click();
    await page.getByLabel("Mẹ").selectOption({ label: "Phùng Thị Đặc" });
    await page.getByLabel("Họ tên").fill("Con Một");
    await page.keyboard.press("Escape");
    await page.getByText("Có thay đổi chưa lưu.").waitFor();
    await button(page, "Xem lại").click();
    await button(page, "Lưu và thêm con nữa").click();
    await toast(page, "Đã lưu Con Một.");
    assert.equal(await page.getByLabel("Họ tên").inputValue(), "");
    assert.equal(await page.getByLabel("Mẹ").evaluate(field => field.selectedOptions[0].text), "Phùng Thị Đặc", "keeps the mother");
    await page.getByLabel("Họ tên").fill("Con Hai");
    await page.getByLabel("Con thứ").selectOption("1");
    await shot(page, "form-order");
    await button(page, "Xem lại").click();
    await button(page, "Xác nhận lưu").click();
    await toast(page, "Đã lưu Con Hai.");
    assert.equal((await names()).at(-1), "Con Một");
    await page.locator(".tile", { hasText: "Con Hai" }).click();
    await page.locator(".tile-tools").getByText("Sửa").click();
    await page.getByLabel("Con thứ").selectOption("17");
    await button(page, "Xem lại").click();
    await dialog(page).getByText("thứ 17").waitFor();
    await button(page, "Xác nhận lưu").click();
    await page.getByText("con thứ 17 của").waitFor();
    assert.deepEqual((await names()).slice(-2), ["Con Một", "Con Hai"]);
    for (const name of ["Con Hai", "Con Một"]) {
      await page.locator(".tile", { hasText: name }).click();
      await page.locator(".tile-tools").getByText("Xóa").click();
      await button(page, "Xác nhận xóa").click();
      await toast(page, `Đã xóa ${name}.`);
    }
    await page.locator(".tile", { hasText: "Nguyễn Văn Thử" }).click();
  });

  await step("add a wife, then edit the person", async () => {
    await button(page, "Thêm vợ").click();
    await page.getByLabel("Họ tên").fill("Trần Thị Thử");
    await button(page, "Xem lại").click();
    await button(page, "Xác nhận lưu").click();
    await page.locator(".spouse", { hasText: "Trần Thị Thử" }).waitFor();
    await page.locator(".tile-tools").getByText("Sửa").click();
    await button(page, "Xem lại").click();
    await page.getByText("Chưa có thay đổi nào.").waitFor();
    await page.getByLabel("Tên tự, hiệu").fill("Hiệu Thử");
    await page.getByLabel("Năm sinh").fill("1890");
    await page.getByLabel("Năm mất").fill("1880");
    await button(page, "Xem lại").click();
    await page.getByText("Năm mất phải sau năm sinh.").waitFor();
    await page.getByLabel("Năm mất").fill("1960");
    await page.getByLabel("Nơi an táng").fill("Nghĩa trang Thử");
    await button(page, "Xem lại").click();
    await button(page, "Xác nhận lưu").click();
    await page.locator(".panel").getByText("Hiệu Thử").waitFor();
    assert.equal((await readMember(newId)).alias, "Hiệu Thử");
    assert.equal((await readMember(newId)).birthYear, 1890);
    await page.locator(".panel").getByText("An táng tại Nghĩa trang Thử.").waitFor();
    await button(page, "Cài đặt").click();
    await page.getByLabel("Năm sinh, năm mất").check();
    await page.getByLabel("Tên tự, hiệu").check();
    await button(page, "Đóng").click();
    await page.locator(".tile.selected").getByText("1890 – 1960").waitFor();
    assert.ok(await isInView(page.locator(".tile.selected")));
    await shot(page, "tile-years");
  });

  await step("an edit made elsewhere meanwhile is shown before anything is overwritten", async () => {
    await page.locator(".tile-tools").getByText("Sửa").click();
    await page.getByLabel("Ghi chú").fill("Ghi chú của tôi");
    await direct(db => updateDoc(doc(db, "members", newId), { notes: "Của người khác", updatedAt: serverTimestamp() }));
    await button(page, "Xem lại").click();
    await button(page, "Xác nhận lưu").click();
    await page.getByText("Người khác vừa sửa người này.").waitFor();
    assert.equal((await readMember(newId)).notes, "Của người khác", "not overwritten");
    await dialog(page).locator("del", { hasText: "Của người khác" }).waitFor();
    await dialog(page).locator("ins", { hasText: "Ghi chú của tôi" }).waitFor();
    await button(page, "Xác nhận lưu").click();
    await page.locator(".panel").getByText("Ghi chú của tôi").waitFor();
  });

  await step("deleting is blocked by relatives, then works after confirming", async () => {
    await page.locator(".tile-tools").getByText("Xóa").click();
    await dialog(page).getByText("Người này còn 1 vợ trong gia phả.").waitFor();
    await shot(page, "blocked");
    await button(page, "Đã hiểu").click();
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Xóa", "focus returns");
    assert.ok(await isInView(page.locator(".tile.selected")));
    await button(page, "Xóa Trần Thị Thử").click();
    await button(page, "Xác nhận xóa").click();
    await toast(page, "Đã xóa Trần Thị Thử.");
    await page.locator(".tile-tools").getByText("Xóa").click();
    await button(page, "Hủy").click();
    assert.ok(await readMember(newId));
    await page.locator(".tile-tools").getByText("Xóa").click();
    await shot(page, "delete");
    await button(page, "Xác nhận xóa").click();
    await page.locator(".tile.selected", { hasText: "Nguyễn Văn Tráng" }).waitFor();
    assert.equal(await readMember(newId), undefined);
  });

  await step("the ancestor cannot be deleted, and the backup downloads", async () => {
    await page.locator(".tile").first().click();
    await page.locator(".tile-tools").getByText("Xóa").click();
    await page.getByText("Không thể xóa cụ tổ.").waitFor();
    await button(page, "Đã hiểu").click();
    const [download] = await Promise.all([page.waitForEvent("download"), button(page, "Tải bản sao JSON").click()]);
    assert.equal(JSON.parse(readFileSync(await download.path(), "utf8")).length, 280);
  });
  await step("a later visit shows the saved copy when the database cannot be reached", async () => {
    await page.route(/:8080\//, route => route.abort());
    await page.reload();
    await page.locator(".tile").first().waitFor({ timeout: 3000 });
    assert.equal(await page.getByText("Không đọc được cơ sở dữ liệu").count(), 0);
    await page.unroute(/:8080\//);
  });

  await step("a signed-in admin stays signed in, and signing out returns to the login page", async () => {
    await page.reload();
    await page.getByText("Đang quản trị: quantri").waitFor();
    await button(page, "Đăng xuất").click();
    await page.getByLabel("Tên đăng nhập").waitFor();
    await asGuest(page);
    await page.locator(".tile").first().waitFor();
    assert.equal(await page.getByText("Thêm con").count(), 0);
  });
  await page.context().close();

  page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await step("phone: walk down the tree, open details, edit, compare", async () => {
    assert.ok(await fitsWidth(page));
    await shot(page, "phone-login");
    await asGuest(page);
    await page.locator(".current").waitFor();
    assert.ok(await fitsWidth(page));
    await shot(page, "phone");
    await page.getByRole("button", { name: "Mở nhánh Nguyễn Văn Lượng," }).click();
    await page.getByRole("button", { name: "Mở nhánh Nguyễn Văn Cường," }).click();
    await page.getByRole("button", { name: "Mở nhánh Nguyễn Văn Tráng," }).click();
    await page.getByRole("button", { name: "Mở nhánh Nguyễn Văn Ngọ," }).click();
    assert.equal(await page.locator(".current h2").textContent(), "Nguyễn Công Tự", "opening does not select");
    assert.ok(await fitsWidth(page));
    await shot(page, "phone-open");
    await page.locator(".child-main").first().click();
    await page.locator(".current h2", { hasText: "Nguyễn Văn Lượng" }).waitFor();
    await page.locator(".child-main").first().click();
    assert.equal(await page.locator(".ancestor").count(), 2);
    assert.equal(await page.getByText("Thêm con").count(), 0);
    await press(page, "Đăng nhập");
    await signIn(page, "quantri", "mat-khau-1");
    await button(page, "Thêm con").waitFor();
    await press(page, "Cài đặt");
    await page.getByLabel("Tên tự, hiệu").check();
    await button(page, "Đóng").click();
    await page.locator(".child", { hasText: "Trùm Cách" }).waitFor();
    assert.ok(await fitsWidth(page));
    await shot(page, "phone-admin");
    await button(page, "Sửa").click();
    assert.ok(await fitsWidth(page));
    await shot(page, "phone-form");
    await button(page, "Hủy").click();
    await button(page, "Xem chi tiết").click();
    await page.goBack();
    await page.locator(".current").waitFor(); // Back closes the details first.
    await button(page, "Xem chi tiết").click();
    await shot(page, "phone-details");
    await button(page, "Xem cây từ người này").click();
    await page.getByText("Cây đang bắt đầu từ Nguyễn Thị Lượng, đời 3.").waitFor();
    assert.equal(await page.locator(".ancestor").count(), 0);
    assert.ok(await fitsWidth(page));
    await shot(page, "phone-root");
    await button(page, "Xem từ cụ tổ").click();
    assert.equal(await page.locator(".ancestor").count(), 2);
    await button(page, "Xem chi tiết").click();
    await button(page, "So vai vế với người khác").click();
    await page.getByRole("searchbox", { name: "Tìm người để so" }).fill("nguyen van ho");
    await page.locator(".panel .search-results button").first().click();
    await page.locator(".relation-term").waitFor();
    await shot(page, "phone-compare");
    await exportFile(page, ["Nguyễn Thị Lượng"], "PDF, để in");
    await button(page, "Về cây").click();
    await page.locator(".current").waitFor();
    await button(page, "Lịch giỗ").click();
    assert.ok(await fitsWidth(page));
    await shot(page, "phone-days");
    await button(page, "Menu").click();
    await shot(page, "phone-menu");
    await button(page, "Menu").click();
    await button(page, "Toàn bộ").click();
    assert.ok(await fitsWidth(page));
    await shot(page, "phone-overview");
    await page.evaluate(() => window.scrollTo(0, 2500));
    await page.locator(".overview-names button").nth(60).evaluate(name => name.click());
    await page.locator(".current").waitFor();
    assert.equal(await page.evaluate(() => scrollY), 0, "a new screen starts at the top");
    await page.goBack();
    await page.locator(".overview").waitFor();
    await page.waitForFunction(() => scrollY === 2500);
  });

  // The database is cut off on purpose above, which can be logged a moment after that step.
  const cutOff = /ERR_FAILED http:\/\/127\.0\.0\.1:8080\/|Could not reach Cloud Firestore backend/;
  assert.deepEqual(problems.filter(problem => !cutOff.test(problem)), []);
  console.log("Everything passed.");
} catch (error) {
  console.error(error, problems);
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
  await env.cleanup();
}
