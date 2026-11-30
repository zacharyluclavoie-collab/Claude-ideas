import { useId } from "react";

export function useSvgId(prefix: string) {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

/**
 * The GlowBar drawn as SVG <g>, placed at (x, y) with the given width.
 * Height is width * 0.11. Intended for use inside a parent <svg>.
 */
export function BarShape({
  x,
  y,
  width,
  on = true,
  sensor = true,
  port = false,
  className,
}: {
  x: number;
  y: number;
  width: number;
  on?: boolean;
  sensor?: boolean;
  port?: boolean;
  className?: string;
}) {
  const id = useSvgId("bar");
  const h = width * 0.11;
  const r = h / 2;
  const diffY = y + h * 0.56;
  const diffH = h * 0.3;
  return (
    <g className={className}>
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbfbfc" />
          <stop offset="0.35" stopColor="#dfe1e6" />
          <stop offset="0.7" stopColor="#b7bbc3" />
          <stop offset="1" stopColor="#8d919b" />
        </linearGradient>
        <linearGradient id={`${id}-diff`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={on ? "#ffc35c" : "#d9dbe0"} />
          <stop offset="0.5" stopColor={on ? "#fff3d6" : "#eceef1"} />
          <stop offset="1" stopColor={on ? "#ffc35c" : "#d9dbe0"} />
        </linearGradient>
        <filter id={`${id}-blur`} x="-20%" y="-300%" width="140%" height="700%">
          <feGaussianBlur stdDeviation={h * 0.55} />
        </filter>
      </defs>
      {on && (
        <rect
          x={x + r}
          y={diffY - diffH}
          width={width - h}
          height={diffH * 3}
          rx={diffH}
          fill="#ffd78a"
          opacity="0.85"
          filter={`url(#${id}-blur)`}
        />
      )}
      <rect x={x} y={y} width={width} height={h} rx={r} fill={`url(#${id}-body)`} />
      <rect x={x + r * 0.6} y={y + h * 0.12} width={width - r * 1.2} height={h * 0.12} rx={h * 0.06} fill="#ffffff" opacity="0.8" />
      <rect x={x + r * 0.9} y={diffY} width={width - r * 1.8} height={diffH} rx={diffH / 2} fill={`url(#${id}-diff)`} />
      {sensor && (
        <g>
          <circle cx={x + width - h * 1.15} cy={y + h * 0.36} r={h * 0.17} fill="#1b1c20" />
          <circle cx={x + width - h * 1.2} cy={y + h * 0.31} r={h * 0.05} fill="#ffffff" opacity="0.55" />
        </g>
      )}
      {port && (
        <rect x={x + width - h * 0.18} y={y + h * 0.38} width={h * 0.1} height={h * 0.26} rx={h * 0.05} fill="#3a3d44" />
      )}
    </g>
  );
}

/** Standalone GlowBar render (used for thumbnails, cart lines, sticky bar). */
export function GlowBarGraphic({ on = true, className, title }: { on?: boolean; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 420 90" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <ellipse cx="210" cy="78" rx="170" ry="6" fill="#101114" opacity="0.12" />
      <BarShape x={20} y={25} width={380} on={on} />
    </svg>
  );
}
