import {
  createEvent,
  InventoryReserved,
  PaymentFailed,
  PaymentSucceeded,
} from "@op/events";
import { randomUUID } from "node:crypto";
import { pool } from "../db/pool";
import { chargeCustomer } from "../provider";

export async function handleInventoryReserved(event: InventoryReserved) {
  const { orderId, customerId, totalAmount, currency } = event.data;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Idempotency: has this exact event been handled already?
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

    const result = await chargeCustomer({
      orderId,
      customerId,
      amount: totalAmount,
      currency,
    });

    let outcome: PaymentSucceeded | PaymentFailed;

    if (result.ok) {
      await client.query(
        `INSERT INTO payments (id, order_id, amount, currency, status)
         VALUES ($1, $2, $3, $4, 'SUCCEEDED')`,
        [result.paymentId, orderId, totalAmount, currency]
      );
           outcome = createEvent(
        "payment.succeeded",
        { orderId, customerId, paymentId: result.paymentId },
        event.correlationId
      );
    } else {
      await client.query(
        `INSERT INTO payments (id, order_id, amount, currency, status, failure_reason)
         VALUES ($1, $2, $3, $4, 'FAILED', $5)`,
        [randomUUID(), orderId, totalAmount, currency, result.reason]
      );
           outcome = createEvent(
        "payment.failed",
        { orderId, customerId, reason: result.reason },
        event.correlationId
      );
    }

    await client.query(
      `INSERT INTO outbox (id, event_type, correlation_id, payload)
       VALUES ($1, $2, $3, $4)`,
      [outcome.id, outcome.type, outcome.correlationId, JSON.stringify(outcome)]
    );

    await client.query("COMMIT");
    console.log(`order ${orderId}: ${outcome.type}`);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}