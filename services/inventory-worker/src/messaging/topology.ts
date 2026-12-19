import type { Channel } from "amqplib";
import { EXCHANGE_NAME } from "@op/events";

export const DLX_NAME = "orders.dlx";
export const INVENTORY_QUEUE = "inventory.order-created";
export const PAYMENT_FAILED_QUEUE = "inventory.payment-failed";
export const INVENTORY_DLQ = "inventory.dlq";

export const RETRY_DELAY_MS = 5000;

// Each main queue gets a retry queue that returns messages to it.
export function retryQueueFor(queue: string) {
  return `${queue}.retry`;
}

export async function setupTopology(channel: Channel) {
  await channel.assertExchange(EXCHANGE_NAME, "topic", { durable: true });
  await channel.assertExchange(DLX_NAME, "direct", { durable: true });

  // Dead-letter queue: receives anything this worker gives up on.
  await channel.assertQueue(INVENTORY_DLQ, { durable: true });
  await channel.bindQueue(INVENTORY_DLQ, DLX_NAME, "inventory");

  const mainQueueArgs = {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": DLX_NAME,
      "x-dead-letter-routing-key": "inventory",
    },
  };

  const retryQueueArgs = (target: string) => ({
    durable: true,
    arguments: {
      "x-message-ttl": RETRY_DELAY_MS,
      "x-dead-letter-exchange": "",
      "x-dead-letter-routing-key": target,
    },
  });

  await channel.assertQueue(INVENTORY_QUEUE, mainQueueArgs);
  await channel.bindQueue(INVENTORY_QUEUE, EXCHANGE_NAME, "order.created");
  await channel.assertQueue(
    retryQueueFor(INVENTORY_QUEUE),
    retryQueueArgs(INVENTORY_QUEUE)
  );

  await channel.assertQueue(PAYMENT_FAILED_QUEUE, mainQueueArgs);
  await channel.bindQueue(
    PAYMENT_FAILED_QUEUE,
    EXCHANGE_NAME,
    "payment.failed"
  );
  await channel.assertQueue(
    retryQueueFor(PAYMENT_FAILED_QUEUE),
    retryQueueArgs(PAYMENT_FAILED_QUEUE)
  );
}