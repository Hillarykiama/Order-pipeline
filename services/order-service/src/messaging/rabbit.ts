import amqp from "amqplib";
import { EXCHANGE_NAME } from "@op/events";

const AMQP_URL =
  process.env.AMQP_URL ?? "amqp://app:app_password@localhost:5672";

export async function connectRabbit() {
  const connection = await amqp.connect(AMQP_URL);
  const channel = await connection.createConfirmChannel();
  await channel.assertExchange(EXCHANGE_NAME, "topic", { durable: true });
  return { connection, channel };
}

export type RabbitChannel = Awaited<
  ReturnType<typeof connectRabbit>
>["channel"];