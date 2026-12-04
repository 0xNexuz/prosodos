/**
 * Tally: Prosodos's own mascot, a little till receipt.
 * "lost" holds its head among question marks; "sure" holds up a stamped page.
 */
export function Tally({ mood, className = "" }: { mood: "lost" | "sure"; className?: string }) {
  return (
    <svg viewBox="0 0 160 170" className={`tally ${mood} ${className}`} aria-hidden="true">
      <ellipse cx="80" cy="160" rx="46" ry="7" className="tally-shadow" />
      <g className="tally-body">
        <path d="M42 44 Q42 20 80 20 Q118 20 118 44 V136 l-9.5 10 -9.5 -10 -9.5 10 -9.5 -10 -9.5 10 -9.5 -10 -9.5 10 -9.5 -10 Z" className="tally-paper" />
        <path d="M58 98 H102 M58 110 H94 M58 122 H86" className="tally-print" />
        <circle cx="66" cy="60" r="11" className="tally-eye" />
        <circle cx="94" cy="60" r="11" className="tally-eye" />
        {mood === "lost" ? (
          <>
            <circle cx="63" cy="56" r="4" className="tally-pupil" />
            <circle cx="98" cy="63" r="4" className="tally-pupil" />
            <path d="M70 82 q5 -5 10 0 t10 0" className="tally-mouth" />
            <path d="M42 84 Q14 62 46 34" className="tally-arm" />
            <path d="M118 84 Q146 62 114 34" className="tally-arm" />
            <path d="M126 22 q4 8 0 12 q-4 -4 0 -12" className="tally-drop" />
          </>
        ) : (
          <>
            <circle cx="67" cy="60" r="4" className="tally-pupil" />
            <circle cx="95" cy="60" r="4" className="tally-pupil" />
            <path d="M68 80 q12 12 24 0" className="tally-mouth" />
            <path d="M42 92 Q24 100 30 116" className="tally-arm" />
            <path d="M118 88 Q140 78 136 54" className="tally-arm" />
            <g transform="rotate(12 136 40)">
              <rect x="120" y="14" width="32" height="42" rx="2" className="tally-page" />
              <path d="M126 24 H146 M126 31 H142" className="tally-print" />
              <circle cx="139" cy="44" r="7" className="tally-seal" />
              <path d="M135.5 44 l2.5 2.5 4.5 -5" className="tally-seal-tick" />
            </g>
          </>
        )}
      </g>
    </svg>
  );
}
