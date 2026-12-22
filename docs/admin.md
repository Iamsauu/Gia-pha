# Admin Editing

Visitors can look at everything without an account. Admins sign in with a username and password to add, edit and delete people directly on the tree. The data is in Firebase Firestore, one document per person; see [members.md](members.md). Each device keeps a copy of what it last loaded, so later visits open at once, also without a connection; saving needs one. A device without such a copy shows the one bundled with the site, read-only, and says so.

## Using it

1. Sign in on the first page. **Tiếp tục với tư cách khách** opens the tree without an account, view only; the choice is remembered on that device. **Đăng nhập** in the header returns to the first page.
2. The selected person gets **Sửa** and **Xóa**, and **+ Thêm con** appears among their children. Wives and husbands are added, edited and deleted in the details panel.
3. Every change opens a confirmation listing the old and new values. Nothing is written until **Xác nhận lưu** is pressed.
4. **Con thứ** (or **Thứ tự** for wives and husbands) sets the place among siblings; the others move along in the same save. New children go last unless you choose otherwise. To enter several children, press **Lưu và thêm con nữa**: the window stays open and keeps the mother.
5. Someone who still has children, a wife or a husband on the tree cannot be deleted; remove or change those first. A deletion cannot be undone.
6. If another admin changed the same person in the meantime, nothing is overwritten. The window loads their version, puts your changes on top, and asks you to confirm again.
7. Esc does not close a window with unsaved changes; press **Hủy** to drop them.
8. **Đăng xuất** signs out.

## Browsing the tree

Selecting someone shows their children; branches opened before stay open. The number at the edge of a tile is the count of hidden descendants. Pressing it opens that branch without selecting the person, and the minus sign closes it. **Mở tất cả** opens everyone, **Thu gọn** leaves only the way to the selected person.

**Ngang** puts each generation in a column, **Dọc** in a row, with the ancestor on top. The choice stays on that device. Phones always show the tree downwards, and branches open in place.

## Starting the tree from one person

**Xem cây từ người này** in the details panel makes that person the first column, for visitors and admins alike. Generation numbers stay the real ones. **Xem từ cụ tổ** brings the whole tree back, and so does opening someone outside the shown part. Nothing in the database changes.

## Settings

**Cài đặt** chooses what each person's tile shows besides the name: years of birth and death, and tên tự or hiệu. It also has the dark theme. Everyone can use it; the choices stay on that device and do not affect others. Admins enter the years in the edit window.

## Exporting

**Xuất** in the header saves the whole tree, the part now shown, or the branch of the selected person, as a PDF or a PNG. Visitors can use it too. The same choices for the tiles are in this window; they start as in the settings and count only for that file. Everyone is on one page; the PDF uses the smallest paper on which names stay readable (A4 to A0; the whole tree now needs A2). The PDF holds a picture, so its text cannot be searched or copied.

The same window saves the people as a CSV table for Excel or as GEDCOM 5.5.1 for other genealogy programs. GEDCOM has no Vietnamese lunar dates, so anniversaries go into notes. Neither file can be loaded back into the site; the JSON backup is the complete copy.

## Death anniversaries

**Lịch giỗ** lists the anniversaries of the next twelve months with their solar dates. **Tải vào lịch điện thoại** saves them for five years with reminders 7 days and 1 day before. The file does not update itself, so download it again after changes or when it runs out.

## Links

The address ends in the ID of the selected person, and **Chia sẻ** copies or shares it. The link opens that person for anyone, after the first page. The browser's Back button returns to the previous person or list, with its filter and place kept.

## Who is an admin

An admin is a Firebase account whose **User UID** is the ID of a document in the Firestore `admins` collection. Both are made in the Firebase console, never from the site, and `firestore.rules` enforces it. Signing in without that document gives no access.

Firebase only knows email addresses, so the site adds `@gia-pha.local` to the username: `quantri` signs in as `quantri@gia-pha.local`.

To add an admin:

1. **Authentication** > Users > **Add user**: enter `<username>@gia-pha.local` in lowercase and a strong password.
2. Copy the **User UID** of the new account.
3. **Firestore** > Data > `admins` > **Add document**: paste the User UID as the document ID and add any field, for example `name`.

To remove an admin, delete that document and the account. These usernames have no mailbox, so a forgotten password cannot be reset by email: delete the account and add it again, with the new User UID in `admins`. An account made with a real email address also works, signs in with that address, and can be sent a reset email from the console.

## One-time Firebase setup

The free Spark plan is enough; it needs no billing account.

1. In the [Firebase console](https://console.firebase.google.com/), create a project.
2. **Authentication** > Sign-in method: enable **Email/Password**. No other method is used.
3. **Firestore Database** > Create database in production mode. Pick a nearby location, such as `asia-southeast1`; it cannot be changed later.
4. Firestore > **Rules**: replace the contents with `firestore.rules` from this repository and publish.
5. Project settings > General > Your apps: add a **Web** app. Put each value of its `firebaseConfig` in a GitHub repository secret: `APIKEY`, `AUTHDOMAIN`, `PROJECTID`, `STORAGEBUCKET`, `MESSAGINGSENDERID`, `APPID` (Settings > Secrets and variables > Actions). The deploy workflow passes them to the build; they are never committed. For local work, copy `.env.example` to `.env.local` and fill in the key.
6. Add an admin as described above.

A new database starts from `family/tree`: a document with `data` (the text of `family_tree.json`) and `version` 1. Then copy it into `members` as described in [members.md](members.md#converting-the-old-tree).

## API key

The browser API key is restricted (Google Cloud console > APIs & Services > Credentials) to requests from `https://iamsauu.github.io/*`, the Firebase auth domain, and `localhost:8000` / `127.0.0.1:8000`. Add any new domain there before using it. The deployed page still contains the key, because the browser needs it; the restriction and `firestore.rules`, not secrecy, are what protect the data. To rotate it, use **Rotate key** on that page, update the `APIKEY` secret, re-run the deploy workflow, then delete the previous key.

## Backups

**Tải bản sao JSON** downloads every person as a list of records. There is no change history, so take one before large edits.
