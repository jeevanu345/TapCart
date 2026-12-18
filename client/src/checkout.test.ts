import { it, expect } from "vitest";
import { groupBasket, deskPayable } from "./checkout";

it("keeps fresh units at different stores and protected orders separate", () => {
  const rows = [
    { storeId: "s" },
    { storeId: "t" },
    { storeId: "s", checkoutOrderId: "first" },
    { storeId: "s", checkoutOrderId: "second" },
    { storeId: "s", checkoutOrderId: "first" },
    { storeId: "s" },
  ];
  const { fresh, pending } = groupBasket(rows);
  expect([...fresh.values()]).toEqual([[rows[0], rows[5]], [rows[1]]]);
  expect([...pending.values()]).toEqual([[rows[2], rows[4]], [rows[3]]]);
});
it("excludes online payments and lost protections from desk totals", () => {
  const pending = {
    paymentMethod: "DESK",
    status: "PAYMENT_PENDING",
    checkoutProtectedUntil: new Date(Date.now() + 60000).toISOString(),
  } as const;
  expect(deskPayable(pending)).toBe(true);
  for (const time of ["invalid", new Date(0).toISOString(), new Date().toISOString()])
    expect(deskPayable({ ...pending, checkoutProtectedUntil: time })).toBe(false);
  expect(deskPayable({ ...pending, status: "COMPLETED" })).toBe(false);
  expect(deskPayable({ ...pending, paymentMethod: "CARD" })).toBe(false);
  expect(deskPayable({ ...pending, paymentMethod: "DEVELOPMENT" })).toBe(false);
  expect(deskPayable({ ...pending, checkoutProtectedUntil: null })).toBe(false);
});
