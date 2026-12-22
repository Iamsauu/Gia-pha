const PATHS = {
  back: "m15 5-7 7 7 7",
  less: "M5 12h14",
  add: "M12 5v14M5 12h14"
};

export function Icon({ name }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
  );
}
