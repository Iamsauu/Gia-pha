// Firestore storage and Google sign-in for the family tree.
// Loaded on demand by admin.js with import(), so the tree renders from the
// embedded data first and is replaced by the database copy once it arrives.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, connectAuthEmulator
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore, doc, collection, getDoc, runTransaction, serverTimestamp, connectFirestoreEmulator
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

export class ConflictError extends Error {}

export function createStore(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  // Local testing against the Firebase emulators: http://localhost:8000/?emulator
  const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (isLocal && new URLSearchParams(location.search).has("emulator")) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  const treeRef = doc(db, "family", "tree");

  return {
    // Resolves with { data, version } or null when the database has no tree yet.
    async loadTree() {
      const snapshot = await getDoc(treeRef);
      if (!snapshot.exists()) return null;
      const stored = snapshot.data();
      return { data: JSON.parse(stored.data), version: stored.version };
    },

    onUserChange(callback) {
      return onAuthStateChanged(auth, callback);
    },

    signIn() {
      return signInWithPopup(auth, new GoogleAuthProvider());
    },

    signOut() {
      return signOut(auth);
    },

    // Admins are documents in the "admins" collection, keyed by lowercase email.
    async isAdmin(user) {
      if (!user?.email || !user.emailVerified) return false;
      const snapshot = await getDoc(doc(db, "admins", user.email.toLowerCase()));
      return snapshot.exists();
    },

    // Writes the new tree only if nobody saved since baseVersion, and keeps
    // the replaced version in "history" so a mistake can be restored.
    async saveTree(data, baseVersion, summary) {
      const user = auth.currentUser;
      if (!user) throw new Error("Chưa đăng nhập.");
      return runTransaction(db, async transaction => {
        const current = await transaction.get(treeRef);
        const currentVersion = current.exists() ? current.data().version : 0;
        if (currentVersion !== baseVersion) throw new ConflictError("Dữ liệu vừa được người khác thay đổi.");
        const version = currentVersion + 1;
        if (current.exists()) {
          transaction.set(doc(collection(db, "history")), {
            data: current.data().data,
            version: currentVersion,
            replacedAt: serverTimestamp(),
            replacedBy: user.email,
            summary
          });
        }
        transaction.set(treeRef, {
          data: JSON.stringify(data),
          version,
          updatedAt: serverTimestamp(),
          updatedBy: user.email
        });
        return version;
      });
    }
  };
}
