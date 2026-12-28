/** Public settings (nothing secret may ever be added to a NEXT_PUBLIC_ variable). */
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
export const GOOGLE_ENABLED = Boolean(GOOGLE_CLIENT_ID);
/** The phone app's store page, for the "Rate us" card in Profile. Shown only when set (https). */
export const STORE_URL = process.env.NEXT_PUBLIC_STORE_URL || "";
