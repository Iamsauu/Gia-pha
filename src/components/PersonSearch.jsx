import { useRef, useState } from "react";

const SHOWN = 8;

// A search field with suggestions, used in the header and to compare people.
// `accept` leaves people out of the suggestions.
export function PersonSearch({ family, label, placeholder, accept = () => true, onPick }) {
  const [query, setQuery] = useState("");
  const box = useRef(null);
  const results = family && query.trim() ? family.search(query).filter(accept) : null;

  function pick(result) {
    setQuery("");
    onPick(result);
  }

  // Up and down move between the field and the suggestions.
  function handleKey(event) {
    if (event.key === "Escape" && query) {
      event.preventDefault();
      setQuery("");
      box.current.querySelector("input").focus();
    }
    if (event.key === "Enter" && event.target.type === "search" && results?.length) {
      event.preventDefault();
      pick(results[0]);
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || !results) return;
    event.preventDefault();
    const stops = [...box.current.querySelectorAll("input, button")];
    stops[(stops.indexOf(document.activeElement) + step + stops.length) % stops.length].focus();
  }

  return (
    <div className="search" ref={box} onKeyDown={handleKey}
      onBlur={event => { if (!box.current.contains(event.relatedTarget)) setQuery(""); }}>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} autoComplete="off"
        aria-label={label} placeholder={placeholder} />
      {results && (
        <div className="search-results">
          {/* Keeps focus in the field while pressing, so Safari does not close the list first. */}
          {results.slice(0, SHOWN).map(result => (
            <button key={result.id} type="button" onMouseDown={event => event.preventDefault()} onClick={() => pick(result)}>
              {result.name}<small>{result.where}</small>
            </button>
          ))}
          {results.length > SHOWN && <p className="soft">Còn {results.length - SHOWN} người nữa. Gõ thêm để lọc.</p>}
          {!results.length && <p role="status">Không tìm thấy ai có tên này.</p>}
        </div>
      )}
    </div>
  );
}
