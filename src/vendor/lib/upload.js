import { useI18n } from "@/core/i18n";
import { signUpload } from "@/vendor/api/endpoints";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
/** Phone cameras make photos of 3 to 10 MB; the image store shrinks them while they are uploaded. */
const MAX_BYTES = 15 * 1024 * 1024;

/** An error in the language of the website. */
const failed = (key) => new Error(useI18n.getState().t(key));

/** Opens the file picker (on a phone: gallery or camera). Returns the chosen photo or null. */
export function pickPhoto() {
  return new Promise((resolve, reject) => {
    const input = Object.assign(document.createElement("input"), {
      type: "file",
      accept: TYPES.join(","),
    });
    input.oncancel = () => resolve(null);
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      if (!TYPES.includes(file.type)) return reject(failed("partner.useAJpgPngOrWebp"));
      if (file.size > MAX_BYTES) return reject(failed("partner.imageUnder15Mb"));
      resolve({
        file,
        uri: URL.createObjectURL(file), // the preview
        type: file.type,
        name: file.name.replace(/[^\w.-]/g, "_").slice(-80) || "photo.jpg",
      });
    };
    input.click();
  });
}

/**
 * Uploads the photo straight to ImageKit with a short-lived SIGNED token from our API.
 * The server re-checks the file (folder, type, size) before it is attached to a dish.
 * Returns { fileId, url }.
 */
export async function uploadPhoto(photo, { purpose, restaurantId }) {
  const sig = await signUpload({ purpose, restaurantId });
  const form = new FormData();
  form.append("file", photo.file, photo.name);
  form.append("fileName", photo.name);
  form.append("publicKey", sig.publicKey);
  form.append("signature", sig.signature);
  form.append("expire", String(sig.expire));
  form.append("token", sig.token);
  form.append("folder", sig.folder);
  form.append("useUniqueFileName", "true");
  form.append("transformation", sig.transformation); // stored smaller
  let res;
  try {
    res = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
      method: "POST",
      body: form,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
  } catch {
    throw failed("partner.uploadFailed");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || typeof body?.fileId !== "string") throw failed("partner.uploadFailed");
  return { fileId: body.fileId, url: body.url };
}
