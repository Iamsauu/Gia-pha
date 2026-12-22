# Members database

The site stores one Firestore document per person in `members`, including spouses. Until the switch below is done it reads the old `family/tree` instead, read-only; both sets of rules live in `firestore.rules`.

| Field | Type | Meaning |
| --- | --- | --- |
| `name` | text | One person's name |
| `gender` | `male` / `female` | |
| `alias` | text, optional | Tên tự, hiệu or another name |
| `birthYear`, `deathYear` | whole numbers, optional | 1000 to 2200; the PDF gives none |
| `parentId` | member ID or null | Parent who belongs to the family line; null for the ancestor and for spouses |
| `otherParentId` | member ID or null | The other parent: a spouse of `parentId`, or null when unknown |
| `spouseOf` | member ID or null | Set only on people who married in |
| `order` | whole number from 1 | Place among siblings, or first / second wife |
| `deathDay`, `deathMonth` | whole numbers, optional | Lunar anniversary; both or neither |
| `adopted` | true / false | |
| `burialPlace` | text, optional | Nơi an táng: an address, or coordinates for the map link |
| `notes`, `source` | text, optional | `source` is the PDF box, see [genealogy-data.md](genealogy-data.md) |
| `updatedAt` | server time | |

- Generation is calculated from `parentId`. The old `title` (Cụ Ông, Bà…) is not stored because it follows from generation and gender.
- Changing someone's `order` renumbers the siblings in the same transaction.
- `parentId` and `spouseOf` cannot change after creation. To move someone, delete and add them again.
- The rules cannot see whether a person still has children or a spouse, so the site checks before deleting.
- There is no history. Take a JSON backup before large edits.
- The admin's email is not stored on members, because everyone can read them.

## Converting the old tree

Do these in order. Visitors can see the tree the whole time.

1. In the Firebase console, enable Email/Password sign-in and add the first admin; see [admin.md](admin.md#who-is-an-admin).
2. Publish `firestore.rules`. From here the previous site is view only.
3. Merge the React site. It shows the old tree, read-only.
4. Sign in as an admin, press **Tải bản sao JSON** to keep a backup, then **Chuyển dữ liệu** and confirm. The site copies the latest `family/tree` into 280 records, reads them back and compares them, and only then writes `meta/members`. If it stops halfway, visitors still see the old tree and the copy can be run again.

Once `meta/members` exists, the site reads `members` and admins can edit. `family/tree` and `history` stay as they were.

Afterwards, disable Google under Authentication > Sign-in method and delete the old entries in `admins` that have an email address as their ID.

To go back to the old tree, delete `meta/members` in the console. Devices that have already opened the new data keep reading `members` until their site data is cleared. The next copy fails its check if people were added in the meantime, so delete the `members` collection first.

`node scripts/convert-tree.mjs family_tree.json members.json` writes the same records to a file, for checking.

Two points the source does not settle:

- Nguyễn Văn Công is placed right after his brother Ngọ. The PDF does not give his place among the other siblings.
- Nguyễn Hữu Dương appears twice, as husband of Nguyễn Thị Tính ("Vợ cả") and of Nguyễn Thị Toán ("Vợ lẽ"). This may be one man; the records stay separate.

## Tests

See [AGENTS.md](../AGENTS.md#commands).
