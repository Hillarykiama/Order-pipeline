export async function sendNotification(customerId: string, message: string) {
  await new Promise((r) => setTimeout(r, 100)); // pretend network latency

  // Test hook: simulate the SMS/email provider being down.
  if (customerId.startsWith("break")) {
    throw new Error("notification provider unavailable");
  }

  console.log(`[notify] to ${customerId}: ${message}`);
}