export function formatInrExact(amount: number): string {
  const rounded = Math.round(amount);
  const absVal = Math.abs(rounded);
  const formatted = new Intl.NumberFormat('en-IN').format(absVal);
  return rounded < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function formatInrLakhs(amountInr: number, decimals = 1): string {
  const lakhs = amountInr / 100000;
  return `₹${lakhs.toFixed(decimals)} lakh`;
}

export function formatInrCompactL(amountInr: number): string {
  const lakhs = amountInr / 100000;
  return `₹${lakhs.toFixed(1)}L`;
}

export function parseInrInput(value: string): number {
  const cleaned = value.replace(/[^0-9.]/g, '');
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}
