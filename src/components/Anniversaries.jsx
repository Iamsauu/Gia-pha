import { useMemo } from "react";
import { buildCalendar, upcomingAnniversaries } from "../lib/anniversaries.js";
import { ROOT_ID } from "../lib/family.js";
import { formatLunar, formatSolar } from "../lib/lunar.js";
import { saveFile } from "../lib/saveFile.js";
import { useKeptScroll } from "../useRoute.js";
import { BranchFilter } from "./BranchFilter.jsx";

const WEEKDAYS = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
const weekday = ({ year, month, day }) => WEEKDAYS[new Date(year, month - 1, day).getDay()];
const countdown = days => (days === 0 ? "hôm nay" : days === 1 ? "ngày mai" : `còn ${days} ngày`);

// The next twelve months of death anniversaries, by solar month.
export function Anniversaries({ family, branchId, onBranch, onSelect }) {
  const page = useKeptScroll("days");
  const chosen = family.get(branchId) ? branchId : ROOT_ID;
  const people = useMemo(() => family.withSpouses(chosen), [family, chosen]);
  const entries = useMemo(() => upcomingAnniversaries(people), [people]);
  const known = id => family.withSpouses(id).filter(person => person.deathDay).length;
  const branches = [{ id: ROOT_ID, name: "Tất cả", count: known(ROOT_ID) },
    ...family.childrenOf(ROOT_ID).map(({ id, name }) => ({ id, name, count: known(id) })).filter(branch => branch.count)];

  const months = [];
  for (const entry of entries) {
    const title = `Tháng ${entry.date.month}, ${entry.date.year}`;
    if (months.at(-1)?.title !== title) months.push({ title, entries: [] });
    months.at(-1).entries.push(entry);
  }

  function download() {
    saveFile(new Blob([buildCalendar(people, family.describe)], { type: "text/calendar" }), "lich-gio.ics");
  }

  return (
    <section className="overview anniversaries" ref={page} aria-label="Lịch giỗ">
      <BranchFilter branches={branches} value={chosen} onChange={onBranch} />
      {entries.length > 0 && (
        <div className="calendar-file">
          <button className="button" onClick={download}>Tải vào lịch điện thoại</button>
          <p className="soft">Tệp có ngày giỗ của 5 năm tới, nhắc trước 7 ngày và 1 ngày.</p>
        </div>
      )}
      {!entries.length && <p className="soft">Chưa ghi nhận ngày giỗ nào.</p>}
      {months.map(month => (
        <section key={month.title}>
          <h2>{month.title}</h2>
          <ul>
            {month.entries.map(({ person, date, daysLeft }) => (
              <li key={person.id}>
                <div className="solar"><b>{formatSolar(date).slice(0, 5)}</b>{weekday(date)}</div>
                <button onClick={() => onSelect(person.spouseOf || person.id)}>
                  <span className="tile-name">{person.name}</span>
                  <span className="soft">{family.describe(person)}</span>
                </button>
                <div className="lunar"><span>{formatLunar(person)}</span>
                  <span className={daysLeft <= 7 ? "soon" : "soft"}>{countdown(daysLeft)}</span></div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
