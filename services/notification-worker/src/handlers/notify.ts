import { randomUUID } from "node:crypto";
import type {
  InventoryFailed,
  PaymentFailed,
  PaymentSucceeded,
} from "@op/events";
import { pool } from "../db/pool";
import { sendNotification } from "../sender";

export type NotifiableEvent = PaymentSucceeded | PaymentFailed | InventoryFailed;

function buildMessage(event: NotifiableEvent): string {
  switch (event.type) {
    case "payment.succeeded":
      return `Payment received for order ${event.data.orderId}. We are preparing your order.`;
    case "payment.failed":
      return `Payment for order ${event.data.orderId} failed (${event.data.reason}). Your items were released, please try again.`;
    case "inventory.failed":
      return `Sorry, we could not reserve the items for order ${event.data.orderId}: ${event.data.reason}.`;
  }
}

export async function handleNotification(event: NotifiableEvent) {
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

    const message = buildMessage(event);
    await sendNotification(event.data.customerId, message);

    await client.query(
      `INSERT INTO notifications (id, order_id, customer_id, type, message)
       VALUES ($1, $2, $3, $4, $5)`,
      [randomUUID(), event.data.orderId, event.data.customerId, event.type, message]
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}