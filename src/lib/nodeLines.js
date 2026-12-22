// Extra lines on a person's tile, chosen in the settings.
export function yearsText({ birthYear, deathYear }) {
  if (birthYear && deathYear) return `${birthYear} – ${deathYear}`;
  if (birthYear) return `sinh ${birthYear}`;
  return deathYear ? `mất ${deathYear}` : "";
}

export function nodeLines(person, { showAlias, showYears }) {
  return [showAlias && person.alias, showYears && yearsText(person)].filter(Boolean);
}
