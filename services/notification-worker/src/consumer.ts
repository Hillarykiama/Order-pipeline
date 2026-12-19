import type { Channel, ConsumeMessage } from "amqplib";
import { handleNotification, type NotifiableEvent } from "./handlers/notify";
import {
  NOTIFICATION_QUEUE,
  NOTIFICATION_RETRY_QUEUE,
  RETRY_DELAY_MS,
} from "./messaging/topology";

const HANDLED = new Set(["payment.succeeded", "payment.failed", "inventory.failed"]);
const MAX_RETRIES = 3;

function retryCount(msg: ConsumeMessage): number {
  const value = msg.properties.headers?.["x-retry-count"];
  return typeof value === "number" ? value : 0;
}

export async function startConsumer(channel: Channel) {
  await channel.consume(NOTIFICATION_QUEUE, async (msg) => {
    if (!msg) return;

    let event: any;
    try {
      event = JSON.parse(msg.content.toString());
    } catch {
      // Invalid JSON can never succeed, so skip retries and dead-letter it.
      console.error("poison message, sending to dead-letter queue");
      channel.nack(msg, false, false);
      return;
    }

    try {
      if (HANDLED.has(event.type)) {
        await handleNotification(event as NotifiableEvent);
      } else {
        console.warn(`ignoring unexpected event type ${event.type}`);
      }
      channel.ack(msg);
    } catch (err) {
      const attempts = retryCount(msg);

      if (attempts < MAX_RETRIES) {
        // Park the message in the retry queue; it returns after the delay.
        channel.sendToQueue(NOTIFICATION_RETRY_QUEUE, msg.content, {
          persistent: true,
          contentType: "application/json",
          headers: { "x-retry-count": attempts + 1 },
        });
        channel.ack(msg);
        console.warn(
          `handler failed, retry ${attempts + 1}/${MAX_RETRIES} in ${RETRY_DELAY_MS / 1000}s`,
          err
        );
      } else {
        console.error(`giving up after ${MAX_RETRIES} retries, dead-lettering`, err);
        channel.nack(msg, false, false);
      }
    }
  });
}