import type {
  InventoryFailed,
  PaymentFailed,
  PaymentSucceeded,
} from "@op/events";
import { pool } from "../db/pool";

export type StatusEvent = PaymentSucceeded | PaymentFailed | InventoryFailed;

const STATUS_BY_EVENT = {
  "payment.succeeded": "PAID",
  "payment.failed": "PAYMENT_FAILED",
  "inventory.failed": "OUT_OF_STOCK",
} as const;

export async function handleStatusEvent(event: StatusEvent) {
  const status = STATUS_BY_EVENT[event.type];

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Skip events we've already handled.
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

    await client.query(
      `UPDATE orders SET status = $2, updated_at = now() WHERE id = $1`,
      [event.data.orderId, status]
    );

    await client.query("COMMIT");
    console.log(`order ${event.data.orderId}: status -> ${status}`);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}