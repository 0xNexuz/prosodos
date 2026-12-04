/**
 * The Prosodos mark: a till receipt with a torn edge, a P printed on it, and a
 * red seal. The same drawing is used for the browser tab icon (src/app/icon.svg).
 */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logo">
      <rect width="64" height="64" rx="14" fill="var(--ink)" />
      <path d="M17 13h30a4 4 0 0 1 4 4v33l-5.67 5-5.67-5-5.66 5-5.67-5-5.66 5L17 50V17a4 4 0 0 1 0-4z" fill="var(--sheet)" />
      <path d="M26 44V21h8.6a7.3 7.3 0 0 1 0 14.6H26" fill="none" stroke="var(--ink)" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="45" cy="42" r="4.2" fill="var(--red)" />
    </svg>
  );
}
