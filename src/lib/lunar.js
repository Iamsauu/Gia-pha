// Vietnamese lunar calendar (UTC+7), after the public algorithm by Hồ Ngọc Đức:
// https://www.informatik.uni-leipzig.de/~duc/amlich/calrules.html
const TIME_ZONE = 7;
const RAD = Math.PI / 180;

function toDayNumber(day, month, year) {
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000) + 2440588;
}

function fromDayNumber(dayNumber) {
  const date = new Date((dayNumber - 2440588) * 86400000);
  return { day: date.getUTCDate(), month: date.getUTCMonth() + 1, year: date.getUTCFullYear() };
}

// Day number on which the k-th new moon since 1900-01-01 falls.
function newMoonDay(k) {
  const t = k / 1236.85;
  const t2 = t * t;
  const t3 = t2 * t;
  let time = 2415020.75933 + 29.53058868 * k + 0.0001178 * t2 - 0.000000155 * t3;
  time += 0.00033 * Math.sin((166.56 + 132.87 * t - 0.009173 * t2) * RAD);
  const sun = 359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3;
  const moon = 306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3;
  const node = 21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3;
  const correction = (0.1734 - 0.000393 * t) * Math.sin(sun * RAD) + 0.0021 * Math.sin(2 * sun * RAD)
    - 0.4068 * Math.sin(moon * RAD) + 0.0161 * Math.sin(2 * moon * RAD) - 0.0004 * Math.sin(3 * moon * RAD)
    + 0.0104 * Math.sin(2 * node * RAD) - 0.0051 * Math.sin((sun + moon) * RAD)
    - 0.0074 * Math.sin((sun - moon) * RAD) + 0.0004 * Math.sin((2 * node + sun) * RAD)
    - 0.0004 * Math.sin((2 * node - sun) * RAD) - 0.0006 * Math.sin((2 * node + moon) * RAD)
    + 0.001 * Math.sin((2 * node - moon) * RAD) + 0.0005 * Math.sin((2 * moon + sun) * RAD);
  const delta = -0.000278 + 0.000265 * t + 0.000262 * t2;
  return Math.floor(time + correction - delta + 0.5 + TIME_ZONE / 24);
}

// Which twelfth of the sun's yearly path a day starts in (0 = spring equinox).
function sunSector(dayNumber) {
  const t = (dayNumber - 2451545.5 - TIME_ZONE / 24) / 36525;
  const t2 = t * t;
  const anomaly = 357.5291 + 35999.0503 * t - 0.0001559 * t2 - 0.00000048 * t * t2;
  const mean = 280.46645 + 36000.76983 * t + 0.0003032 * t2;
  const center = (1.9146 - 0.004817 * t - 0.000014 * t2) * Math.sin(anomaly * RAD)
    + (0.019993 - 0.000101 * t) * Math.sin(2 * anomaly * RAD) + 0.00029 * Math.sin(3 * anomaly * RAD);
  return Math.floor((((mean + center) % 360 + 360) % 360) / 30);
}

// Lunar month 11 is the month that contains the winter solstice.
function month11Start(year) {
  const k = Math.floor((toDayNumber(31, 12, year) - 2415021) / 29.530588853);
  const start = newMoonDay(k);
  return sunSector(start) >= 9 ? newMoonDay(k - 1) : start;
}

function leapMonthOffset(start) {
  const k = Math.floor((start - 2415021.076998695) / 29.530588853 + 0.5);
  let offset = 1;
  let sector = sunSector(newMoonDay(k + offset));
  let previous;
  do {
    previous = sector;
    offset += 1;
    sector = sunSector(newMoonDay(k + offset));
  } while (sector !== previous && offset < 14);
  return offset - 1;
}

// First day and length of a (non-leap) lunar month.
function lunarMonth(month, year) {
  const start = month11Start(month < 11 ? year - 1 : year);
  const end = month11Start(month < 11 ? year : year + 1);
  const k = Math.floor(0.5 + (start - 2415021.076998695) / 29.530588853);
  let offset = month < 11 ? month + 1 : month - 11;
  if (end - start > 365 && offset >= leapMonthOffset(start)) offset += 1;
  const firstDay = newMoonDay(k + offset);
  return { firstDay, length: newMoonDay(k + offset + 1) - firstDay };
}

export const dayNumberOf = date => toDayNumber(date.getDate(), date.getMonth() + 1, date.getFullYear());

// The next solar date, today included, of a yearly lunar anniversary.
// In a 29-day month the 30th is kept on the 29th.
export function nextAnniversary(day, month, today = new Date()) {
  const now = dayNumberOf(today);
  for (let year = today.getFullYear() - 1; ; year++) {
    const { firstDay, length } = lunarMonth(month, year);
    const dayNumber = firstDay + Math.min(day, length) - 1;
    if (dayNumber >= now) return { ...fromDayNumber(dayNumber), dayNumber };
  }
}

const pad = number => String(number).padStart(2, "0");

export function formatSolar({ day, month, year }) {
  return `${pad(day)}/${pad(month)}/${year}`;
}

export const formatLunar = person => `${person.deathDay} tháng ${person.deathMonth} âm lịch`;

export function calendarLink(name, date) {
  const compact = ({ day, month, year }) => `${year}${pad(month)}${pad(day)}`;
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: `Ngày giỗ ${name}`,
    dates: `${compact(date)}/${compact(fromDayNumber(date.dayNumber + 1))}`
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}
