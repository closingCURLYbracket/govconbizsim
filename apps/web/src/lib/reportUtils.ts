/** Shared report utilities used across report pages */

export function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function pct(v: number | null | undefined): string {
  if (v == null) return "—";
  return `${v.toFixed(1)}%`;
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Traffic light: green if value meets/exceeds target (or under if !higherIsBetter) */
export function trafficLight(
  actual: number | null,
  green: number,
  amber: number,
  higherIsBetter = true
): "green" | "amber" | "red" {
  if (actual == null) return "red";
  if (higherIsBetter) {
    if (actual >= green) return "green";
    if (actual >= amber) return "amber";
    return "red";
  }
  // Lower is better
  if (actual <= green) return "green";
  if (actual <= amber) return "amber";
  return "red";
}

export const TRAFFIC_STYLES = {
  green: "bg-emerald-900/50 text-emerald-300",
  amber: "bg-amber-900/50 text-amber-300",
  red: "bg-red-900/50 text-red-300",
} as const;

/** Download data as CSV file */
export function downloadCSV(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const escape = (v: string | number | null | undefined) => {
    if (v == null) return "";
    const s = String(v);
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const csv = [
    headers.map(escape).join(","),
    ...rows.map((row) => row.map(escape).join(",")),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
