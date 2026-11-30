import Link from "next/link";

type Variant = "primary" | "amber" | "ghost" | "ghost-dark" | "dark";
type Size = "md" | "lg";

const styles: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-ink-3 shadow-[0_8px_24px_-12px_rgb(16_17_20/0.6)]",
  amber: "bg-amber text-ink hover:bg-[#ffe3a8] shadow-[0_10px_40px_-10px_rgb(255_215_138/0.7)]",
  dark: "bg-white text-ink hover:bg-mist",
  ghost: "bg-transparent text-ink ring-1 ring-inset ring-ink/15 hover:ring-ink/40 hover:bg-ink/[0.03]",
  "ghost-dark": "bg-white/[0.04] text-white ring-1 ring-inset ring-white/20 hover:ring-white/50 hover:bg-white/[0.08]",
};
const sizes: Record<Size, string> = {
  md: "h-11 px-5 text-sm",
  lg: "h-14 px-7 text-[15px]",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return [
    "group relative inline-flex select-none items-center justify-center gap-2 overflow-hidden rounded-full font-semibold tracking-[-0.005em]",
    "transition-[transform,background-color,box-shadow,color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
    "active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45",
    styles[variant],
    sizes[size],
    extra,
  ].join(" ");
}

/** Light sweep shown on hover; purely decorative. */
export function Sheen() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -translate-x-[120%] skew-x-[-20deg] bg-gradient-to-r from-transparent via-white/35 to-transparent opacity-0 transition-[transform,opacity] duration-700 group-hover:translate-x-[320%] group-hover:opacity-100"
    />
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
  size = "md",
  className = "",
  ...rest
}: { href: string; children: React.ReactNode; variant?: Variant; size?: Size; className?: string } & Omit<React.ComponentProps<typeof Link>, "href" | "className">) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      <Sheen />
      <span className="relative inline-flex items-center gap-2">{children}</span>
    </Link>
  );
}

export function Button({
  children,
  variant = "primary",
  size = "md",
  className = "",
  ...rest
}: { variant?: Variant; size?: Size } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={buttonClass(variant, size, className)} {...rest}>
      <Sheen />
      <span className="relative inline-flex items-center gap-2">{children}</span>
    </button>
  );
}
