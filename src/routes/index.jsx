import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/AuthContext";
import LandingHeader from "@/components/landing/LandingHeader";
import Hero from "@/components/landing/Hero";
import WorkflowStrip from "@/components/landing/WorkflowStrip";
import Domains from "@/components/landing/Domains";
import Features from "@/components/landing/Features";
import HowItWorks from "@/components/landing/HowItWorks";
import Preview from "@/components/landing/Preview";
import Benefits from "@/components/landing/Benefits";
import Faq from "@/components/landing/Faq";
import LandingFooter from "@/components/landing/LandingFooter";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "POINTERS — Turn Every Feedback into Meaningful Action" },
      {
        name: "description",
        content:
          "AI-powered feedback intelligence for retail stores and educational institutions. Collect, understand, detect, prioritize, assign, recommend, resolve and improve.",
      },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoadingAuth && isAuthenticated) navigate({ to: "/dashboard", replace: true });
  }, [isAuthenticated, isLoadingAuth, navigate]);

  return (
    <div className="min-h-screen bg-background">
      <LandingHeader />
      <main>
        <Hero />
        <WorkflowStrip />
        <Domains />
        <Features />
        <HowItWorks />
        <Preview />
        <Benefits />
        <Faq />
      </main>
      <LandingFooter />
    </div>
  );
}