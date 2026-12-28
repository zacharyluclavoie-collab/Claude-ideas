import { h, s } from "./lib.js";
export const LAYOUTS = { auto: ["Automatic", ""], track: ["Follow the face", "f"], split: ["Webcam and game", "s"], pip: ["Webcam overlay", "p"], duo: ["Two people", "d"], fit: ["Full picture", "w"], center: ["Center crop", "c"] };
export function layoutIcon(k) {
  const g = s("svg", { viewBox: "0 0 34 60" }, s("rect", { x: 1, y: 1, width: 32, height: 58, rx: 5, fill: "none", stroke: "currentColor", "stroke-width": 1.6 }));
  const face = (x, y, r) => [s("circle", { cx: x, cy: y, r, fill: "var(--accent)" }), s("path", { d: `M${x - r * 1.7} ${y + r * 3}a${r * 1.7} ${r * 1.700} 0 0 1 ${r * 3.4} 0z`, fill: "var(--accent)" })];
  const ln = y => s("path", { d: `M1 ${y}h32`, stroke: "currentColor", "stroke-width": 1.6 });
  const A = { auto: [s("path", { d: "M17 20l2.500 7.500L27 30l-7.500 2.500L17 40l-2.500-7.500L7 30l7.500-2.500z", fill: "var(--accent)" })], track: face(17, 24, 6), split: [ln(23), ...face(17, 9, 3.4), s("path", { d: "M12 41h10M17 36v10", stroke: "currentColor", "stroke-width": 1.8 })], pip: [s("rect", { x: 8, y: 7, width: 18, height: 14, rx: 3, fill: "var(--accent)" }), s("path", { d: "M12 41h10M17 36v10", stroke: "currentColor", "stroke-width": 1.8 })],
    duo: [ln(30), ...face(17, 10, 4), ...face(17, 40, 4)], fit: [s("rect", { x: 1, y: 19, width: 32, height: 20, fill: "var(--accent)" })], center: [s("path", { d: "M17 22v16M9 30h16", stroke: "var(--accent)", "stroke-width": 2.500 })] };
  g.append(...A[k]);
  return g;
}
/** Caption style sample, matched to the renderer's presets. */
export function sample(p, hl) {
  const st = { fontFamily: `"${p.font}"`, webkitTextStroke: p.stroke ? `${Math.max(2, p.stroke * .42)}px ${p.stroke_color}` : null, textTransform: "uppercase", color: p.color };
  if (p.panel) Object.assign(st, { background: p.panel, padding: "3px 9px", borderRadius: "8px", fontSize: "17px", textTransform: "none" });
  return h("b", { style: st }, p.words === 1 ? "" : "Say ", h("span", { style: { color: hl || p.highlight, ...(p.box ? { background: p.box, borderRadius: "5px", padding: "0 5px", color: p.color } : {}), ...(p.glow ? { textShadow: `0 0 12px ${p.highlight}` } : {}) } }, "this"));
}
