import type { MetadataRoute } from "next";
import { store } from "@/config/store";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ["", "/products/glowbar", "/faq", "/contact", "/shipping", "/returns", "/privacy", "/terms"];
  return routes.map((r) => ({
    url: `${store.siteUrl}${r}`,
    changeFrequency: r === "" || r === "/products/glowbar" ? "weekly" : "monthly",
    priority: r === "" ? 1 : r === "/products/glowbar" ? 0.9 : 0.4,
  }));
}
