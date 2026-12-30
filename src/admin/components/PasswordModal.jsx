import { useState } from "react";
import { toast } from "@/native/toast";
import { api } from "../lib/api.js";
import { useAction } from "../lib/hooks.js";
import { Button, Modal, Notice } from "./ui.jsx";

/**
 * Makes a new password for a rider or somebody of a restaurant. The server makes it up and says it once;
 * nobody can look it up later, only make another.
 */
export function PasswordModal({ userId, name, where, onClose }) {
  const [password, setPassword] = useState(null);
  const make = useAction(async () => api.post(`/v1/admin/users/${userId}/password`, {}), {
    onDone: (made) => setPassword(made.password),
    done: null,
  });
  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      toast.success("Copied");
    } catch {
      toast.error("Could not copy. Please write it down.");
    }
  }
  return (
    <Modal title={`Password · ${name}`} onClose={onClose}>
      {password ? (
        <>
          <p className="mb-3 text-sm text-muted">
            Give this to them yourself, by phone or in person. They sign in at <b>{where}</b> with
            their email and this password.
          </p>
          <p
            data-password
            className="mb-4 select-all rounded-[20px] border border-line px-4 py-5 text-center font-mono text-2xl font-extrabold tracking-wide"
          >
            {password}
          </p>
          <Notice tone="amber">
            It is shown only now. If it gets lost, make a new one; the old one then stops working.
          </Notice>
          <div className="form-actions">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button onClick={copy}>Copy password</Button>
          </div>
        </>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">
            This makes a new password for them. An older password stops working, and they are signed
            out on every device.
          </p>
          <div className="form-actions">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button loading={make.busy} onClick={() => make.run()}>
              Make password
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
