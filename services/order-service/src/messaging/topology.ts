import type { Channel } from "amqplib";
import { EXCHANGE_NAME } from "@op/events";

export const DLX_NAME = "orders.dlx";
export const STATUS_QUEUE = "order.status-events";
export const ORDER_DLQ = "order.dlq";

export async function setupTopology(channel: Channel) {
  await channel.assertExchange(EXCHANGE_NAME, "topic", { durable: true });
  await channel.assertExchange(DLX_NAME, "direct", { durable: true });

  await channel.assertQueue(ORDER_DLQ, { durable: true });
  await channel.bindQueue(ORDER_DLQ, DLX_NAME, "order");

  await channel.assertQueue(STATUS_QUEUE, {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": DLX_NAME,
      "x-dead-letter-routing-key": "order",
    },
  });

  for (const key of ["payment.succeeded", "payment.failed", "inventory.failed"]) {
    await channel.bindQueue(STATUS_QUEUE, EXCHANGE_NAME, key);
  }
}