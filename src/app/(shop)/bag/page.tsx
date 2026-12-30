/** FEATURE: Bag (cart) and checkout. Open to guests; sign-in is asked for at checkout. */
import type { Metadata } from "next";
import { SubBar } from "@/components/shell/mobile-bars";
import { BagView } from "@/features/bag/bag-view";

export const metadata: Metadata = { title: "Bag", robots: { index: false, follow: true } };

export default function BagPage() {
  return (
    <>
      <SubBar title="Bag" />
      <main className="bagpage">
        <BagView />
      </main>
    </>
  );
}
