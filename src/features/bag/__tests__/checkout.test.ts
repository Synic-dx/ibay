/**
 * Bag checkout: re-checks every line on the server, refuses stale prices, skips
 * lines that can't be bought, and sends one requestBuy() per buyable line.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

let viewer: { id: string; name: string; hostel: string } | null = { id: "buyer-1", name: "Aditi Sharma", hostel: "SR 18" };
vi.mock("@/lib/auth/session", () => ({ getViewer: vi.fn(() => Promise.resolve(viewer)) }));

const requestBuy = vi.fn();
vi.mock("@/features/deals/actions", () => ({ requestBuy: (...a: unknown[]) => requestBuy(...a) }));

// Fake tables: listings and the buyer's existing transactions.
let listings: Record<string, unknown>[] = [];
let txs: Record<string, unknown>[] = [];
vi.mock("@/lib/supabase/server", () => ({
  db: () => ({
    from: (table: string) => {
      const rows = table === "listings" ? listings : txs;
      const q = {
        select: () => q,
        eq: () => q,
        in: (_c: string, ids: string[]) => {
          const key = table === "listings" ? "id" : "listing_id";
          return Promise.resolve({ data: rows.filter((r) => ids.includes(r[key] as string)), error: null });
        },
      };
      return q;
    },
  }),
}));

import { checkBag, checkoutBag } from "../actions";

const A = "a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c81";
const B = "a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c82";
const C = "a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c83";
const D = "a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c84";
const row = (id: string, extra: Record<string, unknown> = {}) => ({ id, title: `Item ${id.slice(-1)}`, price: 200, mode: "sell", status: "active", deleted_at: null, seller_id: "seller-1", ...extra });

describe("bag checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    viewer = { id: "buyer-1", name: "Aditi Sharma", hostel: "SR 18" };
    listings = [];
    txs = [];
    requestBuy.mockResolvedValue({ ok: true, data: { conversationId: "conv-1" } });
  });

  it("labels every line: buyable, sold, your own, already requested", async () => {
    listings = [row(A), row(B, { status: "sold" }), row(C, { seller_id: "buyer-1" }), row(D)];
    txs = [{ listing_id: D }];
    const r = await checkBag([A, B, C, D]);
    expect(r.ok && r.data.map((c) => c.state)).toEqual(["ok", "gone", "own", "requested"]);
  });

  it("treats rentals and auctions as not buyable from the bag", async () => {
    listings = [row(A, { mode: "rent" }), row(B, { mode: "auction" })];
    const r = await checkBag([A, B]);
    expect(r.ok && r.data.every((c) => c.state === "gone")).toBe(true);
  });

  it("asks guests to sign in", async () => {
    viewer = null;
    const r = await checkoutBag([{ listingId: A, scheduledAt: null, seenPrice: 200 }]);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.code).toBe("AUTH");
    expect(requestBuy).not.toHaveBeenCalled();
  });

  it("stops before sending anything when a price changed", async () => {
    listings = [row(A, { price: 250 }), row(B)];
    const r = await checkoutBag([
      { listingId: A, scheduledAt: null, seenPrice: 200 },
      { listingId: B, scheduledAt: null, seenPrice: 200 },
    ]);
    expect(!r.ok && r.code).toBe("PRICE_CHANGED");
    expect(requestBuy).not.toHaveBeenCalled();
  });

  it("sends one request per buyable line with its handover time, and skips the rest", async () => {
    listings = [row(A), row(B, { status: "sold" })];
    const when = "2026-12-31T12:30:00.000Z";
    const r = await checkoutBag([
      { listingId: A, scheduledAt: when, seenPrice: 200 },
      { listingId: B, scheduledAt: null, seenPrice: 200 },
    ]);
    expect(r.ok).toBe(true);
    expect(requestBuy).toHaveBeenCalledTimes(1);
    expect(requestBuy).toHaveBeenCalledWith(A, when);
    expect(r.ok && r.data.sent).toBe(1);
    expect(r.ok && r.data.lines.find((l) => l.listingId === B)?.message).toBe("No longer available");
  });

  it("reports a request that failed inside requestBuy", async () => {
    listings = [row(A)];
    requestBuy.mockResolvedValue({ ok: false, formError: "This item is no longer available." });
    const r = await checkoutBag([{ listingId: A, scheduledAt: null, seenPrice: 200 }]);
    expect(r.ok && r.data.sent).toBe(0);
    expect(r.ok && r.data.lines[0].message).toBe("This item is no longer available.");
  });

  it("rejects bad input", async () => {
    const r = await checkoutBag([{ listingId: "nope", scheduledAt: null, seenPrice: 1 }]);
    expect(!r.ok && r.code).toBe("VALIDATION");
    const empty = await checkoutBag([]);
    expect(empty.ok).toBe(false);
  });
});
