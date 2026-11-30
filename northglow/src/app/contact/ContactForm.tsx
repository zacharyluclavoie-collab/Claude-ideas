"use client";

import { useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/product/ReviewsClient";
import { IconCheck } from "@/components/ui/Icons";

export function ContactForm({ connected, email }: { connected: boolean; email: string }) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Something went wrong. Please try again.");
      setStatus("sent");
    } catch (err) {
      setError((err as Error).message);
      setStatus("error");
    }
  }

  return (
    <div className="rounded-[32px] bg-mist p-6 md:p-10">
      <AnimatePresence mode="wait">
        {status === "sent" ? (
          <m.div key="sent" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="py-16 text-center" role="status">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-amber text-ink shadow-glow"><IconCheck className="size-6" /></span>
            <p className="mt-5 text-xl font-semibold">Message sent</p>
            <p className="mt-1 text-sm text-ink/60">Thanks for reaching out. We’ll reply by email.</p>
          </m.div>
        ) : (
          <m.form key="form" onSubmit={onSubmit} exit={{ opacity: 0 }} className="grid gap-4 sm:grid-cols-2">
            {!connected && (
              <p className="rounded-2xl bg-white px-4 py-3 text-sm text-ink/65 ring-1 ring-amber/60 sm:col-span-2">
                The contact form isn’t connected to email yet. Please write to{" "}
                <a href={`mailto:${email}`} className="font-semibold text-ink underline">{email}</a>.
              </p>
            )}
            <Field label="Name" name="name" required autoComplete="name" disabled={!connected} />
            <Field label="Email" name="email" type="email" required autoComplete="email" disabled={!connected} />
            <label className="block">
              <span className="text-sm font-medium">Topic</span>
              <select name="topic" disabled={!connected} className="mt-1.5 h-12 w-full rounded-2xl bg-white px-4 text-[15px] ring-1 ring-ink/10 focus:outline-none focus:ring-2 focus:ring-amber-deep">
                <option>Product question</option>
                <option>Order status</option>
                <option>Returns</option>
                <option>Other</option>
              </select>
            </label>
            <Field label="Order number (optional)" name="order" disabled={!connected} />
            <label className="block sm:col-span-2">
              <span className="text-sm font-medium">Message</span>
              <textarea name="message" required minLength={5} rows={6} disabled={!connected} className="mt-1.5 w-full rounded-2xl bg-white px-4 py-3 text-[15px] ring-1 ring-ink/10 focus:outline-none focus:ring-2 focus:ring-amber-deep" />
            </label>
            <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
            <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
              <Button type="submit" size="lg" disabled={!connected || status === "sending"}>
                {status === "sending" ? "Sending…" : "Send message"}
              </Button>
              {status === "error" && <p className="text-sm text-red-600" role="alert">{error}</p>}
            </div>
          </m.form>
        )}
      </AnimatePresence>
    </div>
  );
}
