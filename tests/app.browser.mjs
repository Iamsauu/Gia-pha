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
await direct(async db => {
  await setDoc(doc(db, "admins/admin@example.com"), { name: "Admin" });
  await setDoc(doc(db, "family/tree"), {
    data: JSON.stringify(JSON.parse(read("../family_tree.json"))), version: 1,
    updatedAt: serverTimestamp(), updatedBy: "admin@example.com"
  });
});

const server = await createServer({ root: new URL("..", import.meta.url).pathname, logLevel: "error" });
await server.listen();
const browser = await chromium.launch();
const problems = [];

async function open(user, options) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => problems.push(String(error)));
  page.on("console", message => { if (message.type() === "error") problems.push(message.text()); });
  await page.goto(`http://127.0.0.1:8000/?emulator=${user}`);
  await page.getByRole("heading", { level: 2 }).first().waitFor();
  return page;
}
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
const button = (page, name, exact = true) => page.getByRole("button", { name, exact });
const dialog = page => page.getByRole("dialog");
const toast = (page, text) => page.locator(".toast", { hasText: text }).waitFor();
const fitsWidth = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const isInView = tile => tile.evaluate(element => {
  const { left, right, top, bottom } = element.getBoundingClientRect();
  const box = element.closest(".tree").getBoundingClientRect();
  return left >= box.left && right <= box.right && top >= box.top && bottom <= box.bottom;
});
async function find(page, query, name) {
  await page.getByRole("searchbox").fill(query);
  await page.locator(".search-results button", { hasText: name }).first().click();
}

const step = async (name, work) => {
  await work();
  console.log(`✓ ${name}`);
};

try {
  let page = await open("stranger@example.com");

  await step("a visitor sees the old tree, read-only", async () => {
    await page.getByText("Trưởng chi · 232 người qua 5 đời").waitFor();
    assert.equal(await page.getByText("Thêm con").count(), 0);
    assert.equal(await page.locator(".admin-bar").count(), 0);
    await shot(page, "visitor");
  });

  await step("a signed-in account outside the admin list cannot edit", async () => {
    await button(page, "Quản trị").click();
    await dialog(page).getByText("chưa có trong danh sách quản trị").waitFor();
    await button(page, "Đã hiểu").click();
    await button(page, "Đăng xuất").click();
    await button(page, "Quản trị").waitFor();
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

  await step("compare two people", async () => {
    await button(page, "So vai vế với người khác").click();
    await page.getByRole("combobox").selectOption("gen5_nguyen_van_ho");
    await page.getByText("chú họ").waitFor();
    await page.locator(".shared-name", { hasText: "Nguyễn Văn Lượng" }).waitFor();
    await shot(page, "compare");
  });

  await step("overview lists everyone once and opens a person", async () => {
    await button(page, "Toàn bộ").click();
    assert.equal(await page.locator(".overview :is(h2, h3, h4, .overview-names) button").count(), 231);
    await shot(page, "overview");
    await page.locator(".filters button").nth(2).click();
    assert.equal(await page.locator(".overview h2").count(), 1);
    await page.locator(".overview h3 button").first().click();
    await page.locator(".tile.selected").waitFor();
  });

  await step("dark theme is remembered", async () => {
    await button(page, "Tối").click();
    await page.reload();
    await button(page, "Sáng").waitFor();
    await page.locator(".tile").first().waitFor();
    await shot(page, "dark");
  });
  await page.context().close();

  page = await open("admin@example.com");
  await step("an admin copies the old tree into the new database after confirming", async () => {
    await button(page, "Quản trị").click();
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
    await page.locator(".tile.selected", { hasText: "Nguyễn Văn Thử" }).waitFor();
    assert.ok(await isInView(page.locator(".tile.selected")) && await isInView(page.locator(".add-tile")));
    await direct(async db => {
      const added = (await getDocs(collection(db, "members"))).docs.find(entry => entry.data().name === "Nguyễn Văn Thử");
      newId = added.id;
      assert.equal(added.data().deathMonth, 5);
    });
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
    await page.getByLabel("Hiệu").fill("Hiệu Thử");
    await button(page, "Xem lại").click();
    await button(page, "Xác nhận lưu").click();
    await page.locator(".panel").getByText("Hiệu Thử").waitFor();
    assert.equal((await readMember(newId)).alias, "Hiệu Thử");
  });

  await step("an edit made elsewhere meanwhile is not overwritten", async () => {
    await page.locator(".tile-tools").getByText("Sửa").click();
    await page.getByLabel("Ghi chú").fill("Ghi chú của tôi");
    await direct(db => updateDoc(doc(db, "members", newId), { notes: "Của người khác", updatedAt: serverTimestamp() }));
    await button(page, "Xem lại").click();
    await button(page, "Xác nhận lưu").click();
    await page.getByText("Người khác vừa sửa hoặc xóa người này.").waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".panel").getByText("Của người khác").waitFor();
    assert.equal((await readMember(newId)).notes, "Của người khác");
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
  await page.context().close();

  page = await open("admin@example.com", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await step("phone: walk down the tree, open details, edit, compare", async () => {
    assert.ok(await fitsWidth(page));
    await shot(page, "phone");
    await page.locator(".child").first().click();
    await page.locator(".current h2", { hasText: "Nguyễn Văn Lượng" }).waitFor();
    await page.locator(".child").first().click();
    assert.equal(await page.locator(".ancestor").count(), 2);
    await button(page, "Quản trị").click();
    await button(page, "Thêm con").waitFor();
    await shot(page, "phone-admin");
    await button(page, "Sửa").click();
    assert.ok(await fitsWidth(page));
    await shot(page, "phone-form");
    await button(page, "Hủy").click();
    await button(page, "Xem chi tiết").click();
    await shot(page, "phone-details");
    await button(page, "So vai vế với người khác").click();
    await page.getByRole("combobox").selectOption("gen5_nguyen_van_ho");
    await page.locator(".relation-term").waitFor();
    await shot(page, "phone-compare");
    await button(page, "Về cây").click();
    await page.locator(".current").waitFor();
    await button(page, "Toàn bộ").click();
    assert.ok(await fitsWidth(page));
    await shot(page, "phone-overview");
  });

  assert.deepEqual(problems, []);
  console.log("Everything passed.");
} catch (error) {
  console.error(error, problems);
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
  await env.cleanup();
}
