import { pool } from "./pool";
import { SCHEMA_SQL } from "./schema";

async function main() {
  await pool.query(SCHEMA_SQL);
  console.log("migration complete");
  await pool.end();
}

main().catch((err) => {
  console.error("migration failed", err);
  process.exit(1);
});