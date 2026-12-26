/** A small original duckling mark for the sidebar. */
export default function Duck({ size = 30 }) {
  return (
    <svg className="duck" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <ellipse cx="20" cy="33" rx="15" ry="4" fill="var(--accent)" opacity=".22" />
      <ellipse cx="19" cy="25" rx="12" ry="8.5" fill="var(--duck)" />
      <path d="M10 22 q-4 -3 -2 -7 q3 3 6 4z" fill="var(--duck)" />
      <circle cx="25" cy="15" r="7" fill="var(--duck)" />
      <path d="M31 15.5 q4.5 .5 4.5 2 q-2 1.6 -5 .6z" fill="var(--beak)" />
      <circle cx="27" cy="13.5" r="1.1" fill="var(--ink)" />
      <ellipse cx="24.5" cy="17.5" rx="1.8" ry="1" fill="var(--beak)" opacity=".35" />
      <path d="M14 24 q4 4 9 1" stroke="color-mix(in srgb, var(--ink) 25%, transparent)" strokeWidth="1.1" fill="none" strokeLinecap="round" />
    </svg>
  );
}
