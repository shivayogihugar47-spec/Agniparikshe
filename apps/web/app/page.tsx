"use client";

import { Header } from "@/components/landing/header";
import { Hero } from "@/components/landing/hero";
import { WorksWith } from "@/components/landing/works-with";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Features } from "@/components/landing/features";
import { Comparison } from "@/components/landing/comparison";
import { CtaSection } from "@/components/landing/cta-section";
import { Footer } from "@/components/landing/footer";

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-text antialiased selection:bg-brand-tint selection:text-brand">
      <Header />
      <main className="flex-1">
        <Hero />
        <WorksWith />
        <HowItWorks />
        <Features />
        <Comparison />
        <CtaSection />
      </main>
      <Footer />
    </div>
  );
}
