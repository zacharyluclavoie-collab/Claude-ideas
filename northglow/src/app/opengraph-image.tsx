import { ImageResponse } from "next/og";

export const alt = "NorthGlow GlowBar: Light That Knows When You Need It.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "#101114", color: "#fff", position: "relative" }}>
        <div style={{ position: "absolute", right: -200, top: -120, width: 900, height: 900, borderRadius: 900, background: "radial-gradient(closest-side, rgba(255,215,138,0.35), rgba(255,215,138,0))" }} />
        <div style={{ fontSize: 28, letterSpacing: 6, color: "#FFD78A", fontWeight: 600 }}>NORTHGLOW</div>
        <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.02, marginTop: 24, letterSpacing: -3, maxWidth: 820 }}>Darkness Doesn’t Stand a Chance.</div>
        <div style={{ fontSize: 30, color: "rgba(255,255,255,0.65)", marginTop: 28 }}>Rechargeable motion-sensor light bar · USB-C · Magnetic</div>
        <div style={{ display: "flex", marginTop: 56, width: 620, height: 64, borderRadius: 32, background: "linear-gradient(180deg,#fbfbfc,#b7bbc3)", alignItems: "flex-end", padding: "0 34px 14px" }}>
          <div style={{ width: "100%", height: 16, borderRadius: 8, background: "#FFE7B5", boxShadow: "0 0 60px 20px rgba(255,215,138,0.55)" }} />
        </div>
      </div>
    ),
    size,
  );
}
