import { useState } from "react";
import { findRelation } from "../lib/family.js";
import { generationClass } from "./generation.js";
import { PersonSearch } from "./PersonSearch.jsx";

export function ComparePanel({ family, person, onClose }) {
  const [otherId, setOtherId] = useState("");
  const other = family.get(otherId);
  const relation = other && findRelation(family, person.id, other.id);

  return (
    <>
      <div className="panel-top"><h2>So vai vế</h2><button className="link" onClick={onClose}>Đóng</button></div>
      <p className="compare-with">So {person.name} với {other ? <b>{other.name}</b> : "ai?"}</p>
      {/* Forms of address follow the family line, so people who married in are left out. */}
      <PersonSearch family={family} label="Tìm người để so" placeholder={other ? "Tìm người khác" : "Tìm tên, không cần dấu"}
        accept={result => result.id === result.treeId && result.id !== person.id} onPick={result => setOtherId(result.id)} />
      {relation && (
        <div aria-live="polite">
          <div className="card">
            <p>{person.name} là</p>
            <p className="relation-term">{relation.term}</p>
            <p>của {other.name}</p>
            <p className="reverse">{other.name} là <b>{findRelation(family, other.id, person.id).term}</b> của {person.name}</p>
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
