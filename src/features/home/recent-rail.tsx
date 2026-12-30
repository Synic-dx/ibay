"use client";
/**
 * FEATURE: Recently viewed (home)
 * WHAT: The last items you opened on this device, newest first, from the bag
 *       context's local list. Hidden until there are at least two, so a first
 *       visit doesn't show an empty shelf. "Clear" forgets the list.
 */
import Link from "@/components/ui/link";
import { fmt } from "@/lib/format";
import { useBag } from "@/features/bag/bag-context";
import { SplitHeading } from "@/components/motion/split-heading";

export function RecentRail() {
  const { recent, ready, clearRecent } = useBag();
  if (!ready || recent.length < 2) return null;
  return (
    <section className="sec recent" aria-label="Recently viewed">
      <div className="sh">
        <SplitHeading text="You looked at these" />
        <button
          type="button"
          className="btn quiet small"
          onClick={clearRecent}
        >
          Clear
        </button>
      </div>
      <div className="hrail recent-rail">
        {recent.map((r) => (
          <Link key={r.id} href={`/item/${r.id}`} className="rv">
            <span className="rv-ph">
              {r.photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- listing photos come from storage
                <img src={r.photo} alt="" className={r.photoFit === "cover" ? "cover" : ""} loading="lazy" />
              ) : null}
            </span>
            <span className="rv-t">{r.title}</span>
            <span className="mono sm">{r.price ? fmt(r.price) : "Free"}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
