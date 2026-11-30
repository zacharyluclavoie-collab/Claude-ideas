"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { demoVideo } from "@/lib/media";

/**
 * Muted, looping demo video. Loads only when near the viewport (keeps the
 * page fast) and pauses when off-screen. Reduced-motion users get controls
 * instead of autoplay.
 */
export function DemoVideo({ className = "", label }: { className?: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const reduce = useReducedMotion();
  const [load, setLoad] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setLoad(true);
          if (!reduce) v.play().catch(() => {});
        } else v.pause();
      },
      { rootMargin: "200px 0px", threshold: 0.01 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, [reduce]);

  return (
    <video
      ref={ref}
      className={className}
      src={load ? demoVideo.src : undefined}
      poster={load ? demoVideo.poster : undefined}
      muted
      loop
      playsInline
      autoPlay={!reduce}
      controls={Boolean(reduce)}
      preload="none"
      aria-label={label}
    />
  );
}
