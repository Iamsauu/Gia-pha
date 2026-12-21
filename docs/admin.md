# Admin Editing

Admins sign in with Google and add, edit and delete members directly on the tree. The tree is stored in Firebase Firestore; the embedded `familyData` in `app.js` is shown first and remains the fallback when Firebase is not configured or cannot be reached.

## Using it

1. Click **Quản trị** in the header and sign in with Google.
2. Each card shows three buttons on its top edge: **✎** edit, **+** add a child (next generation), **✕** delete (not on the root). Deleting a member also deletes their descendants; the confirmation says how many.
3. Every change opens a confirmation listing each field's old and new value. Nothing is written until **Xác nhận lưu** is pressed, and the tree on screen changes only after Firestore accepts the write.
4. If another admin saved in the meantime, the save is refused, the latest tree is loaded, and the change has to be made again.
5. **Đăng xuất** signs out.

## Who is an admin

An admin is a Google account whose email (in lowercase) is the ID of a document in the Firestore `admins` collection. The list lives in the database, not in the code, and `firestore.rules` stops anyone from adding themselves from the website. To add or remove an admin, add or delete that document in the Firebase console.

## One-time Firebase setup

The free Spark plan is enough; it needs no billing account.

1. In the [Firebase console](https://console.firebase.google.com/), create a project.
2. **Authentication** > Get started > Sign-in method: enable **Google**. Under Settings > Authorized domains, add the site's domain (for GitHub Pages, `<user>.github.io`).
3. **Firestore Database** > Create database in production mode. Pick a nearby location, such as `asia-southeast1`; it cannot be changed later.
4. Firestore > **Rules**: replace the contents with `firestore.rules` from this repository and publish.
5. Project settings > General > Your apps: add a **Web** app. Put each value of its `firebaseConfig` in a GitHub repository secret: `APIKEY`, `AUTHDOMAIN`, `PROJECTID`, `STORAGEBUCKET`, `MESSAGINGSENDERID`, `APPID` (Settings > Secrets and variables > Actions). The deploy workflow writes `firebase-config.js` from it; the file is not committed. For local testing, copy `firebase-config.example.js` to `firebase-config.js` and fill in the key.
6. Firestore > Data: start a collection `admins`, use the admin's Google email in lowercase as the document ID, and add any field (for example `name`).
7. Open the site, click **Quản trị** and sign in with that account; the edit buttons appear.

The first save copies the embedded tree into `family/tree` in Firestore. From then on visitors see the database copy.

## API key

The browser API key is restricted (Google Cloud console > APIs & Services > Credentials) to requests from `https://iamsauu.github.io/*`, the Firebase auth domain, and `localhost:8000` / `127.0.0.1:8000`. Add any new domain there before using it. The deployed page still contains the key, because the browser needs it; the restriction and `firestore.rules`, not secrecy, are what protect the data. To rotate it, use **Rotate key** on that page, update the `APIKEY` secret, re-run the deploy workflow, then delete the previous key.

## Data and backups

- `family/tree` holds `data` (the tree as JSON text), `version`, `updatedAt` and `updatedBy`. The rules require each save to raise `version` by exactly one.
- Each save copies the previous tree into the `history` collection with a summary such as `Xóa …`. To undo a mistake, copy a history entry's `data` into `family/tree` in the console and raise `version` by one.
- **Tải bản sao JSON** in the admin banner downloads the current tree. To refresh the embedded fallback, run `node tools/sync-embedded-data.js ~/Downloads/family_tree.json`, then commit. `tests/family-data.test.js` checks the data against the original PDF, so update its counts when members were added or removed.

## Testing locally with the emulators

With [firebase-tools](https://firebase.google.com/docs/cli) installed, run `firebase emulators:start --project demo-giapha`, serve the site, set a config with `projectId: "demo-giapha"`, and open `http://127.0.0.1:8000/?emulator`. The `?emulator` switch works only on localhost.
