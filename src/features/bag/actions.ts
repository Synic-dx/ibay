"use server";
/**
 * FEATURE: Bag checkout [RUBRIC:EXTRA]
 * WHAT: checkBag()    re-reads every bag line from the database: still for sale?
 *                     current price? already requested by you? your own item?
 *       checkoutBag() sends one handover request per line by reusing
 *                     requestBuy() (the same path as "Buy now"), with the
 *                     handover time picked for that seller. Nothing is charged:
 *                     the buyer pays each seller by UPI or cash at handover.
 * WHY reuse requestBuy: one code path creates deals, OTPs, chats and
 *       notifications, so the bag can't drift from "Buy now".
 */
import { z } from "zod";
import { getViewer } from "@/lib/auth/session";
import { db } from "@/lib/supabase/server";
import { fail, invalid, ok, type ActionResult } from "@/lib/action-result";
import { requestBuy } from "@/features/deals/actions";

export type BagCheck = {
  id: string;
  /** "ok" can be bought; anything else is shown on the line and blocks it. */
  state: "ok" | "gone" | "own" | "requested";
  price: number;
  title: string;
};

const ids = z.array(z.uuid()).max(20);

export async function checkBag(listingIds: string[]): Promise<ActionResult<BagCheck[]>> {
  const parsed = ids.safeParse(listingIds);
  if (!parsed.success) return fail("Your bag has an invalid item. Remove it and try again.");
  if (!parsed.data.length) return ok([]);
  const viewer = await getViewer();

  const { data: rows, error } = await db()
    .from("listings")
    .select("id,title,price,mode,status,deleted_at,seller_id")
    .in("id", parsed.data);
  if (error) return fail("Couldn't check your bag. Try again.");

  let requested = new Set<string>();
  if (viewer) {
    const { data: txs } = await db()
      .from("transactions")
      .select("listing_id")
      .eq("buyer_id", viewer.id)
      .in("listing_id", parsed.data);
    requested = new Set((txs ?? []).map((t) => t.listing_id as string));
  }

  const byId = new Map((rows ?? []).map((r) => [r.id as string, r]));
  return ok(
    parsed.data.map((id): BagCheck => {
      const r = byId.get(id);
      if (!r || r.deleted_at || r.status !== "active" || r.mode !== "sell") return { id, state: "gone", price: r?.price ?? 0, title: r?.title ?? "" };
      if (viewer && r.seller_id === viewer.id) return { id, state: "own", price: r.price, title: r.title };
      if (requested.has(id)) return { id, state: "requested", price: r.price, title: r.title };
      return { id, state: "ok", price: r.price, title: r.title };
    }),
  );
}

const checkoutSchema = z
  .array(
    z.object({
      listingId: z.uuid(),
      /** ISO time picked for this seller's handover, or null for "ask in chat". */
      scheduledAt: z.iso.datetime().nullable(),
      /** The price the buyer saw. If the seller changed it since, we stop and show the new one. */
      seenPrice: z.number().int().min(0),
    }),
  )
  .min(1, "Your bag is empty.")
  .max(20, "That's more than 20 items. Split it into two checkouts.");

export type CheckoutLine = { listingId: string; ok: boolean; message: string; conversationId: string | null };

export async function checkoutBag(input: z.input<typeof checkoutSchema>): Promise<ActionResult<{ lines: CheckoutLine[]; sent: number }>> {
  const viewer = await getViewer();
  if (!viewer) return fail("Sign in to check out.", undefined, "AUTH");
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  // Re-check right before sending, so a price change or a sale in the last
  // few minutes is caught here and not at the handover.
  const check = await checkBag(parsed.data.map((l) => l.listingId));
  if (!check.ok) return check;
  const state = new Map(check.data.map((c) => [c.id, c]));
  const changed = parsed.data.filter((l) => {
    const c = state.get(l.listingId);
    return c?.state === "ok" && c.price !== l.seenPrice;
  });
  if (changed.length) {
    return fail(
      changed.length === 1 ? "A price in your bag just changed. Check it and confirm again." : `${changed.length} prices in your bag just changed. Check them and confirm again.`,
      undefined,
      "PRICE_CHANGED",
    );
  }

  const lines: CheckoutLine[] = [];
  // One at a time: each request opens a chat and notifies the seller, and
  // running them in order keeps the seller's notifications in a sane order.
  for (const l of parsed.data) {
    const c = state.get(l.listingId);
    if (c?.state !== "ok") {
      lines.push({
        listingId: l.listingId,
        ok: false,
        message: c?.state === "requested" ? "Already requested" : c?.state === "own" ? "Your own listing" : "No longer available",
        conversationId: null,
      });
      continue;
    }
    const r = await requestBuy(l.listingId, l.scheduledAt);
    lines.push(
      r.ok
        ? { listingId: l.listingId, ok: true, message: "Request sent", conversationId: r.data.conversationId }
        : { listingId: l.listingId, ok: false, message: r.formError ?? "Couldn't send", conversationId: null },
    );
  }
  const sent = lines.filter((l) => l.ok).length;
  return ok({ lines, sent }, sent ? `${sent} request${sent > 1 ? "s" : ""} sent` : "Nothing was sent");
}
