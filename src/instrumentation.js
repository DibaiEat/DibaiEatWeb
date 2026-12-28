/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.BACKGROUND_JOBS === "off") return; // serverless hosting, or a quiet test run
  const { startJobs } = await import("./server/jobs.js");
  await startJobs();
}
