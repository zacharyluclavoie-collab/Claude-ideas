type P = { className?: string };
const base = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const IconMotion = ({ className }: P) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true" {...base}>
    <circle cx="13" cy="6.5" r="2.5" />
    <path d="M11 12l-3 5 4 1 1 7M11 12l5 2 3 4M13 18l-4 8" />
    <path d="M22 9a7 7 0 0 1 0 10M25 6a11 11 0 0 1 0 16" />
  </svg>
);
export const IconNoWire = ({ className }: P) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true" {...base}>
    <path d="M11 4v6M21 4v6M8 10h16v4a8 8 0 0 1-16 0zM16 22v6" />
    <path d="M5 5l22 22" />
  </svg>
);
export const IconUsbC = ({ className }: P) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true" {...base}>
    <rect x="6" y="11" width="20" height="10" rx="5" />
    <path d="M11 16h10" />
    <path d="M16 4v4M16 24v4" />
  </svg>
);
export const IconMagnet = ({ className }: P) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true" {...base}>
    <path d="M8 5h5v10a3 3 0 0 0 6 0V5h5v10a8 8 0 0 1-16 0z" />
    <path d="M8 10h5M19 10h5" />
    <path d="M13 26l3 3 3-3" />
  </svg>
);
export const IconHome = ({ className }: P) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true" {...base}>
    <path d="M4 15L16 5l12 10" />
    <path d="M7 13v14h18V13" />
    <path d="M12 27v-6h3v-3h3v-3h3" />
  </svg>
);
export const IconCart = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <path d="M5 7h14l-1.2 10.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" />
    <path d="M9 7V6a3 3 0 0 1 6 0v1" />
  </svg>
);
export const IconClose = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const IconMenu = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <path d="M4 8h16M4 16h16" />
  </svg>
);
export const IconPlus = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const IconMinus = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <path d="M5 12h14" />
  </svg>
);
export const IconCheck = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base} strokeWidth={2}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
export const IconArrow = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
export const IconLock = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </svg>
);
export const IconTruck = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <path d="M3 6.5h11v9H3zM14 9.5h4l3 3v3h-7" />
    <circle cx="7" cy="17.5" r="1.8" />
    <circle cx="17" cy="17.5" r="1.8" />
  </svg>
);
export const IconReturn = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <path d="M9 7L5 11l4 4" />
    <path d="M5 11h9a5 5 0 0 1 0 10h-3" />
  </svg>
);
export const IconMail = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
    <path d="M4.5 7l7.5 6 7.5-6" />
  </svg>
);
export const IconTrash = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />
  </svg>
);
export const IconStar = ({ className, filled = true }: P & { filled?: boolean }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round">
    <path d="M12 3.5l2.6 5.5 6 .7-4.5 4.1 1.2 5.9L12 16.8l-5.3 2.9 1.2-5.9-4.5-4.1 6-.7z" />
  </svg>
);
export const IconChevron = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);
export const IconSpark = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" />
  </svg>
);
export const IconClock = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);
export const IconTemp = ({ className }: P) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true" {...base}>
    <circle cx="16" cy="16" r="5" />
    <path d="M16 4v3M16 25v3M4 16h3M25 16h3M7.5 7.5l2 2M22.5 22.5l2 2M24.5 7.5l-2 2M9.5 22.5l-2 2" />
  </svg>
);
