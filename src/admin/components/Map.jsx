import {
  clampZoom,
  fitPoints,
  pointInView,
  project,
  safeTiles,
  tilesFor,
  tileUrl,
  unproject,
} from "@/shared/map";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Field, Input } from "./ui.jsx";
import { Icon } from "./icons.jsx";

const TILES = safeTiles(process.env.NEXT_PUBLIC_MAP_TILE_URL);
const LOOK = {
  restaurant: { icon: "store", color: "#D8201C" },
  home: { icon: "home", color: "#1B1B1F" },
  rider: { icon: "scooter", color: "#15803D" },
  busy: { icon: "scooter", color: "#1D4ED8" },
};
const INDIA = { center: { latitude: 22.8, longitude: 79.5 }, zoom: 4 };

/**
 * A street map that can be dragged and zoomed, drawn from map tiles like the one in the phone apps.
 * With `markers` it shows all of them and follows them until someone moves it. With `onMove` it is a
 * place picker: a pin stays in the middle and the map moves under it.
 */
export function MapView({ markers = [], center = null, zoom = 16, height = 280, onMove = null }) {
  const box = useRef(null);
  const drag = useRef(null);
  const [width, setWidth] = useState(0);
  const [moved, setMoved] = useState(null);
  const [failed, setFailed] = useState(false);
  const picking = Boolean(onMove);

  useLayoutEffect(() => {
    const watch = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  // A place typed in the fields moves the map; the place the map itself reported does not.
  const reported = useRef(null);
  const key = center ? `${center.latitude},${center.longitude}` : "";
  useEffect(() => {
    if (picking && key !== reported.current) setMoved(null);
  }, [picking, key]);

  const follow = useMemo(() => {
    if (picking || markers.length === 0) return center ? { center, zoom } : INDIA;
    return fitPoints(markers, width || 600, height);
  }, [picking, markers, center, zoom, width, height]);
  const view = moved ?? follow;

  function apply(next, done) {
    setMoved(next);
    if (done && onMove) {
      const c = {
        latitude: Number(next.center.latitude.toFixed(6)),
        longitude: Number(next.center.longitude.toFixed(6)),
      };
      reported.current = `${c.latitude},${c.longitude}`;
      onMove(c, next.zoom);
    }
  }
  const zoomBy = (step) => apply({ center: view.center, zoom: clampZoom(view.zoom + step) }, true);

  const at = (e) => {
    const p = project(drag.current.from.center, drag.current.from.zoom);
    return {
      zoom: drag.current.from.zoom,
      center: unproject(
        { x: p.x - (e.clientX - drag.current.x), y: p.y - (e.clientY - drag.current.y) },
        drag.current.from.zoom,
      ),
    };
  };
  const button =
    "flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-xl font-bold leading-none text-[#1B1B1F] shadow-sm hover:bg-brand-50";

  return (
    <div
      ref={box}
      role="group"
      aria-label="Map"
      className="relative touch-none select-none overflow-hidden rounded-2xl border border-line bg-[#E8EAED]"
      style={{ height, cursor: "grab" }}
      onPointerDown={(e) => {
        if (e.target.closest("button,a")) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, from: view, far: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        if (!d.far && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 4) return;
        d.far = true;
        apply(at(e), false);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        if (d?.far) apply(at(e), true);
        drag.current = null;
      }}
      onPointerCancel={() => (drag.current = null)}
    >
      {width > 0
        ? tilesFor(view.center, view.zoom, width, height).map((t) => (
            <img
              key={t.key}
              src={tileUrl(TILES, t)}
              alt=""
              draggable="false"
              // the panel sends no referrer anywhere; the map server only answers pages that say who they are
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => setFailed(false)}
              onError={() => setFailed(true)}
              className="pointer-events-none absolute max-w-none"
              style={{ left: t.left, top: t.top, width: 256, height: 256 }}
            />
          ))
        : null}

      {width > 0
        ? markers.map((m) => {
            const look = LOOK[m.kind] ?? LOOK.home;
            const p = pointInView(m, view.center, view.zoom, width, height);
            return (
              <div
                key={m.id}
                className="pointer-events-none absolute flex flex-col items-center"
                style={{ left: p.left, top: p.top, transform: "translate(-50%, -18px)" }}
              >
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white text-white shadow"
                  style={{ backgroundColor: look.color }}
                >
                  <Icon name={look.icon} className="h-4 w-4" />
                </span>
                {m.label ? (
                  <span className="mt-0.5 max-w-40 truncate rounded bg-white/90 px-1.5 text-[11px] font-semibold text-[#1B1B1F]">
                    {m.label}
                  </span>
                ) : null}
              </div>
            );
          })
        : null}

      {picking ? (
        <svg
          viewBox="0 0 24 24"
          className="pointer-events-none absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-full"
          aria-hidden="true"
        >
          <path
            d="M12 23s8-8.2 8-14A8 8 0 0 0 4 9c0 5.8 8 14 8 14z"
            fill="#D92D20"
            stroke="#fff"
            strokeWidth="1.5"
          />
          <circle cx="12" cy="9" r="3" fill="#fff" />
        </svg>
      ) : null}

      {failed ? (
        <p className="absolute inset-x-0 top-2 mx-auto w-fit rounded-lg bg-white px-3 py-1 text-xs text-[#1B1B1F] shadow">
          Some of the map could not load. Check the internet connection.
        </p>
      ) : null}

      <div className="absolute right-2 top-2 flex flex-col gap-1.5">
        <button type="button" aria-label="Zoom in" className={button} onClick={() => zoomBy(1)}>
          +
        </button>
        <button type="button" aria-label="Zoom out" className={button} onClick={() => zoomBy(-1)}>
          −
        </button>
        {!picking && moved ? (
          <button
            type="button"
            className="rounded-full border border-line bg-white px-2 py-1 text-[11px] font-semibold text-[#1B1B1F]"
            onClick={() => setMoved(null)}
          >
            Fit
          </button>
        ) : null}
      </div>
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        className="absolute bottom-0 left-0 bg-white/80 px-1.5 text-[10px] text-[#1B1B1F]"
      >
        © OpenStreetMap
      </a>
    </div>
  );
}

const inRange = (v, max) => String(v).trim() !== "" && Math.abs(Number(v)) <= max;
/** Close enough to point at one building. Further out a pin would be a guess. */
const PRECISE_ZOOM = 15;
/** Both fields hold a real position. */
export const validPlace = ({ lat, lng }) => inRange(lat, 90) && inRange(lng, 180);

/**
 * Where a restaurant is: move the map under the pin, or paste "28.2121, 78.2345" as Google Maps copies
 * it. `near` is where the map starts when nothing is chosen yet.
 */
export function PlacePicker({ lat, lng, onChange, near = null }) {
  const chosen = validPlace({ lat, lng });
  const center = useMemo(
    () => (chosen ? { latitude: Number(lat), longitude: Number(lng) } : near),
    [chosen, lat, lng, near],
  );
  const typed = (key) => (e) => onChange({ lat, lng, [key]: e.target.value });
  // Only a paste is split in two: while typing, "28.21, 78.2" would be cut off half way.
  const pasted = (e) => {
    const pair = e.clipboardData
      .getData("text")
      .match(/^\s*(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/);
    if (!pair) return;
    e.preventDefault();
    onChange({ lat: pair[1], lng: pair[2] });
  };
  return (
    <div className="mb-4">
      <span className="mb-1.5 block text-sm font-medium text-ink">Position on the map</span>
      <MapView
        height={240}
        center={center}
        zoom={chosen ? 17 : 13}
        onMove={(c, zoom) =>
          zoom >= PRECISE_ZOOM && onChange({ lat: String(c.latitude), lng: String(c.longitude) })
        }
      />
      <p className="mb-2 mt-1 text-xs text-faint">
        {chosen
          ? "The tip of the pin is where riders are sent and distances are measured from."
          : "Drag the map and zoom in until the pin is on the shop's door."}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Latitude" hint="you can paste both numbers from Google Maps here">
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              value={lat}
              onChange={typed("lat")}
              onPaste={pasted}
              placeholder="28.2121"
            />
          )}
        </Field>
        <Field label="Longitude">
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              value={lng}
              onChange={typed("lng")}
              onPaste={pasted}
              placeholder="78.2345"
            />
          )}
        </Field>
      </div>
    </div>
  );
}
