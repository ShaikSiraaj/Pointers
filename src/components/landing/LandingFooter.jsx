import { Link } from "@tanstack/react-router";
import { Mail, MapPin } from "lucide-react";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";

export default function LandingFooter() {
  return (
    <footer id="contact" className="bg-[hsl(222_60%_11%)] text-white">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <Logo withWordmark wordmarkClassName="text-white" />
            <p className="mt-4 max-w-md text-sm leading-relaxed text-white/60">
              Listen. Understand. Act. Improve. A universal intelligent feedback engine for retail
              operations and educational institutions.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5 text-sm text-white/70">
              <span className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2">
                <Mail className="h-4 w-4 text-teal-300" /> hello@feedback360.ai
              </span>
              <span className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2">
                <MapPin className="h-4 w-4 text-teal-300" /> Hyderabad · India
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-6">
            <p className="text-sm font-semibold text-white">Talk to us about your rollout</p>
            <p className="mt-2 text-sm leading-relaxed text-white/60">
              Start with one store or one campus. Add locations, departments and escalation rules as you
              grow.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild size="sm" className="rounded-full bg-white text-[hsl(222_60%_13%)] hover:bg-white/90">
                <Link to="/register">Create an organization</Link>
              </Button>
              <Button asChild size="sm" variant="ghost" className="rounded-full text-white hover:bg-white/10">
                <Link to="/login">Sign in</Link>
              </Button>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-white/10 pt-6 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} POINTERS. All rights reserved.</p>
          <div className="flex flex-wrap gap-5">
            <a href="#features" className="hover:text-white/80">Platform</a>
            <a href="#how" className="hover:text-white/80">How it works</a>
            <a href="#faq" className="hover:text-white/80">FAQ</a>
            <span>Privacy · Security</span>
          </div>
        </div>
      </div>
    </footer>
  );
}