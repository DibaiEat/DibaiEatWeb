import { useState } from "react";
import { api } from "../lib/api.js";
import { Icon } from "./icons.jsx";
import { Notice, errorMessage } from "./ui.jsx";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
/** Large photos are fine: the image store shrinks them while they are uploaded. */
const MAX_BYTES = 15 * 1024 * 1024;

/**
 * Uploads an image straight to ImageKit with a short-lived SIGNED token from our API, then reports
 * the returned fileId. The server re-checks the file (folder, type, size) before it is attached to
 * anything, so this client-side check is only for a faster, friendlier error.
 */
export function ImageUpload({
  purpose,
  restaurantId,
  onUploaded,
  label = "Upload image",
  current,
  wide = false,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(current ?? null);

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!TYPES.includes(file.type)) return setError("Use a JPG, PNG or WebP image.");
    if (file.size > MAX_BYTES) return setError("The image must be under 15 MB.");

    setBusy(true);
    setError(null);
    try {
      const sig = await api.post("/v1/uploads/auth", {
        purpose,
        ...(restaurantId ? { restaurantId } : {}),
      });
      const form = new FormData();
      form.append("file", file);
      form.append("fileName", file.name.replace(/[^\w.-]/g, "_").slice(0, 80));
      form.append("publicKey", sig.publicKey);
      form.append("signature", sig.signature);
      form.append("expire", String(sig.expire));
      form.append("token", sig.token);
      form.append("folder", sig.folder);
      form.append("useUniqueFileName", "true");
      form.append("transformation", sig.transformation); // stored smaller
      const res = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
        method: "POST",
        body: form,
        credentials: "omit",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || typeof body?.fileId !== "string") throw new Error("Upload failed. Try again.");
      setPreview(body.url);
      onUploaded(body.fileId, body.url);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-4">
      <span className="mb-1.5 block text-sm font-bold text-ink">{label}</span>
      <label
        className={`relative flex cursor-pointer items-center justify-center overflow-hidden rounded-[20px] border-2 border-dashed border-line bg-bg text-center transition focus-within:border-brand-600 hover:border-brand-600 ${wide ? "aspect-[2/1]" : "h-40"} ${busy ? "pointer-events-none" : ""}`}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- already the right size
          <img src={preview} alt="" className="h-full w-full object-contain" />
        ) : (
          <span className="px-4 text-sm text-muted">
            <Icon name="image" className="mx-auto mb-1 h-8 w-8 text-brand-600" />
            <b className="block text-ink">Choose a picture</b>
            JPG, PNG or WebP, up to 15 MB
          </span>
        )}
        {busy || preview ? (
          <span className="absolute bottom-2 right-2 rounded-full bg-black/70 px-3 py-1.5 text-xs font-bold text-white">
            {busy ? "Uploading…" : "Change picture"}
          </span>
        ) : null}
        <input
          type="file"
          accept={TYPES.join(",")}
          onChange={onFile}
          disabled={busy}
          className="sr-only"
        />
      </label>
      {error ? (
        <div className="mt-2">
          <Notice>{error}</Notice>
        </div>
      ) : null}
    </div>
  );
}
