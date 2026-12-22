const PATHS = {
  next: "m9 5 7 7-7 7",
  back: "m15 5-7 7 7 7",
  add: "M12 5v14M5 12h14"
};

export function Icon({ name }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
  );
}
