import type { PaymentFailed } from "@op/events";
import { pool } from "../db/pool";

export async function handlePaymentFailed(event: PaymentFailed) {
  const { orderId } = event.data;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const dedupe = await client.query(
      `INSERT INTO processed_messages (message_id) VALUES ($1)
       ON CONFLICT DO NOTHING`,
      [event.id]
    );
    if (dedupe.rowCount === 0) {
      await client.query("ROLLBACK");
      console.log(`duplicate event ${event.id}, skipping`);
      return;
    }

    // Mark reservations released and fetch what to give back, in one step.
    const { rows } = await client.query(
      `UPDATE reservations SET released = true
       WHERE order_id = $1 AND released = false
       RETURNING sku, quantity`,
      [orderId]
    );

    // Sorted so concurrent transactions lock stock rows in the same order.
    rows.sort((a, b) => a.sku.localeCompare(b.sku));

    for (const row of rows) {
      await client.query(
        `UPDATE stock SET available = available + $2 WHERE sku = $1`,
        [row.sku, row.quantity]
      );
    }

    await client.query("COMMIT");
    console.log(
      `order ${orderId}: released ${rows.length} reservation(s) after payment failure`
    );
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}