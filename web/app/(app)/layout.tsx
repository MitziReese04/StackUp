import { Suspense } from "react";
import { AppShell, TestnetBanner } from "@/components/app-shell";
import { LogoMark } from "@/components/logo";

function ShellFallback() {
  return (
    <div className="min-h-dvh bg-bg pt-8">
      <TestnetBanner />
      <div className="flex h-[60vh] items-center justify-center">
        <LogoMark size={44} className="animate-pulse" />
      </div>
    </div>
  );
}

// The app is fully client-driven (wallet + live chain reads), so the shell streams in.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
