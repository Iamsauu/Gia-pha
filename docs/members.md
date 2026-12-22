# Members database

The React version stores one Firestore document per person in `members`, including spouses. The current site still uses `family/tree`; both sets of rules live in `firestore.rules` until the switch.

| Field | Type | Meaning |
| --- | --- | --- |
| `name` | text | One person's name |
| `gender` | `male` / `female` | |
| `alias` | text, optional | Hiệu |
| `parentId` | member ID or null | Parent who belongs to the family line; null for the ancestor and for spouses |
| `otherParentId` | member ID or null | The other parent: a spouse of `parentId`, or null when unknown |
| `spouseOf` | member ID or null | Set only on people who married in |
| `order` | whole number from 1 | Place among siblings, or first / second wife |
| `deathDay`, `deathMonth` | whole numbers, optional | Lunar anniversary; both or neither |
| `adopted` | true / false | |
| `notes`, `source` | text, optional | `source` is the PDF box, see [genealogy-data.md](genealogy-data.md) |
| `updatedAt` | server time | |

- Generation is calculated from `parentId`. The old `title` (Cụ Ông, Bà…) is not stored because it follows from generation and gender.
- `parentId` and `spouseOf` cannot change after creation. To move someone, delete and add them again.
- The rules cannot see whether a person still has children or a spouse, so the site must check before deleting.
- There is no history. Take a JSON backup before large edits.
- The admin's email is not stored on members, because everyone can read them.

## Converting the old tree

`node scripts/convert-tree.mjs family_tree.json members.json` writes 280 records in an order that can be saved one by one. For the switch, use a fresh **Tải bản sao JSON** backup from the live site as the input.

Two points the source does not settle:

- Nguyễn Văn Công is placed right after his brother Ngọ. The PDF does not give his place among the other siblings.
- Nguyễn Hữu Dương appears twice, as husband of Nguyễn Thị Tính ("Vợ cả") and of Nguyễn Thị Toán ("Vợ lẽ"). This may be one man; the records stay separate.

## Tests

- `npm test`: data and conversion checks. No install needed.
- `npm install`, then `npm run test:rules`: security rules on the Firestore emulator. Needs Java 25 or later.
