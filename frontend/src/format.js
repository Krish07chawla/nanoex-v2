// Small helpers to show money, percentages and times (Indian formats).

export const money = (n, digits = 2) => {
  const value = Number(n ?? 0);
  const text = Math.abs(value).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return (value < 0 ? "−₹" : "₹") + text;
};

// ₹1.2L, ₹3.4Cr style for big numbers in cards
export const compactMoney = (n) => {
  const value = Number(n ?? 0);
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)}L`;
  return money(value, abs >= 1000 ? 0 : 2);
};

export const signedMoney = (n) => (Number(n) > 0 ? "+" : "") + money(n);

export const num = (n, digits = 2) =>
  Number(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const percent = (n) => `${n > 0 ? "+" : ""}${Number(n ?? 0).toFixed(2)}%`;

// "up" for profit, "down" for loss, "" for zero
export const tone = (n) => (n > 0 ? "up" : n < 0 ? "down" : "");

// The server sends UTC times. Add "Z" when it is missing so the browser knows.
export const toDate = (iso) => new Date(/[zZ]$|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + "Z");

export const timeText = (iso) =>
  iso ? toDate(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "–";

export const dateTimeText = (iso) =>
  iso ? toDate(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–";

export const dateText = (iso) =>
  iso ? toDate(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "–";

export function ago(iso) {
  if (!iso) return "never";
  const seconds = (Date.now() - toDate(iso).getTime()) / 1000;
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  return `${Math.floor(seconds / 86400)} d ago`;
}

export const orderTypeText = { MARKET: "Market", LIMIT: "Limit", STOP_LOSS: "Stop-loss", TRAILING_STOP: "Trailing stop" };
