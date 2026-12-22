import { useMemo, useState } from "react";
import { findRelation } from "../lib/family.js";
import { generationClass } from "./generation.js";

export function ComparePanel({ family, person, onClose }) {
  const [otherId, setOtherId] = useState("");
  const others = useMemo(() => family.members
    .filter(member => !member.spouseOf && member.id !== person.id)
    .map(member => ({ member, generation: family.generationOf(member.id) }))
    .sort((a, b) => a.generation - b.generation || a.member.name.localeCompare(b.member.name, "vi")), [family, person.id]);
  const other = family.get(otherId);
  const relation = other && findRelation(family, person.id, other.id);

  return (
    <>
      <div className="panel-top"><h2>So vai vế</h2><button className="link" onClick={onClose}>Đóng</button></div>
      <label className="field">
        So {person.name} với
        <select value={other ? otherId : ""} onChange={event => setOtherId(event.target.value)}>
          <option value="">Chọn một người</option>
          {others.map(({ member, generation }) => (
            <option key={member.id} value={member.id}>
              {member.name} · đời {generation}{member.parentId && `, con ${family.get(member.parentId).name}`}
            </option>
          ))}
        </select>
      </label>
      {relation && (
        <div aria-live="polite">
          <div className="card">
            <p>{person.name} là</p>
            <p className="relation-term">{relation.term}</p>
            <p>của {other.name}</p>
          </div>
          <p className="shared soft">Tổ tiên chung gần nhất</p>
          <p className="shared shared-name">{relation.ancestor.name}</p>
          <div className="descent">
            <Line people={relation.firstLine} family={family} />
            <Line people={relation.secondLine} family={family} />
          </div>
        </div>
      )}
    </>
  );
}

function Line({ people, family }) {
  return (
    <ol>
      {people.map((member, index) => (
        <li key={member.id} className={index === people.length - 1 ? "selected" : generationClass(family.generationOf(member.id))}>
          {member.name}
        </li>
      ))}
    </ol>
  );
}
