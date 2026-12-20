/** Icon names stored with a category, with the label shown when choosing one. */
export const categoryIcons: Array<[string, string]> = [
  ["shopping-cart", "🛒  Shopping"],
  ["home", "🏠  Home"],
  ["car", "🚗  Transport"],
  ["utensils", "🍽️  Food"],
  ["heart", "❤️  Health"],
  ["briefcase", "💼  Work"],
  ["graduation-cap", "🎓  Education"],
  ["film", "🎬  Entertainment"],
  ["plane", "✈️  Travel"],
  ["gift", "🎁  Gifts"],
  ["wallet", "👛  Personal"],
  ["more-horizontal", "•••  Other"],
];

export function categoryEmoji(icon: string | null): string | null {
  const label = categoryIcons.find(([name]) => name === icon)?.[1];
  // The plain dots of "Other" say nothing on their own.
  return label && icon !== "more-horizontal" ? label.split(/\s+/)[0] : null;
}
