// Checks the Brevo settings in .env by sending one mail:
//   node --env-file=.env scripts/test-mail.mjs you@example.com
import { createBrevo } from "../src/server/infra/brevo/brevo.js";
import { codeMail } from "../src/server/modules/mail/templates.js";

const to = process.argv[2];
const { BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME } = process.env;
if (!to || !BREVO_API_KEY || !BREVO_SENDER_EMAIL) {
  console.error(
    "Set BREVO_API_KEY and BREVO_SENDER_EMAIL in .env, then give an address to send to.",
  );
  process.exit(1);
}
const brevo = createBrevo({
  apiKey: BREVO_API_KEY,
  senderEmail: BREVO_SENDER_EMAIL,
  senderName: BREVO_SENDER_NAME || "DEat",
});
const result = await brevo.send({ to, ...codeMail("123456"), subject: "DEat: test mail" });
const HELP = {
  http_401: "The key is wrong.",
  ip_not_authorised: "Brevo blocks this computer's IP address (Security, Authorised IPs).",
  account_not_activated: "Brevo has not activated the account yet: write to contact@brevo.com.",
  http_400: "Brevo refused the sender or the address. Is the sender verified in Brevo?",
  no_credits: "Today's mails are used up.",
};
console.log(result.ok ? "Sent." : `Not sent (${result.reason}). ${HELP[result.reason] ?? ""}`);
process.exitCode = result.ok ? 0 : 1;
