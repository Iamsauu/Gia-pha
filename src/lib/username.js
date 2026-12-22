// Firebase only knows email addresses, so a username gets a fixed ending. No
// mail is ever sent to it. An account made with a real email also works.
const ENDING = "@gia-pha.local";

export function emailFor(username) {
  const name = username.trim().toLowerCase();
  return name.includes("@") ? name : name + ENDING;
}

export const usernameOf = email => (email.endsWith(ENDING) ? email.slice(0, -ENDING.length) : email);
