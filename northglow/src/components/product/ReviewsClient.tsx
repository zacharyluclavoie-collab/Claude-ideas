"use client";

import { useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import type { ReviewSummary } from "@/lib/reviews";
import { IconStar, IconCheck } from "@/components/ui/Icons";
import { Button } from "@/components/ui/Button";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/Reveal";
import { store } from "@/config/store";

export function Stars({ value, className = "size-4" }: { value: number; className?: string }) {
  return (
    <span className="inline-flex text-amber-deep" aria-label={`${value} out of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((i) => (
        <IconStar key={i} filled={i <= Math.round(value)} className={className} />
      ))}
    </span>
  );
}

export function ReviewsClient({ summary }: { summary: ReviewSummary }) {
  const [open, setOpen] = useState(false);
  return (
    <section id="reviews" className="bg-white py-24 md:py-28" aria-labelledby="reviews-title">
      <div className="container-x">
        <Reveal className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="eyebrow text-amber-ink">Customer reviews</p>
            <h2 id="reviews-title" className="display mt-3 text-4xl">What customers say</h2>
            {summary.count > 0 && summary.average !== null && (
              <p className="mt-3 flex items-center gap-2 text-sm text-ink/60">
                <Stars value={summary.average} /> <span className="font-semibold text-ink">{summary.average.toFixed(1)}</span> from {summary.count}{" "}
                {summary.count === 1 ? "review" : "reviews"}
              </p>
            )}
          </div>
          {summary.enabled && (
            <Button variant="ghost" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              {open ? "Close" : "Write a review"}
            </Button>
          )}
        </Reveal>

        <AnimatePresence initial={false}>
          {open && (
            <m.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <ReviewForm />
            </m.div>
          )}
        </AnimatePresence>

        {summary.reviews.length > 0 ? (
          <Stagger className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {summary.reviews.slice(0, 12).map((r) => (
              <StaggerItem key={r.id} as="article">
                <div className="h-full rounded-[24px] bg-mist p-6">
                  <Stars value={r.rating} />
                  {r.title && <h3 className="mt-3 font-semibold">{r.title}</h3>}
                  <p className="mt-2 text-[15px] leading-relaxed text-ink/70">{r.body}</p>
                  <p className="mt-4 flex items-center gap-2 text-xs text-ink/50">
                    <span className="font-semibold text-ink/70">{r.author}</span>
                    {r.verifiedBuyer && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-medium text-ink/70">
                        <IconCheck className="size-3" /> Verified buyer
                      </span>
                    )}
                    <span>· {new Date(r.date).toLocaleDateString("en-CA", { year: "numeric", month: "short", day: "numeric" })}</span>
                  </p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        ) : (
          <Reveal className="mt-10 rounded-[28px] bg-mist px-6 py-12 text-center">
            <div className="mx-auto flex w-fit gap-1 text-ink/15" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => <IconStar key={i} className="size-6" />)}
            </div>
            <p className="mt-4 text-lg font-semibold">No reviews yet</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-ink/60">
              GlowBar is new, so we don’t have customer reviews to show yet. We only publish genuine reviews from real customers.
              {summary.enabled ? " Already own one? We’d love to hear from you." : (
                <> Already own one? Send your feedback to <a className="underline underline-offset-2" href={`mailto:${store.supportEmail}`}>{store.supportEmail}</a>.</>
              )}
            </p>
          </Reveal>
        )}
      </div>
    </section>
  );
}

function ReviewForm() {
  const [rating, setRating] = useState(0);
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(fd), rating }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Something went wrong.");
      setStatus("done");
    } catch (err) {
      setError((err as Error).message);
      setStatus("error");
    }
  }

  if (status === "done")
    return (
      <div className="mt-8 rounded-[24px] bg-mist p-8 text-center">
        <p className="text-lg font-semibold">Thank you!</p>
        <p className="mt-1 text-sm text-ink/60">Your review was submitted and will appear once it’s been checked.</p>
      </div>
    );

  return (
    <form onSubmit={onSubmit} className="mt-8 grid gap-4 rounded-[24px] bg-mist p-6 md:grid-cols-2 md:p-8">
      <fieldset className="md:col-span-2">
        <legend className="text-sm font-medium">Your rating</legend>
        <div className="mt-2 flex gap-1">
          {[1, 2, 3, 4, 5].map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => setRating(i)}
              aria-label={`${i} star${i > 1 ? "s" : ""}`}
              aria-pressed={rating === i}
              className={`transition-transform hover:scale-110 ${i <= rating ? "text-amber-deep" : "text-ink/20"}`}
            >
              <IconStar className="size-8" />
            </button>
          ))}
        </div>
      </fieldset>
      <Field label="Name" name="name" required autoComplete="name" />
      <Field label="Email (not published)" name="email" type="email" required autoComplete="email" />
      <Field label="Review title" name="title" className="md:col-span-2" />
      <label className="block md:col-span-2">
        <span className="text-sm font-medium">Your review</span>
        <textarea name="body" required minLength={10} rows={4} className="mt-1.5 w-full rounded-2xl bg-white px-4 py-3 text-[15px] ring-1 ring-ink/10 focus:outline-none focus:ring-2 focus:ring-amber-deep" />
      </label>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <div className="flex flex-wrap items-center gap-4 md:col-span-2">
        <Button type="submit" disabled={status === "sending" || rating === 0}>
          {status === "sending" ? "Submitting…" : "Submit review"}
        </Button>
        {rating === 0 && <span className="text-xs text-ink/50">Choose a star rating to continue.</span>}
        {status === "error" && <span className="text-sm text-red-600" role="alert">{error}</span>}
      </div>
    </form>
  );
}

export function Field({ label, className = "", ...rest }: { label: string; className?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`block ${className}`}>
      <span className="text-sm font-medium">{label}</span>
      <input {...rest} className="mt-1.5 h-12 w-full rounded-2xl bg-white px-4 text-[15px] ring-1 ring-ink/10 focus:outline-none focus:ring-2 focus:ring-amber-deep" />
    </label>
  );
}
