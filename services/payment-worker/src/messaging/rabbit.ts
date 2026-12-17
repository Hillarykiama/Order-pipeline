import amqp from "amqplib";

const AMQP_URL =
  process.env.AMQP_URL ?? "amqp://app:app_password@localhost:5672";

export async function connectRabbit() {
  const connection = await amqp.connect(AMQP_URL);
  const channel = await connection.createConfirmChannel();
  return { connection, channel };
}