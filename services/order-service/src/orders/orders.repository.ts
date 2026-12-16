import { randomUUID } from "node:crypto";
import { createEvent, OrderCreated, OrderItem } from "@op/events";
import { pool } from "../db/pool";

export interface NewOrder {
  customerId: string;
  items: OrderItem[];
  totalAmount: number;
  currency: string;
}

export async function createOrder(input: NewOrder, correlationId: string) {
  const orderId = randomUUID();

  const event: OrderCreated = createEvent(
    "order.created",
    {
      orderId,
      customerId: input.customerId,
      items: input.items,
      totalAmount: input.totalAmount,
      currency: input.currency,
    },
    correlationId
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(
      `INSERT INTO orders (id, customer_id, items, total_amount, currency)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        orderId,
        input.customerId,
        JSON.stringify(input.items),
        input.totalAmount,
        input.currency,
      ]
    );

    await client.query(
      `INSERT INTO outbox (id, event_type, correlation_id, payload)
       VALUES ($1, $2, $3, $4)`,
      [event.id, event.type, event.correlationId, JSON.stringify(event)]
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  return { orderId, correlationId };
}

export async function getOrder(id: string) {
  const result = await pool.query(
    `SELECT id, customer_id, items, total_amount, currency, status, created_at
     FROM orders WHERE id = $1`,
    [id]
  );
  return result.rows[0] ?? null;
}