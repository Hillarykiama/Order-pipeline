import { pool } from "./pool";

async function main() {
  await pool.query(
    `INSERT INTO stock (sku, available) VALUES
       ('SKU-1', 100),
       ('SKU-2', 50),
       ('SKU-3', 5)
     ON CONFLICT (sku) DO NOTHING`
  );
  console.log("seed complete");
  await pool.end();
}

main().catch((err) => {
  console.error("seed failed", err);
  process.exit(1);
});