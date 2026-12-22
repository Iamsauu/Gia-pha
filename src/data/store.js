// Firestore storage and sign-in with a username and password.
import { initializeApp } from "firebase/app";
import {
  connectAuthEmulator, getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut
} from "firebase/auth";
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocFromServer, getDocsFromServer, initializeFirestore,
  limit, onSnapshot, persistentLocalCache, persistentMultipleTabManager, query, runTransaction, serverTimestamp, setDoc, where
} from "firebase/firestore";
import { convertTree } from "../lib/convertTree.js";
import { read, save } from "../lib/storage.js";
import { emailFor, usernameOf } from "../lib/username.js";
import { ConflictError, NotAdminError } from "./errors.js";

const COMPLETE_COPY = "members-complete";
const hasCompleteCopy = () => read(COMPLETE_COPY) === "yes";

const fromSnapshot = snapshot => ({ id: snapshot.id, ...snapshot.data() });

export function createStore(config, useEmulator) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  // Kept on the device: the next visit shows the family at once, also offline,
  // and Firestore sends only what changed when the last visit was recent.
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (import.meta.env.DEV && useEmulator) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  const members = collection(db, "members");
  const loadedMark = doc(db, "meta", "members"); // Written once every person has been copied.

  // A save is finished once this page has received it, so that the next change
  // starts from the new state. After a few seconds without news it goes on.
  let received = new Map(); // Everyone as last received, by ID.
  const waiting = new Set();
  const arrival = isThere => new Promise(resolve => {
    const check = () => {
      if (!isThere(received)) return;
      clearTimeout(timer);
      waiting.delete(check);
      resolve();
    };
    const timer = setTimeout(() => { waiting.delete(check); resolve(); }, 5000);
    waiting.add(check);
    check();
  });

  const reorder = (transaction, moves) => moves.forEach(({ id, order }) =>
    transaction.update(doc(members, id), { order, updatedAt: serverTimestamp() }));

  // Admins are documents in "admins", keyed by user ID.
  const isAdmin = async user => (await getDoc(doc(db, "admins", user.uid))).exists();

  return {
    // Reports the signed-in admin's username, or null for everyone else.
    onAdminChange(callback) {
      return onAuthStateChanged(auth, async user => {
        const allowed = Boolean(user) && await isAdmin(user).catch(error => {
          console.warn("Không kiểm tra được quyền quản trị.", error);
          return false;
        });
        if (auth.currentUser === user) callback(allowed ? usernameOf(user.email) : null);
      });
    },

    async signIn(username, password) {
      const { user } = await signInWithEmailAndPassword(auth, emailFor(username), password);
      if (await isAdmin(user)) return;
      await signOut(auth);
      throw new NotAdminError();
    },

    signOut: () => signOut(auth),

    // False before the switch, also while the published rules do not know "meta" yet.
    async hasMembers() {
      try {
        return (await getDoc(loadedMark)).exists();
      } catch (error) {
        if (error.code === "permission-denied") return false;
        throw error;
      }
    },

    // The copy on this device may be incomplete until the server has answered once.
    watchMembers(onChange, onError) {
      return onSnapshot(members, { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache) save(COMPLETE_COPY, "yes");
        else if (!hasCompleteCopy()) return;
        const everyone = snapshot.docs.map(fromSnapshot);
        if (everyone.length) onChange(everyone);
        received = new Map(everyone.map(member => [member.id, member]));
        waiting.forEach(check => check());
      }, onError);
    },

    hasCompleteCopy,

    // The tree saved by the previous site, or null.
    async loadOldTree() {
      const snapshot = await getDocFromServer(doc(db, "family", "tree"));
      return snapshot.exists() ? convertTree(JSON.parse(snapshot.data().data)) : null;
    },

    // `moves` gives siblings their new order in the same step.
    async addMember(record, moves) {
      const ref = doc(members);
      // A transaction fails at once when offline, where setDoc would keep waiting.
      await runTransaction(db, async transaction => {
        transaction.set(ref, { ...record, updatedAt: serverTimestamp() });
        reorder(transaction, moves);
      });
      await arrival(people => people.has(ref.id));
      return ref.id;
    },

    // Refuses when someone else changed this person after the page loaded them.
    async updateMember(loaded, record, moves) {
      const ref = doc(members, loaded.id);
      await runTransaction(db, async transaction => {
        const current = await transaction.get(ref);
        if (!current.exists()) throw new ConflictError();
        if (!current.data().updatedAt.isEqual(loaded.updatedAt)) throw new ConflictError(fromSnapshot(current));
        transaction.set(ref, { ...record, updatedAt: serverTimestamp() });
        reorder(transaction, moves);
      });
      await arrival(people => !people.get(loaded.id)?.updatedAt.isEqual(loaded.updatedAt));
    },

    // Asks the server again for relatives, in case one was added elsewhere.
    async deleteMember(id) {
      const relatives = await Promise.all(["parentId", "otherParentId", "spouseOf"].map(field =>
        getDocsFromServer(query(members, where(field, "==", id), limit(1)))));
      if (relatives.some(result => !result.empty)) throw new ConflictError();
      await deleteDoc(doc(members, id));
    },

    // Copies every person, then checks the copy, then marks it as in use.
    // Safe to run again after an interruption.
    async importMembers(records, onProgress) {
      const saved = new Set();
      let waiting = records;
      while (waiting.length) {
        // The rules require parents and spouses to exist before anyone who refers to them.
        const ready = waiting.filter(record =>
          [record.parentId, record.otherParentId, record.spouseOf].every(id => !id || saved.has(id)));
        if (!ready.length) throw new Error("Có người trỏ tới cha mẹ hoặc vợ chồng không tồn tại.");
        for (let start = 0; start < ready.length; start += 20) {
          await Promise.all(ready.slice(start, start + 20).map(async ({ id, ...record }) => {
            await setDoc(doc(members, id), { ...record, updatedAt: serverTimestamp() });
            saved.add(id);
          }));
          onProgress(saved.size);
        }
        waiting = waiting.filter(record => !saved.has(record.id));
      }
      const copy = new Map((await getDocsFromServer(members)).docs.map(snapshot => [snapshot.id, snapshot.data()]));
      const same = copy.size === records.length && records.every(({ id, ...record }) =>
        Object.entries(record).every(([key, value]) => copy.get(id)?.[key] === value));
      if (!same) throw new Error("Bản sao trong cơ sở dữ liệu không khớp với cây cũ.");
      await setDoc(loadedMark, { loadedAt: serverTimestamp() });
    }
  };
}
