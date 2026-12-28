let audio = null;

/** Browsers only allow sound after a tap, so the first tap on the page gets it ready. */
export function allowSound() {
  const start = () => {
    audio ??= new (window.AudioContext ?? window.webkitAudioContext)();
    audio.resume().catch(() => {});
  };
  window.addEventListener("pointerdown", start, { passive: true });
  return () => window.removeEventListener("pointerdown", start);
}

/** Whether a sound would be heard right now. */
export const soundReady = () => audio?.state === "running";

/** Three rising double notes, loud enough for a kitchen. No sound file needed. */
export function chime() {
  if (!soundReady()) return;
  for (let round = 0; round < 3; round++) {
    [880, 1175].forEach((pitch, i) => {
      const at = audio.currentTime + round * 0.75 + i * 0.2;
      const tone = audio.createOscillator();
      const loud = audio.createGain();
      tone.type = "triangle";
      tone.frequency.value = pitch;
      loud.gain.setValueAtTime(0.0001, at);
      loud.gain.exponentialRampToValueAtTime(0.7, at + 0.02);
      loud.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
      tone.connect(loud).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 0.45);
    });
  }
}

/**
 * A notice from the system when this tab is in the background. Shown only when the person allowed it.
 * It says that something is waiting, never whose order it is.
 */
export function notice(title, body) {
  if (document.visibilityState === "visible") return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    const n = new Notification(title, { body, icon: "/icon.png", tag: "deat" });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // Android Chrome only shows notices from a service worker: the sound and the buzz do the job there
  }
}
