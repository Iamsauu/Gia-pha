// Checks firestore.rules on the local emulator: npm run test:rules
import { readFileSync } from "node:fs";
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from "firebase/firestore";
import { convertTree } from "../src/lib/convertTree.js";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
let env, admin, visitor, stranger, unverified;

const person = (values = {}) => ({
  name: "Nguyễn Văn Thử", gender: "male", parentId: "root_ancestor", otherParentId: null,
  spouseOf: null, order: 1, adopted: false, updatedAt: serverTimestamp(), ...values
});
const ancestor = () => person({ parentId: null });
const spouse = memberId => person({ gender: "female", parentId: null, spouseOf: memberId });
const save = (db, id, value) => setDoc(doc(db, "members", id), value);
const remove = (db, id) => deleteDoc(doc(db, "members", id));

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-giapha",
    firestore: { rules: read("../firestore.rules"), host: "127.0.0.1", port: 8080 }
  });
  const login = (email, verified = true) =>
    env.authenticatedContext(email, { email, email_verified: verified }).firestore();
  admin = login("Admin@example.com");
  stranger = login("other@example.com");
  unverified = login("admin@example.com", false);
  visitor = env.unauthenticatedContext().firestore();
});
after(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "admins/admin@example.com"), { name: "Admin" });
    await save(db, "root_ancestor", ancestor());
    await save(db, "wife", spouse("root_ancestor"));
    await save(db, "child", person());
  });
});

test("everyone can read, only admins can write", async () => {
  await assertSucceeds(getDocs(collection(visitor, "members")));
  for (const db of [visitor, stranger, unverified]) {
    await assertFails(save(db, "new", person()));
    await assertFails(save(db, "child", person({ name: "Khác" })));
    await assertFails(remove(db, "child"));
  }
});

test("an admin can create, update and delete", async () => {
  await assertSucceeds(save(admin, "new", person({ otherParentId: "wife", alias: "Hiệu A", deathDay: 30, deathMonth: 12, notes: "x", source: "1:2.02" })));
  await assertSucceeds(save(admin, "new_wife", spouse("new")));
  await assertSucceeds(save(admin, "new", person({ name: "Tên mới" })));
  await assertSucceeds(remove(admin, "new_wife"));
  await assertSucceeds(remove(admin, "new"));
});

test("invalid values are refused", async () => {
  const bad = [
    { name: "  " }, { name: 5 }, { gender: "other" }, { order: 0 }, { order: 1.5 }, { adopted: "no" },
    { alias: "" }, { notes: 3 }, { deathDay: 3 }, { deathMonth: 3 }, { deathDay: 31, deathMonth: 1 },
    { deathDay: 1, deathMonth: 13 }, { extra: true }, { updatedAt: new Date(0) }
  ];
  for (const values of bad) await assertFails(save(admin, "new", person(values)));
  const { gender, ...incomplete } = person();
  await assertFails(save(admin, "new", incomplete));
});

test("a member needs a valid place in the tree", async () => {
  await assertFails(save(admin, "second_root", ancestor()));
  await assertFails(save(admin, "new", person({ parentId: "missing" })));
  await assertFails(save(admin, "new", person({ parentId: "new" })));
  await assertFails(save(admin, "new", person({ spouseOf: "child" })));
  await assertFails(save(admin, "new", person({ otherParentId: "child" })));
  await assertFails(save(admin, "new", person({ otherParentId: "missing" })));
  await assertFails(save(admin, "new", spouse("missing")));
});

test("links are fixed after creation and the ancestor cannot be deleted", async () => {
  await assertFails(save(admin, "child", person({ parentId: "wife" })));
  await assertFails(save(admin, "child", spouse("root_ancestor")));
  await assertFails(remove(admin, "root_ancestor"));
});

test("the loaded mark is written once, by an admin, with the server time", async () => {
  const mark = db => doc(db, "meta", "members");
  await assertSucceeds(getDoc(mark(visitor)));
  await assertFails(setDoc(mark(stranger), { loadedAt: serverTimestamp() }));
  await assertFails(setDoc(mark(admin), { loadedAt: new Date(0) }));
  await assertFails(setDoc(mark(admin), { loadedAt: serverTimestamp(), extra: 1 }));
  await assertSucceeds(setDoc(mark(admin), { loadedAt: serverTimestamp() }));
  await assertFails(setDoc(mark(admin), { loadedAt: serverTimestamp() }));
  await assertFails(deleteDoc(mark(admin)));
});

test("admins cannot be listed or added from the site", async () => {
  await assertFails(getDocs(collection(admin, "admins")));
  await assertFails(setDoc(doc(admin, "admins/other@example.com"), { name: "x" }));
});

test("the current site's storage still works", async () => {
  const tree = version => ({ data: "{}", version, updatedAt: serverTimestamp(), updatedBy: "Admin@example.com" });
  await assertSucceeds(setDoc(doc(admin, "family/tree"), tree(1)));
  await assertSucceeds(setDoc(doc(admin, "family/tree"), tree(2)));
  await assertFails(setDoc(doc(admin, "family/tree"), tree(4)));
  await assertSucceeds(getDoc(doc(visitor, "family/tree")));
});

test("the whole converted tree loads under these rules and reads back unchanged", async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(context =>
    setDoc(doc(context.firestore(), "admins/admin@example.com"), { name: "Admin" }));
  const members = convertTree(JSON.parse(read("../family_tree.json")));
  for (const { id, ...member } of members) {
    await assertSucceeds(save(admin, id, { ...member, updatedAt: serverTimestamp() }));
  }
  const stored = await getDocs(collection(visitor, "members"));
  const back = new Map(stored.docs.map(item => [item.id, item.data()]));
  assert.equal(back.size, members.length);
  for (const { id, ...member } of members) {
    const { updatedAt, ...rest } = back.get(id);
    assert.deepEqual(rest, member);
  }
});
