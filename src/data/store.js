// Firestore storage and Google sign-in.
import { initializeApp } from "firebase/app";
import {
  connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut
} from "firebase/auth";
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocFromServer, getDocsFromServer, getFirestore,
  limit, onSnapshot, query, runTransaction, serverTimestamp, setDoc, where
} from "firebase/firestore";
import { convertTree } from "../lib/convertTree.js";
import { ConflictError } from "./errors.js";

const fromSnapshot = snapshot => ({ id: snapshot.id, ...snapshot.data() });

export function createStore(config, emulatorUser) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  if (import.meta.env.DEV && emulatorUser) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  const members = collection(db, "members");
  const loadedMark = doc(db, "meta", "members"); // Written once every person has been copied.

  return {
    onUserChange: callback => onAuthStateChanged(auth, callback),

    signIn() {
      if (import.meta.env.DEV && emulatorUser) {
        const token = JSON.stringify({ sub: emulatorUser, email: emulatorUser, email_verified: true });
        return signInWithCredential(auth, GoogleAuthProvider.credential(token));
      }
      return signInWithPopup(auth, new GoogleAuthProvider());
    },

    signOut: () => signOut(auth),

    // Admins are documents in "admins", keyed by lowercase email.
    async isAdmin(user) {
      if (!user?.email || !user.emailVerified) return false;
      return (await getDoc(doc(db, "admins", user.email.toLowerCase()))).exists();
    },

    // False before the switch, also while the published rules do not know "meta" yet.
    async hasMembers() {
      try {
        return (await getDoc(loadedMark)).exists();
      } catch (error) {
        if (error.code === "permission-denied") return false;
        throw error;
      }
    },

    watchMembers(onChange, onError) {
      return onSnapshot(members, snapshot => {
        // While offline, Firestore first reports an empty list from its cache.
        if (!snapshot.empty) onChange(snapshot.docs.map(fromSnapshot));
      }, onError);
    },

    // The tree saved by the previous site, or null.
    async loadOldTree() {
      const snapshot = await getDocFromServer(doc(db, "family", "tree"));
      return snapshot.exists() ? convertTree(JSON.parse(snapshot.data().data)) : null;
    },

    async addMember(record) {
      const ref = doc(members);
      // A transaction fails at once when offline, where setDoc would keep waiting.
      await runTransaction(db, async transaction => {
        transaction.set(ref, { ...record, updatedAt: serverTimestamp() });
      });
      return ref.id;
    },

    // Refuses when someone else changed this person after the page loaded them.
    async updateMember(loaded, record) {
      const ref = doc(members, loaded.id);
      await runTransaction(db, async transaction => {
        const current = await transaction.get(ref);
        if (!current.exists() || !current.data().updatedAt.isEqual(loaded.updatedAt)) throw new ConflictError();
        transaction.set(ref, { ...record, updatedAt: serverTimestamp() });
      });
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
