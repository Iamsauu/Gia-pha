import assert from "node:assert/strict";
import test from "node:test";
import { calendarLink, formatSolar, nextAnniversary } from "../src/lib/lunar.js";

const next = (day, month, from) => formatSolar(nextAnniversary(day, month, new Date(`${from}T12:00:00`)));

test("matches published Vietnamese calendars", () => {
  const newYears = { 2023: "22/01", 2024: "10/02", 2025: "29/01", 2026: "17/02", 2027: "06/02", 2028: "26/01", 2030: "02/02" };
  for (const [year, date] of Object.entries(newYears)) assert.equal(next(1, 1, `${year}-01-05`), `${date}/${year}`);
  assert.equal(next(1, 6, "2026-05-01"), "14/07/2026");
  assert.equal(next(1, 7, "2026-05-01"), "13/08/2026");
});

test("months after a leap month are not shifted", () => {
  assert.equal(next(1, 3, "2023-02-01"), "20/04/2023"); // Leap month 2.
  assert.equal(next(1, 7, "2025-02-01"), "23/08/2025"); // Leap month 6.
});

test("today counts, yesterday moves to the next year", () => {
  assert.equal(next(1, 1, "2026-02-17"), "17/02/2026");
  assert.equal(next(1, 1, "2026-02-18"), "06/02/2027");
});

test("every lunar date has an anniversary within thirteen months", () => {
  const today = new Date("2026-12-22T12:00:00");
  for (let month = 1; month <= 12; month++) {
    for (let day = 1; day <= 30; day++) {
      const { year, month: solarMonth, day: solarDay } = nextAnniversary(day, month, today);
      const days = (Date.UTC(year, solarMonth - 1, solarDay) - Date.UTC(2026, 11, 22)) / 86400000;
      assert.ok(days >= 0 && days <= 385, `${day}/${month}: ${days}`);
    }
  }
});

test("the calendar link is an all-day event", () => {
  const link = new URL(calendarLink("Nguyễn Văn Hỗ", nextAnniversary(23, 11, new Date("2026-12-22T12:00:00"))));
  assert.equal(link.searchParams.get("text"), "Ngày giỗ Nguyễn Văn Hỗ");
  assert.equal(link.searchParams.get("dates"), "20261231/20270101");
});
