/**
 * Hero scene: a machine pours out one long red ribbon. Each frame on the
 * ribbon is one step of the product, and each frame is a link to that part
 * of the page. Original artwork, pure SVG + CSS.
 */

type P = [number, number];
type Seg = [P, P, P, P];

const SEG1: Seg = [[410, 176], [410, 300], [300, 330], [290, 470]];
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
        <ellipse cx="460" cy="236" rx="160" ry="28" className="art-shadow" />

        <g className="machine" transform="translate(110 4)" aria-hidden="true">
          <polygon points="240,120 350,76 460,120 350,164" className="m-top" />
          <polygon points="240,120 350,164 350,232 240,188" className="m-left" />
          <polygon points="350,164 460,120 460,188 350,232" className="m-right" />
          <polygon points="322,100 372,80 410,95 360,115" className="m-screen" />
          <polygon points="300,124 316,118 328,123 312,129" className="m-key" />
          <polygon points="324,133 340,127 352,132 336,138" className="m-key" />
          <polygon points="278,115 294,109 306,114 290,120" className="m-key red" />
          <circle cx="436" cy="141" r="5" className="m-led" />
          <text x="418" y="181" className="m-label" transform="rotate(-21.8 418 181)">
            P-1
          </text>
        </g>

        <g className="ribbon">
          <path d={RIBBON} className="ribbon-edge" pathLength={1} />
          <path d={RIBBON} className="ribbon-body" pathLength={1} />
          <path d={RIBBON} className="ribbon-holes left" pathLength={1} />
          <path d={RIBBON} className="ribbon-holes right" pathLength={1} />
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

        <polygon points="362,144 458,182 458,191 362,153" className="m-slot" aria-hidden="true" />
      </svg>
    </div>
  );
}
