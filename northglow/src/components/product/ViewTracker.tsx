"use client";

import { useEffect } from "react";
import { useStore } from "@/components/providers/StoreProvider";
import { track } from "@/lib/analytics";

export function ViewTracker() {
  const { catalog, selectedBundle, bundle } = useStore();
  useEffect(() => {
    const b = bundle(selectedBundle);
    if (b) track({ name: "view_item", item: { id: b.merchandiseId, name: catalog.productTitle, variant: b.label, price: b.price } });
    // only once per page view
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
