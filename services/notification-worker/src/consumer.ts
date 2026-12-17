import type { Channel } from "amqplib";
import { handleNotification, type NotifiableEvent } from "./handlers/notify";
import { NOTIFICATION_QUEUE } from "./messaging/topology";

const HANDLED = new Set(["payment.succeeded", "payment.failed", "inventory.failed"]);

export async function startConsumer(channel: Channel) {
  await channel.consume(NOTIFICATION_QUEUE, async (msg) => {
    if (!msg) return;

    let event: any;
    try {
      event = JSON.parse(msg.content.toString());
    } catch {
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
      console.error("handler failed", err);
      channel.nack(msg, false, false);
    }
  });
}