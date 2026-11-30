import { ButtonLink } from "@/components/ui/Button";
import { GlowBarGraphic } from "@/components/art/GlowBar";

export default function NotFound() {
  return (
    <section className="grid min-h-[80vh] place-items-center bg-ink px-5 pt-[var(--header-h)] text-center text-white">
      <div>
        <GlowBarGraphic on={false} className="mx-auto w-48 opacity-70" />
        <p className="eyebrow mt-8 text-amber">404</p>
        <h1 className="display mt-3 text-4xl sm:text-5xl">This corner is still dark.</h1>
        <p className="mt-4 text-white/60">The page you’re looking for doesn’t exist or has moved.</p>
        <div className="mt-8 flex justify-center gap-3">
          <ButtonLink href="/" variant="amber">Go home</ButtonLink>
          <ButtonLink href="/products/glowbar" variant="ghost-dark">Shop GlowBar</ButtonLink>
        </div>
      </div>
    </section>
  );
}
