// Waits until GET /api/meta answers, so the browser opens on a working app.
// On the very first start the backend seeds the sample data before it answers.

const port = process.env.ACCOUNTABLE_API_PORT ?? '8000';
const url = `http://127.0.0.1:${port}/api/meta`;
const deadline = Date.now() + 180_000;

for (;;) {
  try {
    const reply = await fetch(url);
    if (reply.ok) break;
  } catch {
    // not up yet
  }
  if (Date.now() > deadline) {
    console.error(`The backend didn't answer at ${url} within 3 minutes.`);
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, 250));
}
