import type { Channel } from "amqplib";
import { EXCHANGE_NAME } from "@op/events";

export const DLX_NAME = "orders.dlx";
export const INVENTORY_QUEUE = "inventory.order-created";
export const PAYMENT_FAILED_QUEUE = "inventory.payment-failed";
export const INVENTORY_DLQ = "inventory.dlq";

export async function setupTopology(channel: Channel) {
  await channel.assertExchange(EXCHANGE_NAME, "topic", { durable: true });
  await channel.assertExchange(DLX_NAME, "direct", { durable: true });

  // Dead-letter queue: receives anything this worker rejects.
  await channel.assertQueue(INVENTORY_DLQ, { durable: true });
  await channel.bindQueue(INVENTORY_DLQ, DLX_NAME, "inventory");

  const queueArgs = {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": DLX_NAME,
      "x-dead-letter-routing-key": "inventory",
    },
  };

  await channel.assertQueue(INVENTORY_QUEUE, queueArgs);
  await channel.bindQueue(INVENTORY_QUEUE, EXCHANGE_NAME, "order.created");

  await channel.assertQueue(PAYMENT_FAILED_QUEUE, queueArgs);
  await channel.bindQueue(
    PAYMENT_FAILED_QUEUE,
    EXCHANGE_NAME,
    "payment.failed"
  );
}