"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { useEffect, useState } from "react";
import { Toaster } from "sonner";
import { useApp } from "@/lib/store";
import { TxProvider } from "./tx-sheet";
import { TooltipProvider } from "./ui/misc";

function ThemeSync() {
  const theme = useApp((s) => s.theme);
  const hydrated = useApp((s) => s.hydrated);
  useEffect(() => {
    // Until the saved preference is loaded, keep what the no-flash script set.
    if (hydrated) document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme, hydrated]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 3_000 },
        },
      }),
  );
  const theme = useApp((s) => s.theme);
  useEffect(() => {
    void useApp.persist.rehydrate();
  }, []);
  return (
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.2, ease: "easeOut" }}>
        <TooltipProvider>
          <ThemeSync />
          <TxProvider>{children}</TxProvider>
          <Toaster
            position="top-center"
            theme={theme}
            toastOptions={{
              classNames: {
                toast: "!rounded-[14px] !border-line !bg-raised !text-ink !shadow-lift !font-sans",
                description: "!text-ink-2",
              },
            }}
          />
        </TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
