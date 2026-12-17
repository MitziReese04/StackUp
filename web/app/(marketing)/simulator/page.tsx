import type { Metadata } from "next";
import { PaluwaganSimulator } from "@/components/site/simulator";
import { Container, PageHero } from "@/components/site/section";

export const metadata: Metadata = {
  title: "Paluwagan Simulator",
  description: "Run a pretend savings circle and see what happens when someone stops paying. One minute, no wallet, no money.",
};

export default function SimulatorPage() {
  return (
    <>
      <PageHero eyebrow="One-minute game" title="What if someone stops paying?">
        Run a pretend paluwagan with three friends and guess what happens next. It follows the same rules as the real
        contract. No wallet, no sign-up, no money.
      </PageHero>
      <Container className="py-10 sm:py-14">
        <PaluwaganSimulator />
      </Container>
    </>
  );
}
