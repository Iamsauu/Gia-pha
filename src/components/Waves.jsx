export function Waves() {
  return (
    <svg className="waves" aria-hidden="true">
      <defs>
        <pattern id="wave" width="20" height="10" patternUnits="userSpaceOnUse">
          <circle cx="10" cy="11" r="9" /><circle cx="10" cy="11" r="6" /><circle cx="10" cy="11" r="3" />
        </pattern>
      </defs>
      <rect width="100%" height="10" fill="url(#wave)" />
    </svg>
  );
}
