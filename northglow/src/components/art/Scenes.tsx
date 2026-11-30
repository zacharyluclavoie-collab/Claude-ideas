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

