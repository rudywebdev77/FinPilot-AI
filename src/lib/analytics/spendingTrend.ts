export type SpendingTimeframe = "daily" | "weekly" | "monthly" | "yearly";

export interface SpendingTrendPoint {
  key: string;
  label: string;
  spend: number;
  invoices: number;
}

interface InvoiceLike {
  invoiceDate?: string | Date;
  createdAt?: string | Date;
  totalAmount?: number;
  status?: string;
}

function getValidInvoiceDate(inv: InvoiceLike): Date | null {
  const raw = inv.invoiceDate || inv.createdAt;
  if (!raw) return null;
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

function getUtcWeekStart(d: Date): Date {
  const day = d.getUTCDay();
  const diffToMonday = (day + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diffToMonday));
}

function toUtcDayKey(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toUtcMonthKey(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function computeSpendingTrend(
  invoices: InvoiceLike[],
  timeframe: SpendingTimeframe
): SpendingTrendPoint[] {
  const validEntries = invoices
    .filter((inv) => inv.status !== "rejected")
    .map((inv) => ({
      date: getValidInvoiceDate(inv),
      amount: Number(inv.totalAmount) || 0,
    }))
    .filter((entry): entry is { date: Date; amount: number } => entry.date !== null);

  const anchorDate =
    validEntries.length > 0
      ? new Date(Math.max(...validEntries.map((e) => e.date.getTime())))
      : new Date();

  const earliestDate =
    validEntries.length > 0
      ? new Date(Math.min(...validEntries.map((e) => e.date.getTime())))
      : anchorDate;

  const anchorYear = anchorDate.getUTCFullYear();
  const anchorMonth = anchorDate.getUTCMonth();
  const anchorDay = anchorDate.getUTCDate();
  const spansMultipleYears = earliestDate.getUTCFullYear() !== anchorYear;

  if (timeframe === "daily") {
    const totals = new Map<string, { spend: number; invoices: number; date: Date }>();
    for (const { date, amount } of validEntries) {
      const key = toUtcDayKey(date);
      const curr = totals.get(key) || {
        spend: 0,
        invoices: 0,
        date: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())),
      };
      curr.spend += amount;
      curr.invoices += 1;
      totals.set(key, curr);
    }

    const daySpan = Math.round((anchorDate.getTime() - earliestDate.getTime()) / 86400000);
    if (daySpan > 14 && totals.size > 0) {
      return [...totals.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-15)
        .map(([key, bucket]) => ({
          key,
          label: bucket.date.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: spansMultipleYears ? "2-digit" : undefined,
            timeZone: "UTC",
          }),
          spend: Number(bucket.spend.toFixed(2)),
          invoices: bucket.invoices,
        }));
    }

    const points: SpendingTrendPoint[] = [];
    for (let i = 14; i >= 0; i--) {
      const d = new Date(Date.UTC(anchorYear, anchorMonth, anchorDay - i));
      const key = toUtcDayKey(d);
      const bucket = totals.get(key) || { spend: 0, invoices: 0 };
      points.push({
        key,
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
        spend: Number(bucket.spend.toFixed(2)),
        invoices: bucket.invoices,
      });
    }
    return points;
  }

  if (timeframe === "weekly") {
    const totals = new Map<string, { spend: number; invoices: number; date: Date }>();
    for (const { date, amount } of validEntries) {
      const ws = getUtcWeekStart(date);
      const key = toUtcDayKey(ws);
      const curr = totals.get(key) || { spend: 0, invoices: 0, date: ws };
      curr.spend += amount;
      curr.invoices += 1;
      totals.set(key, curr);
    }

    const weekSpan = Math.round((anchorDate.getTime() - earliestDate.getTime()) / (7 * 86400000));
    if (weekSpan > 7 && totals.size > 0) {
      return [...totals.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-12)
        .map(([key, bucket]) => ({
          key,
          label: bucket.date.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: spansMultipleYears ? "2-digit" : undefined,
            timeZone: "UTC",
          }),
          spend: Number(bucket.spend.toFixed(2)),
          invoices: bucket.invoices,
        }));
    }

    const anchorWeekStart = getUtcWeekStart(anchorDate);
    const points: SpendingTrendPoint[] = [];
    for (let i = 7; i >= 0; i--) {
      const d = new Date(
        Date.UTC(
          anchorWeekStart.getUTCFullYear(),
          anchorWeekStart.getUTCMonth(),
          anchorWeekStart.getUTCDate() - i * 7
        )
      );
      const key = toUtcDayKey(d);
      const bucket = totals.get(key) || { spend: 0, invoices: 0 };
      points.push({
        key,
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
        spend: Number(bucket.spend.toFixed(2)),
        invoices: bucket.invoices,
      });
    }
    return points;
  }

  if (timeframe === "yearly") {
    const totals = new Map<number, { spend: number; invoices: number }>();
    let earliestYear = anchorYear;
    for (const { date, amount } of validEntries) {
      const y = date.getUTCFullYear();
      if (y < earliestYear) earliestYear = y;
      const curr = totals.get(y) || { spend: 0, invoices: 0 };
      curr.spend += amount;
      curr.invoices += 1;
      totals.set(y, curr);
    }

    const startYear = Math.min(earliestYear, anchorYear - 2);
    const points: SpendingTrendPoint[] = [];
    for (let y = startYear; y <= anchorYear; y++) {
      const bucket = totals.get(y) || { spend: 0, invoices: 0 };
      points.push({
        key: String(y),
        label: String(y),
        spend: Number(bucket.spend.toFixed(2)),
        invoices: bucket.invoices,
      });
    }
    return points;
  }

  // Monthly
  const totals = new Map<string, { spend: number; invoices: number; date: Date }>();
  for (const { date, amount } of validEntries) {
    const key = toUtcMonthKey(date);
    const curr = totals.get(key) || {
      spend: 0,
      invoices: 0,
      date: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)),
    };
    curr.spend += amount;
    curr.invoices += 1;
    totals.set(key, curr);
  }

  const monthSpan =
    (anchorYear - earliestDate.getUTCFullYear()) * 12 +
    (anchorMonth - earliestDate.getUTCMonth());

  if (monthSpan > 5 && totals.size > 0) {
    return [...totals.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([key, bucket]) => ({
        key,
        label: bucket.date.toLocaleDateString("en-US", {
          month: "short",
          year: spansMultipleYears ? "2-digit" : undefined,
          timeZone: "UTC",
        }),
        spend: Number(bucket.spend.toFixed(2)),
        invoices: bucket.invoices,
      }));
  }

  const startMonthDate = new Date(Date.UTC(anchorYear, anchorMonth - 5, 1));
  const windowSpansYears = startMonthDate.getUTCFullYear() !== anchorYear;

  const points: SpendingTrendPoint[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(anchorYear, anchorMonth - i, 1));
    const key = toUtcMonthKey(d);
    const bucket = totals.get(key) || { spend: 0, invoices: 0 };
    points.push({
      key,
      label: d.toLocaleDateString("en-US", {
        month: "short",
        year: windowSpansYears ? "2-digit" : undefined,
        timeZone: "UTC",
      }),
      spend: Number(bucket.spend.toFixed(2)),
      invoices: bucket.invoices,
    });
  }
  return points;
}
