import { calendarLink, formatSolar, nextAnniversary } from "../lib/lunar.js";
import { spouseWord } from "../lib/family.js";
import { yearsText } from "../lib/nodeLines.js";
import { Icon } from "./Icon.jsx";
import { place } from "./PhoneTree.jsx";

const lunarDate = person => `${person.deathDay} tháng ${person.deathMonth} âm lịch`;

export function PersonPanel({ family, person, editing, onSelect, onTask, onSetRoot, onCompare }) {
  const spouses = family.spousesOf(person.id);
  const word = spouseWord(person);
  return (
    <>
      <h2>{person.name}</h2>
      <p className="soft">{place(family, person, family.generationOf(person.id))}</p>
      {person.alias && <p>{person.alias}</p>}
      {yearsText(person) && <p className="years">{yearsText(person)}</p>}
      {person.adopted && <p>Con nuôi</p>}
      {onSetRoot && <button className="button set-root" onClick={onSetRoot}>Xem cây từ người này</button>}
      {person.deathDay && <Anniversary person={person} />}
      {person.notes && <p className="notes">{person.notes}</p>}

      <h3>{word === "vợ" ? "Vợ" : "Chồng"}</h3>
      {spouses.map(spouse => (
        <div key={spouse.id} className="spouse">
          <div>
            <div className="spouse-name">{spouse.name}</div>
            <div className="soft">{spouseInfo(spouse)}</div>
          </div>
          {editing && (
            <div className="spouse-tools">
              <button className="link" aria-label={`Sửa ${spouse.name}`} onClick={() => onTask({ type: "edit", id: spouse.id })}>Sửa</button>
              <button className="link danger" aria-label={`Xóa ${spouse.name}`} onClick={() => onTask({ type: "delete", id: spouse.id })}>Xóa</button>
            </div>
          )}
        </div>
      ))}
      {!spouses.length && <p className="soft">Chưa ghi nhận.</p>}
      {editing && (
        <button className="add-button" onClick={() => onTask({ type: "spouse", id: person.id })}>
          <Icon name="add" />Thêm {word}
        </button>
      )}

      {family.childGroups(person).map(group => (
        <div key={group.title}>
          <h3>{group.title}</h3>
          <div className="chips">
            {group.children.map(child => <button key={child.id} onClick={() => onSelect(child.id)}>{child.name}</button>)}
          </div>
        </div>
      ))}

      <button className="button strong wide" onClick={onCompare}>So vai vế với người khác</button>
      {person.source && <p className="source">Nguồn: bản PDF, ô {person.source}</p>}
    </>
  );
}

function spouseInfo(spouse) {
  return [spouse.alias, yearsText(spouse), spouse.deathDay && `giỗ ${lunarDate(spouse)}`, spouse.notes].filter(Boolean).join(" · ")
    || "Chưa có thêm thông tin";
}

function Anniversary({ person }) {
  const date = nextAnniversary(person.deathDay, person.deathMonth);
  return (
    <div className="card">
      <p>Ngày giỗ</p>
      <p className="card-main">{lunarDate(person)}</p>
      <div className="card-row">
        <span>Dương lịch: {formatSolar(date)}</span>
        <a href={calendarLink(person.name, date)} target="_blank" rel="noopener noreferrer">Thêm vào lịch</a>
      </div>
    </div>
  );
}
