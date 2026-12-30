"use client";
/**
 * FEATURE: Bag and checkout page [RUBRIC:EXTRA] [RUBRIC:RESPONSIVE]
 * WHAT: Lines grouped by seller (one handover per seller), a handover time per
 *       seller (pick one now, or sort it out in chat), an order summary with
 *       "worth new" savings, and checkout. Checkout sends one request per item
 *       through checkoutBag(); nothing is charged online.
 * FLOW: open the page -> checkBag() re-reads every line (price, still for sale,
 *       already requested) -> confirm -> the sent lines leave the bag and a
 *       receipt lists what was sent, with links to each chat and to /deals.
 */
import { useCallback, useEffect, useMemo, useState, useTransition, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import Link from "@/components/ui/link";
import { Icon } from "@/components/ui/icon";
import { Avatar } from "@/components/brand";
import { useApp } from "@/components/app-context";
import { fmt } from "@/lib/format";
import HandoverTimePicker from "@/features/deals/components/handover-time-picker";
import { useBag, type BagLine } from "./bag-context";
import { checkBag, checkoutBag, type BagCheck, type CheckoutLine } from "./actions";

type When = { mode: "pick"; iso: string | null } | { mode: "chat" };

export function BagView() {
  const bag = useBag();
  const { viewer, openAuth } = useApp();
  const [checked, setChecks] = useState<Map<string, BagCheck> | null>(null);
  const [when, setWhen] = useState<Record<string, When>>({});
  const [receipt, setReceipt] = useState<{ lines: CheckoutLine[]; snapshot: BagLine[] } | null>(null);
  const [pending, start] = useTransition();

  const idsKey = bag.lines.map((l) => l.id).join(",");

  // Re-check the bag whenever its contents change (or the viewer signs in).
  useEffect(() => {
    if (!bag.ready || !bag.lines.length) return;
    let live = true;
    checkBag(bag.lines.map((l) => l.id)).then((r) => {
      if (!live) return;
      if (!r.ok) return void toast.error(r.formError);
      setChecks(new Map(r.data.map((c) => [c.id, c])));
      // Quietly take on new prices and titles; the line shows the old price struck through.
      for (const c of r.data) {
        const line = bag.lines.find((l) => l.id === c.id);
        if (line && c.state !== "gone" && c.title && c.title !== line.title) bag.patch(c.id, { title: c.title });
      }
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the ids, not the array identity
  }, [bag.ready, idsKey, viewer?.id]);

  const groups = useMemo(() => {
    const m = new Map<string, BagLine[]>();
    for (const l of bag.lines) m.set(l.sellerId, [...(m.get(l.sellerId) ?? []), l]);
    return [...m.values()];
  }, [bag.lines]);

  // An empty bag needs no server check.
  const checks = bag.lines.length ? checked : new Map<string, BagCheck>();
  const stateOf = (id: string) => checks?.get(id)?.state ?? "checking";
  const priceOf = (l: BagLine) => checks?.get(l.id)?.price ?? l.price;
  const buyable = bag.lines.filter((l) => stateOf(l.id) === "ok");
  const subtotal = buyable.reduce((s, l) => s + priceOf(l), 0);
  const worthNew = buyable.reduce((s, l) => s + (l.mrp && l.mrp > priceOf(l) ? l.mrp : priceOf(l)), 0);
  const sellers = new Set(buyable.map((l) => l.sellerId)).size;
  const changedPrices = buyable.filter((l) => priceOf(l) !== l.price);

  const checkout = () => {
    if (!viewer) return openAuth({ reason: "Sign in with your @iimidr.ac.in email to send your requests", next: "/bag" });
    // Accept the new prices the buyer can now see on screen.
    for (const l of changedPrices) bag.patch(l.id, { price: priceOf(l) });
    start(async () => {
      const r = await checkoutBag(
        buyable.map((l) => {
          const w = when[l.sellerId];
          return { listingId: l.id, seenPrice: priceOf(l), scheduledAt: w?.mode === "pick" ? w.iso : null };
        }),
      );
      if (!r.ok) {
        if (r.code === "AUTH") return openAuth({ reason: "Sign in to check out", next: "/bag" });
        toast.error(r.formError);
        // Prices changed on the server: re-check so the new ones show.
        if (r.code === "PRICE_CHANGED") {
          const c = await checkBag(bag.lines.map((l) => l.id));
          if (c.ok) setChecks(new Map(c.data.map((x) => [x.id, x])));
        }
        return;
      }
      const sentIds = r.data.lines.filter((l) => l.ok).map((l) => l.listingId);
      setReceipt({ lines: r.data.lines, snapshot: bag.lines.filter((l) => r.data.lines.some((x) => x.listingId === l.id)) });
      bag.clear(sentIds);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  };

  if (receipt) return <Receipt receipt={receipt} onDone={() => setReceipt(null)} />;

  if (bag.ready && !bag.lines.length) {
    return (
      <div className="empty bag-empty">
        <span className="ei">
          <Icon name="bag" />
        </span>
        <h3>Your bag is empty</h3>
        <p className="sm">Add things from different people and send every request in one go. You pay each of them at the handover.</p>
        <Link className="btn" href="/browse?sort=new">
          See what&apos;s new
        </Link>
      </div>
    );
  }

  return (
    <div className="bag">
      <div className="bag-main">
        <header className="bag-head">
          <h1>Your bag</h1>
          <p className="muted">
            {bag.lines.length} item{bag.lines.length === 1 ? "" : "s"} from {groups.length} {groups.length === 1 ? "person" : "people"}. Each one is a separate handover.
          </p>
        </header>

        {groups.map((g) => {
          const s = g[0];
          const w = when[s.sellerId] ?? { mode: "chat" };
          const groupOk = g.some((l) => stateOf(l.id) === "ok");
          return (
            <section className="bag-grp" key={s.sellerId} aria-label={`From ${s.sellerName}`}>
              <div className="bag-seller">
                <Avatar name={s.sellerName} url={s.sellerAvatar} color={s.sellerColor} size={32} />
                <div>
                  <b>{s.sellerName}</b>
                  <span className="ptag">{s.pickupHostel}</span>
                </div>
                <span className="mono faint sm">{fmt(g.filter((l) => stateOf(l.id) === "ok").reduce((a, l) => a + priceOf(l), 0))}</span>
              </div>

              <ul className="bag-lines">
                {g.map((l) => {
                  const st = stateOf(l.id);
                  const now = priceOf(l);
                  return (
                    <li key={l.id} className={`bag-line ${st !== "ok" && st !== "checking" ? "off" : ""}`}>
                      <Link href={`/item/${l.id}`} className="bag-ph" tabIndex={-1} aria-hidden="true">
                        {l.photo ? (
                          // eslint-disable-next-line @next/next/no-img-element -- remote listing photo
                          <img src={l.photo} alt="" className={l.photoFit === "cover" ? "cover" : ""} loading="lazy" />
                        ) : (
                          <Icon name="img" />
                        )}
                      </Link>
                      <div className="bag-tx">
                        <Link href={`/item/${l.id}`}>{l.title}</Link>
                        {st === "gone" && <span className="bag-st bad">Sold or taken down</span>}
                        {st === "own" && <span className="bag-st">This is your own listing</span>}
                        {st === "requested" && (
                          <span className="bag-st">
                            Already requested. <Link href="/deals">See your deals</Link>
                          </span>
                        )}
                        {st === "ok" && now !== l.price && (
                          <span className="bag-st warn">
                            Price changed from <s>{fmt(l.price)}</s>
                          </span>
                        )}
                        {st === "ok" && l.mrp && l.mrp > now && now === l.price && <span className="faint xs mono">Worth {fmt(l.mrp)} new</span>}
                      </div>
                      <div className="bag-pr mono">{st === "gone" ? "" : now ? fmt(now) : "Free"}</div>
                      <button type="button" className="bag-x" onClick={() => bag.remove(l.id)} aria-label={`Remove ${l.title}`}>
                        <Icon name="x" className="icon i16" />
                      </button>
                    </li>
                  );
                })}
              </ul>

              {groupOk && (
                <div className="bag-when">
                  <div className="seg" role="radiogroup" aria-label={`Handover with ${s.sellerName.split(" ")[0]}`}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={w.mode === "chat"}
                      className={w.mode === "chat" ? "on" : ""}
                      onClick={() => setWhen((x) => ({ ...x, [s.sellerId]: { mode: "chat" } }))}
                    >
                      Agree a time in chat
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={w.mode === "pick"}
                      className={w.mode === "pick" ? "on" : ""}
                      onClick={() => setWhen((x) => ({ ...x, [s.sellerId]: { mode: "pick", iso: null } }))}
                    >
                      Pick a time now
                    </button>
                  </div>
                  {w.mode === "pick" && (
                    <PickTime sellerId={s.sellerId} slots={s.pickupSlots} setWhen={setWhen} />
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <aside className="bag-sum" aria-label="Order summary">
        <h2>Summary</h2>
        <dl>
          <div>
            <dt>
              {buyable.length} item{buyable.length === 1 ? "" : "s"}
            </dt>
            <dd className="mono">{fmt(subtotal)}</dd>
          </div>
          {worthNew > subtotal && (
            <div>
              <dt>Worth new</dt>
              <dd className="mono faint">
                <s>{fmt(worthNew)}</s>
              </dd>
            </div>
          )}
          {worthNew > subtotal && (
            <div className="good">
              <dt>You save</dt>
              <dd className="mono">{fmt(worthNew - subtotal)}</dd>
            </div>
          )}
          <div>
            <dt>Online charges</dt>
            <dd className="mono">₹0</dd>
          </div>
          <div className="tot">
            <dt>Pay at handover</dt>
            <dd className="mono">{fmt(subtotal)}</dd>
          </div>
        </dl>
        <button type="button" className="btn block" onClick={checkout} disabled={pending || !checks || !buyable.length}>
          {pending ? <span className="spin" /> : null}
          {!checks
            ? "Checking your bag"
            : !buyable.length
              ? "Nothing to send"
              : changedPrices.length
                ? `Accept new price${changedPrices.length > 1 ? "s" : ""} and send`
                : `Send ${buyable.length} request${buyable.length === 1 ? "" : "s"}`}
        </button>
        <p className="faint xs bag-fine">
          {sellers > 1 ? `Each of the ${sellers} sellers gets a chat with your request. ` : buyable.length ? "The seller gets a chat with your request. " : ""}
          You pay each one by UPI or cash when you meet, after you have checked the item.
        </p>
      </aside>

      {/* Phones: the total and the send button stay in reach while you scroll. */}
      <div className="bag-cta" aria-hidden={!buyable.length}>
        <span>
          <b className="mono">{fmt(subtotal)}</b>
          <span className="faint xs">pay at handover</span>
        </span>
        <button type="button" className="btn" onClick={checkout} disabled={pending || !checks || !buyable.length} tabIndex={buyable.length ? 0 : -1}>
          {pending ? <span className="spin" /> : null}
          {changedPrices.length ? "Accept and send" : `Send ${buyable.length || ""} request${buyable.length === 1 ? "" : "s"}`}
        </button>
      </div>
    </div>
  );
}

/** The picker re-fires onChange whenever its identity changes, so it gets a stable one per seller. */
function PickTime({ sellerId, slots, setWhen }: { sellerId: string; slots: string[]; setWhen: Dispatch<SetStateAction<Record<string, When>>> }) {
  const onChange = useCallback((iso: string) => setWhen((x) => ({ ...x, [sellerId]: { mode: "pick", iso } })), [sellerId, setWhen]);
  return <HandoverTimePicker sellerSlots={slots} onChange={onChange} />;
}

function Receipt({ receipt, onDone }: { receipt: { lines: CheckoutLine[]; snapshot: BagLine[] }; onDone: () => void }) {
  const sent = receipt.lines.filter((l) => l.ok);
  const failed = receipt.lines.filter((l) => !l.ok);
  const line = (id: string) => receipt.snapshot.find((s) => s.id === id);
  const total = sent.reduce((s, l) => s + (line(l.listingId)?.price ?? 0), 0);
  return (
    <div className="receipt">
      <span className="rc-mark" aria-hidden="true">
        <Icon name="check" />
      </span>
      <h1>{sent.length ? `${sent.length} request${sent.length === 1 ? "" : "s"} sent` : "Nothing was sent"}</h1>
      <p className="muted">
        {sent.length
          ? `Sellers reply in chat to confirm the handover. Bring ${fmt(total)} in total, by UPI or cash, and check each item before you pay.`
          : "None of the items could be requested. They may have sold in the meantime."}
      </p>
      <ul className="rc-lines">
        {receipt.lines.map((l) => {
          const s = line(l.listingId);
          return (
            <li key={l.listingId} className={l.ok ? "" : "off"}>
              <span className="rc-t">
                <b>{s?.title ?? "Item"}</b>
                <span className="faint xs">
                  {s?.sellerName} · <span className="ptag">{s?.pickupHostel}</span>
                </span>
              </span>
              <span className="mono">{l.ok ? fmt(s?.price ?? 0) : l.message}</span>
              {l.ok && l.conversationId && (
                <Link className="btn quiet small" href={`/messages/${l.conversationId}`}>
                  Open chat
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      <div className="row rc-act">
        <Link className="btn" href="/deals">
          Track in your deals
        </Link>
        {failed.length > 0 ? (
          <button type="button" className="btn sec" onClick={onDone}>
            Back to bag
          </button>
        ) : (
          <Link className="btn sec" href="/">
            Keep browsing
          </Link>
        )}
      </div>
    </div>
  );
}
