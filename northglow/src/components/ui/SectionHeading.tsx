import { Reveal } from "@/components/motion/Reveal";

export function SectionHeading({
  eyebrow,
  title,
  body,
  dark = false,
  align = "center",
  id,
}: {
  eyebrow: string;
  title: React.ReactNode;
  body?: React.ReactNode;
  dark?: boolean;
  align?: "center" | "left";
  id?: string;
}) {
  return (
    <Reveal className={`max-w-2xl ${align === "center" ? "mx-auto text-center" : ""}`}>
      <p className={`eyebrow ${dark ? "text-amber" : "text-amber-ink"}`}>{eyebrow}</p>
      <h2 id={id} className={`display mt-4 text-[34px] text-balance sm:text-5xl ${dark ? "text-white" : "text-ink"}`}>
        {title}
      </h2>
      {body && <p className={`mt-5 text-[17px] leading-relaxed text-pretty ${dark ? "text-white/60" : "text-ink/60"}`}>{body}</p>}
    </Reveal>
  );
}
