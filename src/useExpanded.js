import { useState } from "react";

// Whose children are shown on the tree. The way to the selected person is
// always open; everyone else stays as they were left.
export function useExpanded(family, selectedId) {
  const [chosen, setChosen] = useState({}); // Person ID to true or false.
  const path = family && selectedId ? family.pathTo(selectedId).map(person => person.id) : [];
  const above = new Set(path.slice(0, -1));
  const isOpen = id => above.has(id) || (chosen[id] ?? id === selectedId);
  const all = (ids, value) => Object.fromEntries(ids.map(id => [id, value]));

  return {
    isOpen,
    set: (id, open) => setChosen({ ...chosen, [id]: open }),
    // Opens the way to someone, and keeps open what was open until now.
    openTo: id => setChosen({
      ...chosen, ...all(path.filter(isOpen), true), ...all(family.pathTo(id).map(person => person.id), true)
    }),
    openAll: () => setChosen(all(family.members.map(person => person.id), true)),
    closeOthers: () => setChosen({})
  };
}
