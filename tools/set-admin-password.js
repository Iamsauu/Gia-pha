#!/usr/bin/env node
// Usage: node tools/set-admin-password.js "<new password>"
// Stores a salted SHA-256 hash in admin.js. The hash is public once deployed,
// so use a long password that is not used anywhere else.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const password = process.argv[2];
if (!password || password.length < 12) {
  console.error('Usage: node tools/set-admin-password.js "<password of at least 12 characters>"');
  process.exit(1);
}
const file = path.join(__dirname, "..", "admin.js");
const salt = crypto.randomBytes(8).toString("hex");
const hash = crypto.createHash("sha256").update(`${salt}:${password}`).digest("hex");
const source = fs.readFileSync(file, "utf8");
const pattern = /const ADMIN_PASSWORD = \{[^}]*\};/;
if (!pattern.test(source)) throw new Error("ADMIN_PASSWORD block not found in admin.js");
fs.writeFileSync(file, source.replace(pattern, `const ADMIN_PASSWORD = {\n  salt: "${salt}",\n  hash: "${hash}"\n};`));
console.log("Admin password updated in admin.js. Commit and push it to publish.");
