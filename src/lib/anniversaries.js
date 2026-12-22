// The family's death anniversaries as a list and as a calendar file.
import { dayNumberOf, formatLunar, nextAnniversary } from "./lunar.js";

const YEARS_IN_FILE = 5; // Lunar dates move every year, so each year is a separate event.

// Everyone in the list with a known date, soonest first.
export function upcomingAnniversaries(people, today = new Date()) {
  return people
    .filter(person => person.deathDay)
    .map(person => {
      const date = nextAnniversary(person.deathDay, person.deathMonth, today);
      return { person, date, daysLeft: date.dayNumber - dayNumberOf(today) };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft || a.person.name.localeCompare(b.person.name, "vi"));
}

const compact = ({ year, month, day }) => `${year}${String(month).padStart(2, "0")}${String(day).padStart(2, "0")}`;
const escape = text => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

// iCalendar allows 75 bytes per line; longer ones continue after a space.
function fold(line) {
  const lines = [""];
  for (const letter of line) {
    if (new TextEncoder().encode(lines.at(-1) + letter).length > 74) lines.push(" ");
    lines[lines.length - 1] += letter;
  }
  return lines.join("\r\n");
}

// `describe(person)` says who they are, for people who do not know the name.
export function buildCalendar(people, describe, today = new Date()) {
  const stamp = `${today.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
  const events = people.filter(person => person.deathDay).flatMap(person => {
    const list = [];
    let from = today;
    for (let count = 0; count < YEARS_IN_FILE; count++) {
      const date = nextAnniversary(person.deathDay, person.deathMonth, from);
      list.push(date);
      from = new Date(date.year, date.month - 1, date.day + 1);
    }
    return list.flatMap(date => [
      "BEGIN:VEVENT",
      `UID:${person.id}-${compact(date)}@gia-pha`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(date)}`,
      `SUMMARY:${escape(`Giỗ ${person.name}`)}`,
      `DESCRIPTION:${escape(`${formatLunar(person)}\n${describe(person)}`)}`,
      "TRANSP:TRANSPARENT",
      ...[7, 1].flatMap(days => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escape(`Sắp đến giỗ ${person.name}`)}`,
        `TRIGGER:-P${days}D`, "END:VALARM"]),
      "END:VEVENT"
    ]);
  });
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Gia pha//VI", "X-WR-CALNAME:Lịch giỗ họ Nguyễn Văn",
    ...events, "END:VCALENDAR"];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
