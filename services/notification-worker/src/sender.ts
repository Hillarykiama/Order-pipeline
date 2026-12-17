export async function sendNotification(customerId: string, message: string) {
  await new Promise((r) => setTimeout(r, 100)); // pretend network latency
  console.log(`[notify] to ${customerId}: ${message}`);
}