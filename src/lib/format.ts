const wholeDollarFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

const centsFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—"
  return Number.isInteger(value) ? wholeDollarFormatter.format(value) : centsFormatter.format(value)
}

const rupeeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

/** Deal values (leads, clients, pipeline) are in rupees, with Indian digit
 * grouping (₹1,50,000). Pricing tiers still use formatCurrency (USD). */
export function formatRupees(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—"
  return rupeeFormatter.format(value)
}

/** Renders a price range ("$1,500–$3,000") when both ends are set, a single
 * amount when only `min` is set, and "—" when neither is. */
export function formatCurrencyRange(
  min: number | null | undefined,
  max: number | null | undefined,
): string {
  if (min == null) return "—"
  if (max == null || max === min) return formatCurrency(min)
  return `${formatCurrency(min)}–${formatCurrency(max)}`
}
