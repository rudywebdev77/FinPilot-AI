export type SpendingTimeframe = "today" | "daily" | "weekly" | "monthly" | "yearly";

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

  if (timeframe === "today") {
    const now = new Date();
    const todayKey = toUtcDayKey(now);
    const localTodayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")}`;

    const slots = [
      { key: "00", label: "12 AM", startHour: 0, endHour: 4 },
      { key: "04", label: "4 AM", startHour: 4, endHour: 8 },
      { key: "08", label: "8 AM", startHour: 8, endHour: 12 },
      { key: "12", label: "12 PM", startHour: 12, endHour: 16 },
      { key: "16", label: "4 PM", startHour: 16, endHour: 20 },
      { key: "20", label: "8 PM", startHour: 20, endHour: 24 },
    ];

    const buckets = slots.map((s) => ({
      key: `${localTodayKey}-${s.key}`,
      label: s.label,
      spend: 0,
      invoices: 0,
      startHour: s.startHour,
      endHour: s.endHour,
    }));

    for (const inv of invoices) {
      if (inv.status === "rejected") continue;
      const invDate = inv.invoiceDate ? new Date(inv.invoiceDate) : null;
      const createdDate = inv.createdAt ? new Date(inv.createdAt) : null;
      const validInvDate = invDate && !isNaN(invDate.getTime()) ? invDate : null;
      const validCreatedDate = createdDate && !isNaN(createdDate.getTime()) ? createdDate : null;

      const isToday = (d: Date | null) => {
        if (!d) return false;
        const dUtcKey = toUtcDayKey(d);
        const dLocalKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
          2,
          "0"
        )}-${String(d.getDate()).padStart(2, "0")}`;
        return dUtcKey === todayKey || dLocalKey === localTodayKey;
      };

      const createdToday = isToday(validCreatedDate);
      const invoicedToday = isToday(validInvDate);
      if (!createdToday && !invoicedToday) continue;

      const timeRef = createdToday ? validCreatedDate! : validInvDate!;
      const hr = timeRef.getHours();
      const target = buckets.find((b) => hr >= b.startHour && hr < b.endHour) || buckets[0];
      target.spend += Number(inv.totalAmount) || 0;
      target.invoices += 1;
    }

    return buckets.map(({ key, label, spend, invoices: count }) => ({
      key,
      label,
      spend,
      invoices: count,
    }));
  }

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

    if (anchorYear - earliestYear > 2 && totals.size > 0) {
      return [...totals.entries()]
        .sort(([a], [b]) => a - b)
        .map(([y, bucket]) => ({
          key: String(y),
          label: String(y),
          spend: Number(bucket.spend.toFixed(2)),
          invoices: bucket.invoices,
        }));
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
