/**
 * Hero scene: a machine pours out one long red ribbon. Each frame on the
 * ribbon is one step of the product, and each frame is a link to that part
 * of the page. Original artwork, pure SVG + CSS.
 */

type P = [number, number];
type Seg = [P, P, P, P];

const SEG1: Seg = [[410, 174], [410, 300], [300, 330], [290, 470]];
const SEG2: Seg = [[290, 470], [280, 610], [380, 640], [365, 820]];
const RIBBON = `M ${SEG1[0].join(" ")} C ${SEG1[1].join(" ")}, ${SEG1[2].join(" ")}, ${SEG1[3].join(" ")} S ${SEG2[2].join(" ")}, ${SEG2[3].join(" ")}`;

function at(seg: Seg, t: number) {
  const u = 1 - t;
  const f = (i: 0 | 1) => u * u * u * seg[0][i] + 3 * u * u * t * seg[1][i] + 3 * u * t * t * seg[2][i] + t * t * t * seg[3][i];
  const d = (i: 0 | 1) => 3 * u * u * (seg[1][i] - seg[0][i]) + 6 * u * t * (seg[2][i] - seg[1][i]) + 3 * t * t * (seg[3][i] - seg[2][i]);
  const r = (Math.atan2(d(1), d(0)) * 180) / Math.PI - 90;
  return { x: Math.round(f(0) * 10) / 10, y: Math.round(f(1) * 10) / 10, r: Math.round(r * 10) / 10 };
}

function Icon({ kind }: { kind: "wallet" | "price" | "pick" | "prove" }) {
  if (kind === "wallet")
    return (
      <g className="fi">
        <rect x="-26" y="-18" width="52" height="36" rx="6" />
        <path d="M-26 -8 H26" />
        <rect x="8" y="-2" width="18" height="12" rx="3" />
        <circle cx="15" cy="4" r="2" className="fi-fill" />
      </g>
    );
  if (kind === "price")
    return (
      <g className="fi">
        <circle cx="-6" cy="0" r="19" />
        <path d="M-13 9 V-9 L1 9 V-9 M-17 -2 H5 M-17 3 H5" />
        <path d="M14 -20 l14 4 -6 16 -12 -6 z" />
        <circle cx="21" cy="-12" r="2" className="fi-fill" />
      </g>
    );
  if (kind === "pick")
    return (
      <g className="fi">
        <rect x="-24" y="-20" width="12" height="12" rx="2" />
        <path d="M-22 -14 l3 3 6 -7" />
        <path d="M-6 -14 H24" />
        <rect x="-24" y="-4" width="12" height="12" rx="2" />
        <path d="M-22 2 l3 3 6 -7" />
        <path d="M-6 2 H24" />
        <rect x="-24" y="12" width="12" height="12" rx="2" />
        <path d="M-6 18 H16" />
      </g>
    );
  return (
    <g className="fi">
      <path d="M-20 -22 H10 L22 -10 V22 H-20 Z" />
      <path d="M10 -22 V-10 H22" />
      <path d="M-12 -8 H4 M-12 0 H12" />
      <circle cx="6" cy="12" r="9" />
      <path d="M2 12 l3 3 5 -6" />
    </g>
  );
}

const FRAMES = [
  { ...at(SEG1, 0.34), n: "01", word: "Paste", sub: "your wallet address", kind: "wallet" as const, href: "#make" },
  { ...at(SEG1, 0.84), n: "02", word: "Price", sub: "with CoinGecko data", kind: "price" as const, href: "#prices" },
  { ...at(SEG2, 0.32), n: "03", word: "Pick", sub: "what was income", kind: "pick" as const, href: "#how" },
  { ...at(SEG2, 0.74), n: "04", word: "Prove", sub: "hand it over", kind: "prove" as const, href: "#hand" },
];

export function HeroArt() {
  return (
    <div className="hero-art">
      <svg viewBox="130 40 480 760" role="group" aria-label="A machine pours out a long red ribbon. Its four frames are the four steps: paste, price, pick, prove.">
        <defs>
          <linearGradient id="ribbon-shade" gradientUnits="userSpaceOnUse" x1="0" y1="178" x2="0" y2="226">
            <stop offset="0" stopColor="#161616" stopOpacity="0.5" />
            <stop offset="1" stopColor="#161616" stopOpacity="0" />
          </linearGradient>
        </defs>

        <ellipse cx="432" cy="212" rx="176" ry="20" className="art-shadow" />

        {/* The machine. Its front faces us, so the ribbon can leave through a slot as wide as itself. */}
        <g className="machine" aria-hidden="true">
          <polygon points="280,96 540,96 584,60 324,60" className="m-top" />
          <polygon points="540,96 584,60 584,166 540,202" className="m-right" />
          <rect x="280" y="96" width="260" height="106" className="m-left" />
          <polygon points="352,86 470,86 496,68 378,68" className="m-screen" />
          <rect x="296" y="112" width="20" height="12" rx="2" className="m-key red" />
          <rect x="322" y="112" width="20" height="12" rx="2" className="m-key" />
          <rect x="348" y="112" width="20" height="12" rx="2" className="m-key" />
          <text x="524" y="123" className="m-label" textAnchor="end">
            PROSODOS P-1
          </text>
          <circle cx="386" cy="118" r="4.5" className="m-led" />
          <rect x="292" y="160" width="236" height="24" rx="8" className="m-slot" />
        </g>

        <g className="ribbon">
          <path d={RIBBON} className="ribbon-edge" pathLength={1} />
          <path d={RIBBON} className="ribbon-body" pathLength={1} />
          <path d={RIBBON} className="ribbon-holes left" pathLength={1} />
          <path d={RIBBON} className="ribbon-holes right" pathLength={1} />
          <path d="M410 178 V226" className="ribbon-shade" />
          {FRAMES.map((f, i) => (
            <a key={f.n} href={f.href} className="frame" style={{ animationDelay: `${1 + i * 0.3}s` }} aria-label={`Step ${i + 1}: ${f.word}, ${f.sub}`}>
              <g transform={`translate(${f.x} ${f.y}) rotate(${f.r})`}>
                <rect x="-88" y="-50" width="176" height="100" rx="4" className="frame-bg" />
                <g transform="translate(-50 2)">
                  <Icon kind={f.kind} />
                </g>
                <text x="-14" y="-22" className="frame-n">
                  {f.n}
                </text>
                <text x="-14" y="12" className="frame-word">
                  {f.word}
                </text>
                <text x="-14" y="30" className="frame-sub">
                  {f.sub}
                </text>
              </g>
            </a>
          ))}
        </g>

        {/* the upper lip of the slot sits over the ribbon, so the ribbon reads as coming from inside */}
        <path d="M292 172 V168 a8 8 0 0 1 8 -8 H520 a8 8 0 0 1 8 8 V172 Z" className="m-slot" aria-hidden="true" />
        <rect x="280" y="150" width="260" height="10" className="m-lip" aria-hidden="true" />
      </svg>
    </div>
  );
}
