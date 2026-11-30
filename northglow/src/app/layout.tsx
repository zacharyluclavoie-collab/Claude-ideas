import type { Metadata, Viewport } from "next";
import { Inter, Inter_Tight } from "next/font/google";
import "./globals.css";
import { store } from "@/config/store";
import { getCatalog } from "@/lib/catalog";
import { StoreProvider } from "@/components/providers/StoreProvider";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { Toaster } from "@/components/layout/Toaster";
import { AnalyticsScripts, ConsentBanner } from "@/components/layout/ConsentBanner";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const interTight = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight", weight: ["500", "600", "700"], display: "swap" });

export const revalidate = 60;

export const metadata: Metadata = {
  metadataBase: new URL(store.siteUrl),
  title: {
    default: `${store.productName} | Rechargeable Motion-Sensor Light Bar`,
    template: `%s | ${store.brand}`,
  },
  description: store.seoDescription,
  applicationName: store.brand,
  openGraph: {
    type: "website",
    siteName: store.brand,
    locale: "en_CA",
    title: `${store.productName}: ${store.tagline}`,
    description: store.seoDescription,
  },
  twitter: { card: "summary_large_image", title: `${store.productName}: ${store.tagline}`, description: store.seoDescription },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  themeColor: "#101114",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const catalog = await getCatalog();
  return (
    <html lang="en-CA" className={`${inter.variable} ${interTight.variable}`}>
      <body className="min-h-dvh">
        <MotionProvider>
          <StoreProvider catalog={catalog}>
            <Header />
            <main id="main" tabIndex={-1} className="outline-none">
              {children}
            </main>
            <Footer />
            <CartDrawer />
            <Toaster />
            <ConsentBanner />
            <AnalyticsScripts />
          </StoreProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
