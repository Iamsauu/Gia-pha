# Admin Editing

Admins can add, edit and delete members directly on the tree.

## Using it

1. Click **Quản trị** in the header and enter the admin password.
2. Each card shows three buttons on its top edge: **✎** edit, **+** add a child (next generation), **✕** delete (not shown on the root). Deleting a member also deletes their descendants; the confirmation says how many.
3. Every change opens a confirmation listing each field's old and new value. Nothing is saved until **Xác nhận lưu** is pressed.
4. **Thoát quản trị** leaves admin mode. The login lasts for the browser tab.

## Publishing changes

Confirmed changes are saved only in that browser (`localStorage`); other visitors still see the published data. To publish:

1. Click **Tải family_tree.json** in the banner.
2. Run `node tools/sync-embedded-data.js ~/Downloads/family_tree.json`. It validates the file, then updates both `family_tree.json` and the embedded `familyData` in `app.js`.
3. Commit and push to `main`; GitHub Pages redeploys.
4. Click **Bỏ mọi thay đổi** so the browser shows the published data again.

`tests/family-data.test.js` checks the data against the original PDF (entry counts and source boxes), so it fails after members are added or removed. Update those expectations when publishing intentional changes.

## Password and its limits

Set the password with `node tools/set-admin-password.js "<new password>"` and commit `admin.js`. Only a salted SHA-256 hash is stored.

The site has no server, so the password only hides the editing tools. Anyone can read `admin.js`, bypass the check, or try to guess the password from the public hash, so use a long password that is not used elsewhere. This is still safe for the published tree: edits made by anyone stay in their own browser, and only someone who can push to the repository can publish them.
