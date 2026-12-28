import { getApi } from "./bootstrap.js";

const KEY = Symbol.for("dibaieat.jobs");

/**
 * The jobs that keep orders moving: offers ready orders to riders (5 s), sends queued notifications
 * (3 s), places scheduled orders (30 s), opens and closes restaurants (20 s), asks Razorpay about
 * payments whose webhook has not arrived (60 s) and purges old data (6 h).
 * They need a server that stays on. On serverless hosting call /api/cron/tick every minute instead.
 */
export async function startJobs() {
  if (globalThis[KEY]) return;
  globalThis[KEY] = true;
  try {
    const { dispatcher, notifier, subscriptionRunner, maintenance, payments } = (await getApi())
      .locals;
    dispatcher.start();
    payments.start();
    notifier.start();
    subscriptionRunner.start();
    maintenance.start();
  } catch (err) {
    globalThis[KEY] = false;
    console.error("[jobs] could not start:", err.message);
  }
}

/** One round of every job (each one catches and logs its own errors, and claims work in the database). */
export async function runJobsOnce() {
  const { dispatcher, notifier, subscriptionRunner, maintenance, payments } = (await getApi())
    .locals;
  await payments.sweep(); // before the dispatcher, which cancels orders that stayed unpaid
  await maintenance.openAndClose();
  await subscriptionRunner.runDue();
  await dispatcher.tick();
  await notifier.flush();
}
