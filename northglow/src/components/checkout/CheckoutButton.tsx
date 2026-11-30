"use client";

import { useState } from "react";
import { useStore } from "@/components/providers/StoreProvider";
import { Button } from "@/components/ui/Button";
import { IconLock } from "@/components/ui/Icons";
import { track } from "@/lib/analytics";

export function CheckoutButton({ className = "" }: { className?: string }) {
  const { catalog, lines, subtotal } = useStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const connected = catalog.mode === "shopify";
  const blocked = lines.some((l) => !l.available);

  async function go() {
    setLoading(true);
    setError("");
    track({
      name: "begin_checkout",
      value: subtotal,
      items: lines.map((l) => ({ id: l.merchandiseId, name: l.title, variant: l.subtitle, price: l.unitPrice, quantity: l.quantity })),
    });
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: lines.map((l) => ({ id: l.id, quantity: l.quantity })) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.checkoutUrl) throw new Error(json.error || "We couldn’t start checkout. Please try again.");
      window.location.assign(json.checkoutUrl);
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  }

  return (
    <div className={className}>
      <Button size="lg" className="w-full" onClick={go} disabled={!connected || blocked || loading || lines.length === 0} aria-busy={loading}>
        {loading ? (
          <>
            <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" /> Connecting to secure checkout…
          </>
        ) : connected ? (
          <>
            <IconLock className="size-4" /> Continue to secure checkout
          </>
        ) : (
          <>Checkout not yet available</>
        )}
      </Button>
      {!connected && (
        <p className="mt-3 text-xs leading-relaxed text-ink/60">
          Orders can’t be placed yet because the payment provider isn’t connected. {catalog.notice}
        </p>
      )}
      {blocked && <p className="mt-3 text-xs text-red-600">Remove out-of-stock items to continue.</p>}
      {error && (
        <p className="mt-3 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
