/**
 * DEV-452 (PM preview 11/29): the total to sell must fill at least one box of the smallest option.
 * Returns the message for the total-quantity field, or null when it is fine.
 */
export function kgProblem(kg: number | null, options: { weightKg: number }[]): string | null {
  if (!kg || kg <= 0) return "판매할 총 물량을 적어 주세요.";
  const smallest = Math.min(...options.map((o) => o.weightKg).filter((w) => w > 0));
  if (Number.isFinite(smallest) && kg < smallest) return `판매할 총 물량이 가장 작은 옵션(${smallest}kg)보다 적어요.`;
  return null;
}
