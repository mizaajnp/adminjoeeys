export interface RecentWebOrderEntry {
  orderId: string;
  token: string;
  productName: string;
  quantity: number;
  totalAmount: number;
  createdAt: number;
}

const STORAGE_KEY = "j0eeys_web_orders_v1";
const MAX_ENTRIES = 10;

export function loadRecentWebOrders(): RecentWebOrderEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentWebOrderEntry =>
        Boolean(item) &&
        typeof item.orderId === "string" &&
        typeof item.token === "string" &&
        typeof item.productName === "string" &&
        typeof item.quantity === "number" &&
        typeof item.totalAmount === "number" &&
        typeof item.createdAt === "number"
    );
  } catch {
    return [];
  }
}

export function saveRecentWebOrder(entry: RecentWebOrderEntry): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadRecentWebOrders().filter((item) => item.orderId !== entry.orderId);
    const next = [entry, ...existing].slice(0, MAX_ENTRIES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function removeRecentWebOrder(orderId: string): RecentWebOrderEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const next = loadRecentWebOrders().filter((item) => item.orderId !== orderId);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}
