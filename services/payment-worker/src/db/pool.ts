import { Pool } from "pg";

const connectionString =
  process.env.DATABASE_URL ??
  "postgres://app:app_password@localhost:5433/payments";

export const pool = new Pool({ connectionString });