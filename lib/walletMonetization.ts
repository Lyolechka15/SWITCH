export const approvedPackages = [
  { hours: 1, price_minor: 19_900 }, { hours: 3, price_minor: 54_900 },
  { hours: 5, price_minor: 84_900 }, { hours: 10, price_minor: 149_000 },
];
export const weeklyCooldownMs = 7 * 24 * 60 * 60 * 1_000;

export function packageSavings(hours: number, price: number, single: number) {
  return Math.max(0, Math.round((1 - price / (hours * single)) * 100));
}
