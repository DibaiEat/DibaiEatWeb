import { createHmac, randomUUID } from "node:crypto";
import { AppError, badRequest } from "../../common/errors/app-error.js";

const API_BASE = "https://api.imagekit.io/v1";
const FILE_ID = /^[a-f0-9]{24}$/i;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
/** The largest file we keep. A photo is made smaller on its way in (see UPLOAD_TRANSFORMATION). */
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
/**
 * Sent along with every upload: ImageKit shrinks the photo BEFORE storing it, so a 5-10 MB picture from a
 * phone camera is accepted and customers never download more than they need. A client that leaves this
 * out gains nothing: `verifyImage` checks the stored file.
 */
export const UPLOAD_TRANSFORMATION = JSON.stringify({ pre: "w-1600,h-1600,c-at_max,q-80" });
const TOKEN_TTL_SECONDS = 300;

/**
 * ImageKit client. The signed upload token does NOT bind folder, size or type, so a client could
 * upload anything with it. We therefore never trust a client-supplied URL: after upload the
 * client sends only the `fileId`, and `verifyImage` re-reads the file from ImageKit and enforces
 * folder, mime type, size and domain before we store anything. Violating files are deleted.
 *
 * @param {{ urlEndpoint: string, publicKey: string, privateKey: string, fetchImpl?: typeof fetch }} cfg
 */
export function createImageKit({ urlEndpoint, publicKey, privateKey, fetchImpl = fetch }) {
  const endpoint = urlEndpoint.replace(/\/+$/, "");
  const authorization = `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}`;

  async function call(method, path) {
    try {
      return await fetchImpl(`${API_BASE}${path}`, {
        method,
        headers: { Authorization: authorization },
        signal: AbortSignal.timeout(5_000),
      });
    } catch {
      throw new AppError(502, "upstream_error", "Image service unavailable");
    }
  }

  async function deleteFile(fileId) {
    if (!FILE_ID.test(fileId)) return;
    await call("DELETE", `/files/${fileId}`).catch(() => {});
  }

  return {
    /** Short-lived signed parameters for a browser/app upload. */
    authParams() {
      const token = randomUUID();
      const expire = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
      const signature = createHmac("sha1", privateKey).update(`${token}${expire}`).digest("hex");
      return { token, expire, signature, publicKey, urlEndpoint: endpoint };
    },

    /**
     * @param {string} fileId id returned by ImageKit after the upload
     * @param {string} folderPrefix e.g. "/dibaieat/restaurants/<id>/logo/" (must end with "/")
     * @returns {Promise<{ fileId: string, url: string }>}
     */
    async verifyImage(fileId, folderPrefix) {
      if (!FILE_ID.test(fileId)) throw badRequest("Invalid image");

      const res = await call("GET", `/files/${fileId}/details`);
      if (res.status === 404) throw badRequest("Image not found");
      if (!res.ok) throw new AppError(502, "upstream_error", "Image service unavailable");

      let file;
      try {
        file = await res.json();
      } catch {
        throw new AppError(502, "upstream_error", "Image service unavailable");
      }

      const rejected = () =>
        badRequest("Image rejected: use a JPG, PNG or WebP under 3 MB uploaded via the app");

      // Wrong folder: reject but NEVER delete. Otherwise a caller could destroy another
      // restaurant's file by submitting its fileId against their own folder.
      const inFolder =
        typeof file?.filePath === "string" &&
        file.filePath.startsWith(folderPrefix) &&
        !file.filePath.includes("..");
      if (!inFolder) throw rejected();

      const valid =
        ALLOWED_MIME.has(file.mime) &&
        Number.isInteger(file.size) &&
        file.size > 0 &&
        file.size <= MAX_IMAGE_BYTES &&
        typeof file.url === "string" &&
        file.url.startsWith(`${endpoint}/`);
      if (!valid) {
        // It sits in the caller's own folder, so removing the bad upload is safe.
        await deleteFile(fileId);
        throw rejected();
      }
      return { fileId, url: file.url };
    },

    deleteFile,
  };
}
