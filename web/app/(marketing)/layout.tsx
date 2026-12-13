import { TestnetBanner } from "@/components/app-shell";
import { SiteFooter } from "@/components/site/footer";
import { SiteHeader } from "@/components/site/header";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg pt-8">
      <a
        href="#main"
        className="sr-only z-[60] rounded-[12px] bg-lime-300 px-4 py-2 font-semibold text-jade-900 focus:not-sr-only focus:fixed focus:top-10 focus:left-4"
      >
        Skip to content
      </a>
      <TestnetBanner />
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
