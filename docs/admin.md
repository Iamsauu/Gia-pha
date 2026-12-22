# Admin Editing

Admins sign in with Google and add, edit and delete people directly on the tree. The data is in Firebase Firestore, one document per person; see [members.md](members.md). If the database cannot be read, the site shows the copy bundled with it, read-only, and says so.

## Using it

1. Press **Quản trị** and sign in with Google.
2. The selected person gets **Sửa** and **Xóa**, and **+ Thêm con** appears among their children. Wives and husbands are added, edited and deleted in the details panel.
3. Every change opens a confirmation listing the old and new values. Nothing is written until **Xác nhận lưu** is pressed.
4. Someone who still has children, a wife or a husband on the tree cannot be deleted; remove or change those first. A deletion cannot be undone.
5. If another admin changed the same person in the meantime, the save is refused and nothing is overwritten.
6. **Đăng xuất** signs out.

## Who is an admin

An admin is a Google account whose email (in lowercase) is the ID of a document in the Firestore `admins` collection. The list lives in the database, not in the code, and `firestore.rules` stops anyone from adding themselves from the website. To add or remove an admin, add or delete that document in the Firebase console.

## One-time Firebase setup

The free Spark plan is enough; it needs no billing account.

1. In the [Firebase console](https://console.firebase.google.com/), create a project.
2. **Authentication** > Get started > Sign-in method: enable **Google**. Under Settings > Authorized domains, add the site's domain (for GitHub Pages, `<user>.github.io`).
3. **Firestore Database** > Create database in production mode. Pick a nearby location, such as `asia-southeast1`; it cannot be changed later.
4. Firestore > **Rules**: replace the contents with `firestore.rules` from this repository and publish.
5. Project settings > General > Your apps: add a **Web** app. Put each value of its `firebaseConfig` in a GitHub repository secret: `APIKEY`, `AUTHDOMAIN`, `PROJECTID`, `STORAGEBUCKET`, `MESSAGINGSENDERID`, `APPID` (Settings > Secrets and variables > Actions). The deploy workflow passes them to the build; they are never committed. For local work, copy `.env.example` to `.env.local` and fill in the key.
6. Firestore > Data: start a collection `admins`, use the admin's Google email in lowercase as the document ID, and add any field (for example `name`).
7. Open the site, click **Quản trị** and sign in with that account.

A new database starts from `family/tree`: a document with `data` (the text of `family_tree.json`), `version` 1, `updatedAt` and `updatedBy`. Then copy it into `members` as described in [members.md](members.md#converting-the-old-tree).

## API key

The browser API key is restricted (Google Cloud console > APIs & Services > Credentials) to requests from `https://iamsauu.github.io/*`, the Firebase auth domain, and `localhost:8000` / `127.0.0.1:8000`. Add any new domain there before using it. The deployed page still contains the key, because the browser needs it; the restriction and `firestore.rules`, not secrecy, are what protect the data. To rotate it, use **Rotate key** on that page, update the `APIKEY` secret, re-run the deploy workflow, then delete the previous key.

## Backups

**Tải bản sao JSON** downloads every person as a list of records. There is no change history, so take one before large edits.
