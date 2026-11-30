import heroProduct from "../../public/media/hero-product.webp";
import stairsNight from "../../public/media/stairs-night.webp";
import kitchen from "../../public/media/kitchen.webp";
import closetHallway from "../../public/media/closet-hallway.webp";

/** Product and lifestyle photography. Static imports give dimensions + blur placeholders. */
export const media = {
  heroProduct: { src: heroProduct, alt: "Three NorthGlow GlowBars glowing warm white, with the magnetic mount and a USB-C cable" },
  stairsNight: { src: stairsNight, alt: "GlowBars lighting a staircase at night as a small dog walks down, snow falling outside" },
  kitchen: { src: kitchen, alt: "GlowBar glowing under kitchen cabinets above a kettle and mugs on a winter evening" },
  closetHallway: { src: closetHallway, alt: "GlowBar lighting the inside of a coat closet, with another lighting the hallway beyond" },
} as const;

export const demoVideo = { src: "/media/stairs-demo.mp4", poster: "/media/stairs-demo-poster.webp" };

export const LIFESTYLE_CAPTION = "Lifestyle imagery";
