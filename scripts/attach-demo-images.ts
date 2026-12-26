/**
 * Attach the demo pictures in /public/demo to the demo products (development only; safe to re-run).
 *   npm run db:seed:demo   (runs this automatically)
 * The pictures are low-resolution crops of the project's UI mockups: placeholders for the demo, not product photos.
 */
import postgres from "postgres";

const RULES: [pattern: string, file: string][] = [
  ["%کتری%", "kettle"],
  ["%هدفون%", "earbuds"],
  ["%سرخ%", "airfryer"],
  ["%کوله%", "backpack"],
  ["%کفش%", "shoes"],
  ["%جاروبرقی%", "vacuum"],
  ["%مخلوط%", "blender"],
  ["%ماگ%", "mug"],
  ["%گوشی%", "phone"],
  ["%پاوربانک%", "powerbank"],
  ["%ساعت هوشمند%", "watch"],
  ["%قابلمه%", "cookware"],
  ["%مایکروویو%", "microwave"],
  ["%کت‌وشلوار%", "suit"],
  ["%سشوار%", "hairdryer"],
  ["%فشارسنج%", "pressure"],
  ["%چادر%", "tent"],
  ["%دوچرخه%", "bike"],
  ["%اسپیکر%", "speaker"],
  ["%تلویزیون%", "tv"],
];

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // rely on the real environment
  }
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set.");
    process.exit(1);
  }
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    let attached = 0;
    for (const [pattern, file] of RULES) {
      const rows = await sql`
        INSERT INTO product_media (product_id, url, alt_text, sort_order)
        SELECT p.id, ${`/demo/${file}.jpg`}, p.title, 0
        FROM products p
        WHERE p.is_demo = true AND p.title LIKE ${pattern}
          AND NOT EXISTS (SELECT 1 FROM product_media m WHERE m.product_id = p.id)
        RETURNING id`;
      attached += rows.length;
    }
    console.log(`Demo pictures attached to ${attached} product(s).`);
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  console.error("Failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
