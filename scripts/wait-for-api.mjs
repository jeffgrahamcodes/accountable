// Waits until the backend answers GET /api/meta, so the browser opens on a working app.
// Every route needs a signed-in person's token, so a 401 means it's up.
// On the very first start the backend seeds the sample data before it answers.

const port = process.env.ACCOUNTABLE_API_PORT ?? '8000';
const url = `http://127.0.0.1:${port}/api/meta`;
const deadline = Date.now() + 180_000;

for (;;) {
  try {
    const reply = await fetch(url);
    if (reply.ok || reply.status === 401) break;
  } catch {
    // not up yet
  }
  if (Date.now() > deadline) {
    console.error(`The backend didn't answer at ${url} within 3 minutes.`);
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, 250));
}
