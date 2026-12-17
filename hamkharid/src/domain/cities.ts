/** Delivery cities: the 31 provincial capitals. A fixed list keeps filtering consistent. */
export const CITIES = [
  "تهران", "مشهد", "اصفهان", "شیراز", "تبریز", "کرج", "قم", "اهواز", "کرمانشاه", "ارومیه",
  "رشت", "زاهدان", "کرمان", "همدان", "یزد", "اردبیل", "بندرعباس", "اراک", "زنجان", "سنندج",
  "قزوین", "خرم‌آباد", "گرگان", "ساری", "بجنورد", "بیرجند", "ایلام", "شهرکرد", "بوشهر", "سمنان", "یاسوج",
] as const;

export type City = (typeof CITIES)[number];

export function isCity(value: string): value is City {
  return (CITIES as readonly string[]).includes(value);
}
