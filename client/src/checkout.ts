import { useEffect } from "react";
import { useData, type Order, type Unit } from "./api";

export function groupBasket<T extends Pick<Unit, "storeId" | "checkoutOrderId">>(items: T[]) {
  const pending = new Map<string, T[]>(),
    fresh = new Map<string, T[]>();
  for (const unit of items) {
    const groups = unit.checkoutOrderId ? pending : fresh;
    const id = unit.checkoutOrderId || unit.storeId;
    const group = groups.get(id);
    if (group) group.push(unit);
    else groups.set(id, [unit]);
  }
  return { pending, fresh };
}

export function liveHold(
  order: Pick<Order, "status" | "checkoutProtectedUntil">,
): order is typeof order & { checkoutProtectedUntil: string } {
  return (
    order.status === "PAYMENT_PENDING" &&
    !!order.checkoutProtectedUntil &&
    Date.parse(order.checkoutProtectedUntil) > Date.now()
  );
}
export const deskPayable = (
  order: Pick<Order, "paymentMethod" | "status" | "checkoutProtectedUntil">,
) => order.paymentMethod === "DESK" && liveHold(order);

export function useOrderFeed(poll = false) {
  const feed = useData<Order[]>("/orders", true);
  const { data, reload } = feed;
  useEffect(() => {
    const deadlines = (data || [])
      .filter(deskPayable)
      .map((o) => Date.parse(o.checkoutProtectedUntil!));
    const delay = Math.min(
      poll ? 5000 : Infinity,
      ...deadlines.map((t) => Math.max(0, t - Date.now()) + 50),
    );
    if (!Number.isFinite(delay)) return;
    const timer = setTimeout(reload, delay);
    return () => clearTimeout(timer);
  }, [data, reload, poll, feed.loading]);
  return feed;
}
