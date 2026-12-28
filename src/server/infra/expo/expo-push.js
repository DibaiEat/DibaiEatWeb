import { AppError } from "../../common/errors/app-error.js";

const ENDPOINT = "https://exp.host/--/api/v2/push/send";
const CHUNK = 100; // Expo accepts at most 100 messages per request

/**
 * Expo Push client. Tokens that Expo reports as `DeviceNotRegistered` are returned so the caller
 * can delete them.
 * @param {{ accessToken?: string, fetchImpl?: typeof fetch }} cfg
 */
export function createExpoPush({ accessToken, fetchImpl = fetch } = {}) {
  return {
    /**
     * @param {{ to: string, title: string, body: string }[]} messages
     * @returns {Promise<{ sent: number, failed: number, invalidTokens: string[] }>}
     */
    async send(messages) {
      let sent = 0;
      let failed = 0;
      const invalidTokens = [];

      for (let i = 0; i < messages.length; i += CHUNK) {
        const chunk = messages.slice(i, i + CHUNK);
        let body;
        try {
          const res = await fetchImpl(ENDPOINT, {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
              ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            },
            body: JSON.stringify(chunk.map((m) => ({ ...m, sound: "default", priority: "high" }))),
            signal: AbortSignal.timeout(10_000),
          });
          if (!res.ok) throw new Error(`expo ${res.status}`);
          body = await res.json();
        } catch {
          failed += chunk.length; // the whole chunk failed; keep going with the next one
          continue;
        }
        const tickets = Array.isArray(body?.data) ? body.data : [];
        chunk.forEach((message, idx) => {
          const ticket = tickets[idx];
          if (ticket?.status === "ok") sent += 1;
          else {
            failed += 1;
            if (ticket?.details?.error === "DeviceNotRegistered") invalidTokens.push(message.to);
          }
        });
      }
      if (
        messages.length > 0 &&
        sent === 0 &&
        failed === messages.length &&
        invalidTokens.length === 0
      ) {
        throw new AppError(
          502,
          "push_provider_error",
          "The push service did not accept the messages.",
        );
      }
      return { sent, failed, invalidTokens };
    },
  };
}
