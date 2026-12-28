import { useState } from "react";
import { api } from "../lib/api.js";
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
    <div className="mb-3">
      <span className="mb-1 block text-sm font-medium text-muted">{label}</span>
      <div className="flex items-center gap-3">
        {preview ? (
          <img
            src={preview}
            alt=""
            className="h-14 w-14 rounded-lg border border-line object-cover"
          />
        ) : null}
        <input
          type="file"
          accept={TYPES.join(",")}
          onChange={onFile}
          disabled={busy}
          className="text-sm text-muted file:mr-3 file:rounded-lg file:border file:border-solid file:border-line file:bg-card file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-ink"
        />
        {busy ? <span className="text-xs text-muted">Uploading…</span> : null}
      </div>
      <Notice>{error}</Notice>
    </div>
  );
}
