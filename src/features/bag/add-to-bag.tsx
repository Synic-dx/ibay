"use client";
/**
 * FEATURE: Add to bag button
 * WHAT: Three looks. "full" is the item page button next to Buy now, "square"
 *       the same in the phone action bar, "mini" the small square on product cards. Both toggle: a second tap opens
 *       the bag (full) or removes the item (mini). Guests can fill a bag too;
 *       they are asked to sign in only at checkout.
 */
import { useRouter } from "next/navigation";
import Link from "@/components/ui/link";
import { toast } from "sonner";
import { Icon } from "@/components/ui/icon";
import { useApp } from "@/components/app-context";
import { triggerHaptic } from "@/lib/haptics";
import type { ListingCard } from "@/features/listings/types";
import { canBag, useBag, useHydrated, BAG_LIMIT } from "./bag-context";

export function AddToBag({ l, look = "full" }: { l: ListingCard; look?: "full" | "mini" | "square" }) {
  const bag = useBag();
  const { viewer } = useApp();
  const router = useRouter();
  const hydrated = useHydrated();
  if (!canBag(l) || viewer?.id === l.seller.id) return null;
  const inBag = hydrated && bag.has(l.id);

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (inBag) {
      if (look !== "mini") return router.push("/bag");
      bag.remove(l.id);
      toast("Removed from bag");
      return;
    }
    const r = bag.add(l);
    if (r === "full") return void toast.error(`Your bag holds ${BAG_LIMIT} items. Check out first, then add more.`);
    triggerHaptic("light");
    toast("Added to bag", { action: { label: "View bag", onClick: () => router.push("/bag") } });
  };

  if (look === "mini") {
    return (
      <button
        type="button"
        className={`bagmini ${inBag ? "on" : ""}`}
        onClick={onClick}
        aria-pressed={inBag}
        aria-label={inBag ? `Remove ${l.title} from bag` : `Add ${l.title} to bag`}
        title={inBag ? "In your bag" : "Add to bag"}
      >
        <Icon name={inBag ? "check" : "plus"} className="icon i16" />
      </button>
    );
  }
  if (look === "square") {
    return (
      <button type="button" className={`sqbtn ${inBag ? "inbag" : ""}`} onClick={onClick} aria-label={inBag ? "Open your bag" : "Add to bag"}>
        <Icon name={inBag ? "check" : "bag"} />
      </button>
    );
  }
  return (
    <button type="button" className={`btn sec ${inBag ? "inbag" : ""}`} onClick={onClick}>
      <Icon name={inBag ? "check" : "bag"} />
      {inBag ? "In your bag" : "Add to bag"}
    </button>
  );
}

/** Header / top bar link to the bag with its count. */
export function BagLink({ className, withLabel }: { className: string; withLabel?: boolean }) {
  const { count: raw, ready } = useBag();
  const count = useHydrated() && ready ? raw : 0;
  return (
    <Link href="/bag" className={className} aria-label={`Bag, ${count} item${count === 1 ? "" : "s"}`}>
      <Icon name="bag" />
      {withLabel && <span>Bag</span>}
      {count > 0 && <i className="cnt">{count}</i>}
    </Link>
  );
}
