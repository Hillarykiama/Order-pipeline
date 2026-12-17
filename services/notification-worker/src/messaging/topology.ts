import type { Channel } from "amqplib";
import { EXCHANGE_NAME } from "@op/events";

export const DLX_NAME = "orders.dlx";
export const NOTIFICATION_QUEUE = "notification.events";
export const NOTIFICATION_DLQ = "notification.dlq";

export async function setupTopology(channel: Channel) {
  await channel.assertExchange(EXCHANGE_NAME, "topic", { durable: true });
  await channel.assertExchange(DLX_NAME, "direct", { durable: true });

  await channel.assertQueue(NOTIFICATION_DLQ, { durable: true });
  await channel.bindQueue(NOTIFICATION_DLQ, DLX_NAME, "notification");

  await channel.assertQueue(NOTIFICATION_QUEUE, {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": DLX_NAME,
      "x-dead-letter-routing-key": "notification",
    },
  });

  for (const key of ["payment.succeeded", "payment.failed", "inventory.failed"]) {
    await channel.bindQueue(NOTIFICATION_QUEUE, EXCHANGE_NAME, key);
  }
}