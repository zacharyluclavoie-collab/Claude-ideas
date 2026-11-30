import { BarShape, useSvgId } from "./GlowBar";

type SceneProps = { className?: string; title: string };

function Svg({ className, title, children, viewBox = "0 0 800 800" }: SceneProps & { children: React.ReactNode; viewBox?: string }) {
  return (
    <svg viewBox={viewBox} preserveAspectRatio="xMidYMid slice" className={className} role="img">
      <title>{title}</title>
      {children}
    </svg>
  );
}

/* ------------------------------------------------------------------------ */
/* Staircase: front view, a GlowBar under each tread lights the riser below. */
/* ------------------------------------------------------------------------ */

export function StairScene({ className, title, animate = false, lit = true }: SceneProps & { animate?: boolean; lit?: boolean }) {
  const id = useSvgId("stair");
  const steps = 8;
  const s = 0.86;
  const cx = 400;
  let yb = 820;
  const items: { i: number; yb: number; yt: number; yTread: number; wb: number; wt: number; wTread: number }[] = [];
  for (let i = 0; i < steps; i++) {
    const k = Math.pow(s, i);
    const rh = 96 * k;
    const td = 30 * k;
    const wb = 380 * k;
    const wt = 380 * k * 0.985;
    const wTread = 380 * Math.pow(s, i + 1);
    items.push({ i, yb, yt: yb - rh, yTread: yb - rh - td, wb, wt, wTread });
    yb = yb - rh - td;
  }
  const lightClass = animate ? "ng-stair-light" : "";
  return (
    <Svg className={className} title={title}>
      <defs>
        <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b0c0e" />
          <stop offset="1" stopColor="#16171b" />
        </linearGradient>
        <linearGradient id={`${id}-riser`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe2a6" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#d9a65a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#3a2c1a" stopOpacity="0.15" />
        </linearGradient>
        <linearGradient id={`${id}-tread`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a2b30" />
          <stop offset="1" stopColor="#34353b" />
        </linearGradient>
        <radialGradient id={`${id}-amb`} cx="50%" cy="70%" r="60%">
          <stop offset="0" stopColor="#ffd78a" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffd78a" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}-glow`} x="-10%" y="-200%" width="120%" height="500%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      <rect width="800" height="800" fill={`url(#${id}-wall)`} />
      {/* side walls */}
      <polygon points={`0,0 ${cx - 380 * Math.pow(s, steps)},${yb} ${cx - 380},820 0,820`} fill="#0e0f12" />
      <polygon points={`800,0 ${cx + 380 * Math.pow(s, steps)},${yb} ${cx + 380},820 800,820`} fill="#0d0e11" />
      <rect width="800" height="800" fill={`url(#${id}-amb)`} className={animate ? "ng-stair-amb" : ""} opacity={lit ? 1 : 0} />
      {items.map((st) => (
        <g key={st.i}>
          {/* riser (dark base) */}
          <polygon
            points={`${cx - st.wb},${st.yb} ${cx + st.wb},${st.yb} ${cx + st.wt},${st.yt} ${cx - st.wt},${st.yt}`}
            fill="#141519"
          />
          {/* riser light wash */}
          <polygon
            points={`${cx - st.wb},${st.yb} ${cx + st.wb},${st.yb} ${cx + st.wt},${st.yt} ${cx - st.wt},${st.yt}`}
            fill={`url(#${id}-riser)`}
            className={lightClass}
            style={animate ? { animationDelay: `${0.5 + st.i * 0.16}s` } : undefined}
            opacity={lit ? 1 : 0}
          />
          {/* tread */}
          <polygon
            points={`${cx - st.wt},${st.yt} ${cx + st.wt},${st.yt} ${cx + st.wTread},${st.yTread} ${cx - st.wTread},${st.yTread}`}
            fill={`url(#${id}-tread)`}
          />
          {/* nosing edge */}
          <rect x={cx - st.wt} y={st.yt - 2} width={st.wt * 2} height={3} fill="#4a4c53" opacity="0.6" />
          {/* light strip under nosing */}
          <g className={lightClass} style={animate ? { animationDelay: `${0.5 + st.i * 0.16}s` } : undefined} opacity={lit ? 1 : 0}>
            <rect
              x={cx - st.wt * 0.82}
              y={st.yt}
              width={st.wt * 1.64}
              height={Math.max(4, 9 * Math.pow(s, st.i))}
              rx="3"
              fill="#ffd78a"
              filter={`url(#${id}-glow)`}
            />
            <rect x={cx - st.wt * 0.8} y={st.yt + 1} width={st.wt * 1.6} height={Math.max(2, 4 * Math.pow(s, st.i))} rx="2" fill="#fff6e0" />
          </g>
        </g>
      ))}
    </Svg>
  );
}

/* ------------------------------------------------------------------------ */
/* Cabinet interior, used for the before/after comparison.                   */
/* ------------------------------------------------------------------------ */

export function CabinetScene({ className, title, lit }: SceneProps & { lit: boolean }) {
  const id = useSvgId("cab");
  return (
    <Svg className={className} title={title}>
      <defs>
        <linearGradient id={`${id}-back`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lit ? "#f4e6cc" : "#15161a"} />
          <stop offset="1" stopColor={lit ? "#cdbb9c" : "#0f1013"} />
        </linearGradient>
        <linearGradient id={`${id}-cone`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe7b5" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffd78a" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-shelf`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lit ? "#efe7da" : "#1d1e22"} />
          <stop offset="1" stopColor={lit ? "#bfb19a" : "#141518"} />
        </linearGradient>
      </defs>
      {/* surrounding wall / cabinet doors */}
      <rect width="800" height="800" fill={lit ? "#2b2a29" : "#0b0c0e"} />
      <rect x="40" y="40" width="720" height="720" rx="10" fill={lit ? "#3a3835" : "#111215"} />
      {/* interior */}
      <rect x="80" y="80" width="640" height="640" rx="4" fill={`url(#${id}-back)`} />
      {/* side shading */}
      <rect x="80" y="80" width="40" height="640" fill="#000" opacity={lit ? 0.12 : 0.3} />
      <rect x="680" y="80" width="40" height="640" fill="#000" opacity={lit ? 0.12 : 0.3} />
      {lit && <polygon points="150,118 650,118 720,720 80,720" fill={`url(#${id}-cone)`} opacity="0.55" />}
      {/* shelves */}
      {[330, 540].map((y) => (
        <g key={y}>
          <rect x="80" y={y} width="640" height="18" fill={`url(#${id}-shelf)`} />
          <rect x="80" y={y + 18} width="640" height="10" fill="#000" opacity={lit ? 0.14 : 0.35} />
        </g>
      ))}
      {/* top shelf items: jars */}
      {[
        { x: 150, w: 70, h: 150, c: "#c98f4a" },
        { x: 240, w: 70, h: 120, c: "#8c6a3c" },
        { x: 330, w: 70, h: 165, c: "#d6b07a" },
      ].map((j) => (
        <g key={j.x} opacity={lit ? 1 : 0.35}>
          <rect x={j.x} y={330 - j.h} width={j.w} height={j.h} rx="12" fill={lit ? "#f3eee6" : "#1a1b1f"} opacity="0.85" />
          <rect x={j.x + 6} y={330 - j.h * 0.7} width={j.w - 12} height={j.h * 0.7 - 6} rx="8" fill={lit ? j.c : "#16171a"} />
          <rect x={j.x - 2} y={330 - j.h - 14} width={j.w + 4} height="18" rx="5" fill={lit ? "#6f6a63" : "#18191c"} />
          {lit && <rect x={j.x + 10} y={330 - j.h + 10} width="8" height={j.h * 0.6} rx="4" fill="#fff" opacity="0.45" />}
        </g>
      ))}
      {/* top shelf: stacked bowls */}
      <g opacity={lit ? 1 : 0.35}>
        {[0, 1, 2].map((k) => (
          <path key={k} d={`M ${470 - k * 4} ${330 - k * 26} q 90 ${50} 180 0 z`} transform={`translate(0 ${-6})`} fill={lit ? ["#ece7df", "#dcd4c8", "#f6f2ec"][k] : "#1b1c20"} />
        ))}
      </g>
      {/* middle shelf: plates + mugs */}
      <g opacity={lit ? 1 : 0.35}>
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <rect key={k} x="140" y={520 - k * 12} width="230" height="10" rx="5" fill={lit ? (k % 2 ? "#e6e0d6" : "#f5f1ea") : "#1a1b1f"} />
        ))}
        {[430, 540].map((x) => (
          <g key={x}>
            <rect x={x} y="440" width="80" height="100" rx="14" fill={lit ? "#2f4b5c" : "#17181b"} />
            <path d={`M ${x + 80} 465 q 34 0 34 30 q 0 30 -34 30`} fill="none" stroke={lit ? "#2f4b5c" : "#17181b"} strokeWidth="12" />
            {lit && <rect x={x + 12} y="452" width="8" height="70" rx="4" fill="#fff" opacity="0.25" />}
          </g>
        ))}
      </g>
      {/* bottom: containers */}
      <g opacity={lit ? 1 : 0.35}>
        <rect x="150" y="600" width="200" height="120" rx="10" fill={lit ? "#e4dccf" : "#18191c"} />
        <rect x="380" y="620" width="140" height="100" rx="10" fill={lit ? "#9aa3a0" : "#16171a"} />
        <rect x="550" y="580" width="90" height="140" rx="12" fill={lit ? "#d39c58" : "#17181b"} />
      </g>
      {/* the GlowBar under the cabinet top */}
      <BarShape x={230} y={92} width={340} on={lit} />
      {!lit && <rect width="800" height="800" fill="#000" opacity="0.35" />}
    </Svg>
  );
}

/* ------------------------------------------------------------------------ */
/* Studio product render.                                                    */
/* ------------------------------------------------------------------------ */

export function StudioScene({ className, title, dark = false }: SceneProps & { dark?: boolean }) {
  const id = useSvgId("studio");
  return (
    <Svg className={className} title={title}>
      <defs>
        <radialGradient id={`${id}-bg`} cx="50%" cy="45%" r="75%">
          <stop offset="0" stopColor={dark ? "#24252b" : "#ffffff"} />
          <stop offset="1" stopColor={dark ? "#0d0e10" : "#e9ebef"} />
        </radialGradient>
        <radialGradient id={`${id}-halo`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffd78a" stopOpacity={dark ? 0.45 : 0.35} />
          <stop offset="1" stopColor="#ffd78a" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}-sh`} x="-20%" y="-200%" width="140%" height="500%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>
      <rect width="800" height="800" fill={`url(#${id}-bg)`} />
      <ellipse cx="400" cy="470" rx="330" ry="110" fill={`url(#${id}-halo)`} />
      <ellipse cx="400" cy="472" rx="290" ry="14" fill="#101114" opacity={dark ? 0.6 : 0.18} filter={`url(#${id}-sh)`} />
      <BarShape x={100} y={360} width={600} on port />
    </Svg>
  );
}

/* ------------------------------------------------------------------------ */
/* Magnetic attachment demo.                                                 */
/* ------------------------------------------------------------------------ */

export function MagnetScene({ className, title }: SceneProps) {
  const id = useSvgId("mag");
  return (
    <Svg className={className} title={title}>
      <defs>
        <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7f8fa" />
          <stop offset="1" stopColor="#e3e5ea" />
        </linearGradient>
        <linearGradient id={`${id}-plate`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d3d6dc" />
          <stop offset="1" stopColor="#9a9ea8" />
        </linearGradient>
        <marker id={`${id}-arrow`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#e9a23b" />
        </marker>
      </defs>
      <rect width="800" height="800" fill={`url(#${id}-wall)`} />
      {/* mounting strip on the surface */}
      <rect x="140" y="290" width="520" height="34" rx="17" fill={`url(#${id}-plate)`} />
      <rect x="160" y="298" width="480" height="6" rx="3" fill="#fff" opacity="0.6" />
      {/* field lines */}
      {[0, 1, 2].map((k) => (
        <path
          key={k}
          d={`M ${220 + k * 180} 335 C ${200 + k * 180} 380, ${260 + k * 180} 400, ${240 + k * 180} 440`}
          fill="none"
          stroke="#e9a23b"
          strokeWidth="3"
          strokeDasharray="6 9"
          opacity="0.75"
        />
      ))}
      <path d="M 400 520 L 400 360" stroke="#e9a23b" strokeWidth="5" strokeLinecap="round" markerEnd={`url(#${id}-arrow)`} />
      {/* the bar, offset from the strip to show attachment */}
      <g>
        <ellipse cx="400" cy="560" rx="270" ry="12" fill="#101114" opacity="0.1" />
        <BarShape x={110} y={470} width={580} on={false} />
      </g>
    </Svg>
  );
}

/* ------------------------------------------------------------------------ */
/* USB-C charging demo.                                                      */
/* ------------------------------------------------------------------------ */

export function ChargeScene({ className, title }: SceneProps) {
  const id = useSvgId("chg");
  return (
    <Svg className={className} title={title}>
      <defs>
        <radialGradient id={`${id}-bg`} cx="40%" cy="40%" r="80%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e6e8ec" />
        </radialGradient>
        <linearGradient id={`${id}-plug`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4f5f7" />
          <stop offset="1" stopColor="#b9bdc5" />
        </linearGradient>
      </defs>
      <rect width="800" height="800" fill={`url(#${id}-bg)`} />
      <ellipse cx="350" cy="452" rx="300" ry="10" fill="#101114" opacity="0.12" />
      <BarShape x={40} y={370} width={600} on={false} port />
      {/* cable */}
      <path d="M 700 405 C 760 405, 770 520, 720 600 S 640 760, 760 820" fill="none" stroke="#101114" strokeWidth="16" strokeLinecap="round" />
      {/* plug */}
      <rect x="652" y="388" width="62" height="34" rx="9" fill="#1d1e22" />
      <rect x="638" y="396" width="20" height="18" rx="4" fill={`url(#${id}-plug)`} />
      <rect x="680" y="394" width="26" height="4" rx="2" fill="#fff" opacity="0.2" />
      {/* USB-C label */}
      <g transform="translate(560 250)">
        <rect width="150" height="52" rx="26" fill="#101114" />
        <text x="75" y="33" textAnchor="middle" fontSize="22" fontWeight="600" fill="#ffd78a" fontFamily="ui-sans-serif, system-ui">
          USB-C
        </text>
      </g>
    </Svg>
  );
}

/* ------------------------------------------------------------------------ */
/* Motion sensor demo.                                                       */
/* ------------------------------------------------------------------------ */

export function SensorScene({ className, title }: SceneProps) {
  const id = useSvgId("sns");
  const sx = 620;
  const sy = 266;
  return (
    <Svg className={className} title={title}>
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#15161a" />
          <stop offset="1" stopColor="#0c0d0f" />
        </linearGradient>
        <linearGradient id={`${id}-cone`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd78a" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffd78a" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="800" height="800" fill={`url(#${id}-bg)`} />
      <polygon points="170,290 650,290 800,800 20,800" fill={`url(#${id}-cone)`} />
      <BarShape x={150} y={230} width={500} on />
      {[0, 0.8, 1.6].map((d) => (
        <circle
          key={d}
          cx={sx}
          cy={sy}
          r="40"
          fill="none"
          stroke="#ffd78a"
          strokeWidth="2"
          className="anim-ping"
          style={{ animationDelay: `${d}s` }}
        />
      ))}
      {/* walking figure */}
      <g transform="translate(470 470)" fill="#2b2d33">
        <circle cx="40" cy="0" r="30" />
        <rect x="10" y="40" width="60" height="140" rx="30" />
        <rect x="14" y="160" width="22" height="150" rx="11" transform="rotate(10 25 160)" />
        <rect x="44" y="160" width="22" height="150" rx="11" transform="rotate(-14 55 160)" />
        <rect x="-8" y="60" width="20" height="110" rx="10" transform="rotate(18 2 60)" />
        <rect x="66" y="60" width="20" height="110" rx="10" transform="rotate(-22 76 60)" />
      </g>
    </Svg>
  );
}

/* ------------------------------------------------------------------------ */
/* Closet / wardrobe.                                                        */
/* ------------------------------------------------------------------------ */

export function ClosetScene({ className, title }: SceneProps) {
  const id = useSvgId("cls");
  const garments = [
    { x: 150, w: 90, h: 300, c: "#3b4a57" },
    { x: 250, w: 80, h: 360, c: "#c8b79c" },
    { x: 340, w: 95, h: 280, c: "#6b4f3a" },
    { x: 445, w: 85, h: 340, c: "#e6e1d8" },
    { x: 540, w: 100, h: 300, c: "#2c2f36" },
  ];
  return (
    <Svg className={className} title={title}>
      <defs>
        <linearGradient id={`${id}-back`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#efe2c8" />
          <stop offset="1" stopColor="#a8987d" />
        </linearGradient>
        <linearGradient id={`${id}-cone`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff0cf" stopOpacity="0.8" />
          <stop offset="1" stopColor="#ffd78a" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="800" height="800" fill="#1a1a1c" />
      <rect x="70" y="60" width="660" height="740" fill={`url(#${id}-back)`} />
      <polygon points="180,160 620,160 730,800 70,800" fill={`url(#${id}-cone)`} opacity="0.5" />
      <rect x="70" y="120" width="660" height="20" fill="#d8ccb6" />
      <BarShape x={220} y={142} width={360} on />
      <rect x="100" y="230" width="600" height="8" rx="4" fill="#8d919b" />
      {garments.map((g) => (
        <g key={g.x}>
          <path d={`M ${g.x + g.w / 2} 234 l 0 18`} stroke="#6b6e75" strokeWidth="4" />
          <path d={`M ${g.x + 4} 280 q ${g.w / 2 - 4} -34 ${g.w - 8} 0`} stroke="#6b6e75" strokeWidth="4" fill="none" />
          <rect x={g.x} y={276} width={g.w} height={g.h} rx="18" fill={g.c} />
          <rect x={g.x + 10} y={290} width="10" height={g.h - 40} rx="5" fill="#fff" opacity="0.14" />
        </g>
      ))}
      <rect x="70" y="60" width="40" height="740" fill="#000" opacity="0.16" />
      <rect x="690" y="60" width="40" height="740" fill="#000" opacity="0.16" />
    </Svg>
  );
}

/* ------------------------------------------------------------------------ */
/* Hallway at night.                                                         */
/* ------------------------------------------------------------------------ */

export function HallwayScene({ className, title }: SceneProps) {
  const id = useSvgId("hall");
  return (
    <Svg className={className} title={title}>
      <defs>
        <linearGradient id={`${id}-floor`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a241c" />
          <stop offset="1" stopColor="#141210" />
        </linearGradient>
        <radialGradient id={`${id}-wash`} cx="50%" cy="0%" r="70%">
          <stop offset="0" stopColor="#ffd78a" stopOpacity="0.6" />
          <stop offset="1" stopColor="#ffd78a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="800" height="800" fill="#0f1012" />
      {/* perspective corridor */}
      <polygon points="0,0 300,260 300,520 0,800" fill="#17181c" />
      <polygon points="800,0 500,260 500,520 800,800" fill="#141519" />
      <polygon points="0,800 300,520 500,520 800,800" fill={`url(#${id}-floor)`} />
      <rect x="300" y="260" width="200" height="260" fill="#0b0b0d" />
      {/* bars along the left wall at skirting height */}
      {[
        { x: 40, y: 640, w: 150 },
        { x: 175, y: 560, w: 90 },
        { x: 262, y: 512, w: 50 },
      ].map((b, i) => (
        <g key={i}>
          <ellipse cx={b.x + b.w / 2} cy={b.y + 40} rx={b.w * 0.9} ry={b.w * 0.35} fill={`url(#${id}-wash)`} />
          <BarShape x={b.x} y={b.y} width={b.w} on sensor={false} />
        </g>
      ))}
      {[
        { x: 610, y: 640, w: 150 },
        { x: 535, y: 560, w: 90 },
        { x: 488, y: 512, w: 50 },
      ].map((b, i) => (
        <g key={`r${i}`}>
          <ellipse cx={b.x + b.w / 2} cy={b.y + 40} rx={b.w * 0.9} ry={b.w * 0.35} fill={`url(#${id}-wash)`} />
          <BarShape x={b.x} y={b.y} width={b.w} on sensor={false} />
        </g>
      ))}
    </Svg>
  );
}
