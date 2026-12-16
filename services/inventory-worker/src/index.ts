import { connectRabbit } from "./messaging/rabbit";
import { setupTopology } from "./messaging/topology";
import { startConsumer } from "./consumer";

async function main() {
  const { connection, channel } = await connectRabbit();
  await setupTopology(channel);

  // Process at most 10 unacknowledged messages at a time.
  await channel.prefetch(10);

  await startConsumer(channel);
  console.log("inventory-worker waiting for events");

  const shutdown = async () => {
    console.log("shutting down");
    await channel.close();
    await connection.close();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("failed to start", err);
  process.exit(1);
});