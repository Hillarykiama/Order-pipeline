import {
  createEvent,
  InventoryFailed,
  InventoryReserved,
  OrderCreated,
} from "@op/events";
import { pool } from "../db/pool";

class InsufficientStock extends Error {}

function totalsBySku(items: { sku: string; quantity: number }[]) {
  const totals = new Map<string, number>();
  for (const item of items) {
    totals.set(item.sku, (totals.get(item.sku) ?? 0) + item.quantity);
  }
  // Sorted so concurrent orders always lock stock rows in the same order.
  return [...totals.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export async function handleOrderCreated(event: OrderCreated) {
  const { orderId, items } = event.data;
    const needed = totalsBySku(items);

  // Test hook: simulate an internal failure (for example the database being down).
  if (event.data.customerId.startsWith("crash")) {
    throw new Error("simulated inventory failure");
  }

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

    let outcome: InventoryReserved | InventoryFailed;

    await client.query("SAVEPOINT reserve");
    try {
      for (const [sku, quantity] of needed) {
        const result = await client.query(
          `UPDATE stock SET available = available - $2
           WHERE sku = $1 AND available >= $2`,
          [sku, quantity]
        );
        if (result.rowCount === 0) {
          throw new InsufficientStock(`unknown SKU or insufficient stock: ${sku}`);
        }
        await client.query(
          `INSERT INTO reservations (order_id, sku, quantity)
           VALUES ($1, $2, $3)`,
          [orderId, sku, quantity]
        );
      }
      await client.query("RELEASE SAVEPOINT reserve");
      outcome = createEvent(
  "inventory.reserved",
  {
    orderId,
    customerId: event.data.customerId,
    totalAmount: event.data.totalAmount,
    currency: event.data.currency,
  },
  event.correlationId
);
    } catch (err) {
      if (!(err instanceof InsufficientStock)) throw err;
      // Undo any partial reservation, but keep the dedupe row.
      await client.query("ROLLBACK TO SAVEPOINT reserve");
            outcome = createEvent(
        "inventory.failed",
        { orderId, customerId: event.data.customerId, reason: err.message },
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