const whole = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const exact = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

/** ₱85 for whole pesos, ₱85.50 otherwise. */
export function peso(cents: number): string {
  return cents % 100 === 0 ? whole.format(cents / 100) : exact.format(cents / 100);
}

/** Always two decimals, for amounts people must type exactly (₱235.00). */
export function pesoExact(cents: number): string {
  return exact.format(cents / 100);
}
