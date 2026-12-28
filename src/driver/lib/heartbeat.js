/** Never send positions more often than this. */
export const SEND_EVERY_MS = 10_000;
/** The server stops offering orders after 2 minutes of silence, so speak up well before that. */
export const HEARTBEAT_MS = 45_000;
/** How often to check whether a heartbeat is due. */
export const HEARTBEAT_CHECK_MS = 15_000;

/** A moving driver: may this new position be sent yet? (1 s of slack for timer drift) */
export const canSend = (lastSentAt, now) => now - lastSentAt >= SEND_EVERY_MS - 1000;

/** A driver standing still gets no movement events; is it time to send the position anyway? */
export const isHeartbeatDue = (lastSentAt, now) => now - lastSentAt >= HEARTBEAT_MS;
