/**
 * Hero illustration: a small machine prints a paper tape of payments, and the
 * tape ends in a total. It is the whole product in one picture.
 * Pure SVG and CSS. The figures are a specimen and are labelled so.
 */

type P = [number, number];

const SEG1: [P, P, P, P] = [[300, 172], [300, 270], [215, 300], [225, 410]];
const SEG2: [P, P, P, P] = [[225, 410], [235, 520], [330, 540], [315, 680]];
const TAPE = `M ${SEG1[0].join(" ")} C ${SEG1[1].join(" ")}, ${SEG1[2].join(" ")}, ${SEG1[3].join(" ")} S ${SEG2[2].join(" ")}, ${SEG2[3].join(" ")}`;

function at(seg: [P, P, P, P], t: number) {
  const u = 1 - t;
  const f = (i: 0 | 1) => u * u * u * seg[0][i] + 3 * u * u * t * seg[1][i] + 3 * u * t * t * seg[2][i] + t * t * t * seg[3][i];
  const d = (i: 0 | 1) => 3 * u * u * (seg[1][i] - seg[0][i]) + 6 * u * t * (seg[2][i] - seg[1][i]) + 3 * t * t * (seg[3][i] - seg[2][i]);
  const angle = (Math.atan2(d(1), d(0)) * 180) / Math.PI - 90;
  return { x: Math.round(f(0) * 10) / 10, y: Math.round(f(1) * 10) / 10, r: Math.round(angle * 10) / 10 };
}

const ROWS = [
  { ...at(SEG1, 0.36), top: "+1,200 USDC", sub: "3 Jun · ₦1,800,000" },
  { ...at(SEG1, 0.68), top: "+2.5 SOL", sub: "19 Jun · ₦532,500" },
  { ...at(SEG1, 0.97), top: "+6,000 BUILD", sub: "21 Jul · ₦720,000" },
  { ...at(SEG2, 0.33), top: "+1,350 USDC", sub: "2 Sept · ₦2,025,000" },
];
const TOTAL = at(SEG2, 0.74);

export function HeroArt() {
  return (
    <figure className="hero-art">
      <svg viewBox="60 40 440 660" role="img" aria-labelledby="hero-art-title">
        <title id="hero-art-title">A small machine prints a paper tape listing payments received, each one ticked, ending in a total.</title>

        {/* ground shadow */}
        <ellipse cx="350" cy="232" rx="150" ry="26" className="art-shadow" />

        {/* machine */}
        <g className="machine">
          <polygon points="240,120 350,76 460,120 350,164" className="m-top" />
          <polygon points="240,120 350,164 350,232 240,188" className="m-left" />
          <polygon points="350,164 460,120 460,188 350,232" className="m-right" />
          {/* screen and keys on the lid */}
          <polygon points="322,100 372,80 410,95 360,115" className="m-screen" />
          <polygon points="300,124 316,118 328,123 312,129" className="m-key" />
          <polygon points="324,133 340,127 352,132 336,138" className="m-key" />
          <polygon points="278,115 294,109 306,114 290,120" className="m-key red" />
          <circle cx="436" cy="141" r="5" className="m-led" />
          <text x="384" y="194" className="m-label" transform="rotate(-21.8 384 194)">
            PROSODOS
          </text>
        </g>

        {/* tape */}
        <g className="tape">
          <path d={TAPE} className="tape-edge" pathLength={1} />
          <path d={TAPE} className="tape-paper" pathLength={1} />
          {ROWS.map((row, i) => (
            <g key={row.top} className="tape-row" style={{ animationDelay: `${0.9 + i * 0.28}s` }} transform={`translate(${row.x} ${row.y}) rotate(${row.r})`}>
              <text x="-62" y="-3" className="tape-top">
                {row.top}
              </text>
              <text x="-62" y="11" className="tape-sub">
                {row.sub}
              </text>
              <circle cx="52" cy="2" r="11" className="tick-ring" />
              <path d="M46 2 l4.5 4.5 l8 -9" className="tick" />
            </g>
          ))}
          <g className="tape-row tape-total" style={{ animationDelay: "2.1s" }} transform={`translate(${TOTAL.x} ${TOTAL.y}) rotate(${TOTAL.r})`}>
            <line x1="-64" y1="-22" x2="64" y2="-22" className="tape-rule" />
            <text x="-62" y="-6" className="tape-sub">
              INCOME RECEIVED
            </text>
            <text x="-62" y="16" className="tape-sum">
              ₦14,119,500
            </text>
          </g>
        </g>

        {/* slot lip hides the start of the tape so it appears to come out of the machine */}
        <polygon points="252,140 348,178 348,186 252,148" className="m-slot" />
      </svg>
      <figcaption>Specimen. Figures invented.</figcaption>
    </figure>
  );
}
