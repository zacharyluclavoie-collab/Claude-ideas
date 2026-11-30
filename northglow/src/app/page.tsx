import { Hero } from "@/components/home/Hero";
import { Statement } from "@/components/home/Statement";
import { Benefits } from "@/components/home/Benefits";
import { HowItWorks } from "@/components/home/HowItWorks";
import { BeforeAfter } from "@/components/home/BeforeAfter";
import { VideoDemo } from "@/components/home/VideoDemo";
import { Locations } from "@/components/home/Locations";
import { BundlesSection } from "@/components/home/BundlesSection";
import { Trust } from "@/components/home/Trust";
import { FaqSection } from "@/components/home/FaqSection";
import { FinalCta } from "@/components/home/FinalCta";
import { StickyAddToCart } from "@/components/product/PurchasePanel";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Statement />
      <Benefits />
      <HowItWorks />
      <VideoDemo />
      <BeforeAfter />
      <Locations />
      <BundlesSection />
      <Trust />
      <FaqSection limit={5} />
      <FinalCta />
      <StickyAddToCart />
    </>
  );
}
