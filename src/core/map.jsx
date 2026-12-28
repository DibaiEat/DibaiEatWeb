"use client";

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
import { Ionicons } from "@/native/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/core/i18n";
import { Image, Pressable, Text, View } from "@/native";

/** Public tile address: OpenStreetMap unless the build sets its own map provider. */
const TILES = safeTiles(process.env.NEXT_PUBLIC_MAP_TILE_URL);

const LOOK = {
  restaurant: { icon: "restaurant", color: "#D9430F" },
  home: { icon: "home", color: "#1B1B1F" },
  rider: { icon: "bicycle", color: "#15803D" },
};
const DOT = 38;

const samePoint = (a, b) =>
  Boolean(a && b) &&
  Math.abs(a.latitude - b.latitude) < 1e-6 &&
  Math.abs(a.longitude - b.longitude) < 1e-6;

const spread = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y);

function RoundButton({ icon, label, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="mt-1.5 h-10 w-10 items-center justify-center rounded-full border border-ink-100 bg-white active:opacity-70"
    >
      <Ionicons name={icon} size={20} color="#1B1B1F" />
    </Pressable>
  );
}

/**
 * A real street map that can be dragged and zoomed. It is drawn from map tiles, so it needs no
 * key and no extra library.
 *
 * Two uses:
 *  - tracking: pass `markers`; the map shows all of them and follows them until the person moves it;
 *  - picking a place: pass `center` and `onMove(point, zoom)`; a pin stays in the middle and the map
 *    moves under it.
 *
 * @param {{ markers?: { id: string, kind: "restaurant"|"home"|"rider", latitude: number, longitude: number, label?: string }[],
 *           center?: { latitude: number, longitude: number }, zoom?: number, height?: number,
 *           onMove?: (point: { latitude: number, longitude: number }, zoom: number) => void }} props
 */
export function MapView({ markers = [], center = null, zoom = 16, height = 220, onMove = null }) {
  const t = useT();
  const picking = Boolean(onMove);
  const [width, setWidth] = useState(0);
  const [moved, setMoved] = useState(null); // the view the person chose, or null to follow
  const [tiles, setTiles] = useState({ loaded: 0, failed: 0, attempt: 0 });
  const reported = useRef(null);
  const box = useRef(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  // A new place from outside (the phone's location, another address) wins over an earlier drag. The
  // place this map has just reported itself does not.
  useEffect(() => {
    if (!picking || !center || samePoint(center, reported.current)) return;
    reported.current = null;
    setMoved(null);
  }, [picking, center]);

  const follow = useMemo(
    () =>
      picking || markers.length === 0
        ? center && { center, zoom }
        : fitPoints(markers, width || 320, height),
    [picking, markers, center, zoom, width, height],
  );
  const view = moved ?? follow;

  // The gesture handlers are made once, so they read what is on screen from a ref.
  const now = useRef({});
  // eslint-disable-next-line react-hooks/refs -- read by the pointer handlers only
  now.current = { view, onMove };
  const apply = (next, done) => {
    setMoved(next);
    if (done && now.current.onMove) {
      reported.current = next.center;
      now.current.onMove(next.center, next.zoom);
    }
  };
  const zoomBy = (step) => {
    const v = now.current.view;
    if (v) apply({ center: v.center, zoom: clampZoom(v.zoom + step) }, true);
  };

  // Mouse, pen and fingers alike: one drags the map, two zoom it.
  const fingers = useRef(new Map());
  const drag = useRef(null);
  const begin = () => {
    const points = [...fingers.current.values()];
    drag.current = {
      from: now.current.view,
      at: points[0],
      spread: points.length === 2 ? spread(points) : null,
      moved: false,
    };
  };
  const onPointerDown = (e) => {
    if (e.target.closest("button, a") || !now.current.view || fingers.current.size === 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    begin();
  };
  const onPointerMove = (e) => {
    if (!fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const d = drag.current;
    const points = [...fingers.current.values()];
    if (points.length === 2) {
      const step = Math.round(Math.log2(spread(points) / (d.spread || 1)) * 1.5);
      if (step === 0) return;
      const { center: c, zoom: z } = now.current.view;
      apply({ center: c, zoom: clampZoom(z + step) }, false);
      d.spread = spread(points);
      d.moved = true;
      return;
    }
    const dx = points[0].x - d.at.x;
    const dy = points[0].y - d.at.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    d.moved = true;
    const p = project(d.from.center, d.from.zoom);
    apply(
      { zoom: d.from.zoom, center: unproject({ x: p.x - dx, y: p.y - dy }, d.from.zoom) },
      false,
    );
  };
  const onPointerEnd = (e) => {
    if (!fingers.current.delete(e.pointerId)) return;
    const { moved: dragged } = drag.current;
    if (fingers.current.size > 0) {
      begin();
      drag.current.moved = dragged;
    } else if (dragged) apply(now.current.view, true);
  };

  const broken = tiles.failed > 0 && tiles.loaded === 0;
  return (
    <div
      ref={box}
      role="group"
      aria-label={t("map.map")}
      className="relative w-full cursor-grab select-none overflow-hidden active:cursor-grabbing"
      // Picking a place: the page must not scroll away. Tracking: up and down still scrolls the page.
      style={{ height, backgroundColor: "#E8EAED", touchAction: picking ? "none" : "pan-y" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDoubleClick={() => zoomBy(1)}
    >
      {view && width > 0
        ? tilesFor(view.center, view.zoom, width, height).map((tile) => (
            <Image
              key={`${tiles.attempt}/${tile.key}`}
              source={{ uri: tileUrl(TILES, tile) }}
              priority
              style={{
                position: "absolute",
                left: tile.left,
                top: tile.top,
                width: 256,
                height: 256,
              }}
              onLoad={() => setTiles((s) => ({ ...s, loaded: s.loaded + 1 }))}
              onError={() => setTiles((s) => ({ ...s, failed: s.failed + 1 }))}
              accessibilityIgnoresInvertColors
            />
          ))
        : null}

      {view && width > 0
        ? markers.map((m) => {
            const look = LOOK[m.kind] ?? LOOK.home;
            const at = pointInView(m, view.center, view.zoom, width, height);
            return (
              <View
                key={m.id}
                pointerEvents="none"
                accessibilityLabel={m.label}
                className="absolute items-center justify-center rounded-full border-2 border-white"
                style={{
                  left: at.left - DOT / 2,
                  top: at.top - DOT / 2,
                  width: DOT,
                  height: DOT,
                  backgroundColor: look.color,
                  zIndex: m.kind === "rider" ? 2 : 1,
                }}
              >
                <Ionicons name={look.icon} size={19} color="#fff" />
              </View>
            );
          })
        : null}

      {picking ? (
        <View
          pointerEvents="none"
          className="absolute"
          style={{ left: "50%", top: "50%", marginLeft: -21, marginTop: -40 }}
        >
          <Ionicons name="location" size={42} color="#D92D20" />
        </View>
      ) : null}

      {broken ? (
        <View className="absolute inset-0 items-center justify-center bg-ink-100 px-6">
          <Text className="text-center text-[14px] text-ink-700">{t("map.notLoaded")}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setTiles((s) => ({ loaded: 0, failed: 0, attempt: s.attempt + 1 }))}
            className="mt-2 rounded-full bg-white px-4 py-2 active:opacity-70"
          >
            <Text className="font-bold text-brand-600">{t("common.retry")}</Text>
          </Pressable>
        </View>
      ) : (
        <View className="absolute right-2 top-1">
          <RoundButton icon="add" label={t("map.zoomIn")} onPress={() => zoomBy(1)} />
          <RoundButton icon="remove" label={t("map.zoomOut")} onPress={() => zoomBy(-1)} />
          {!picking && moved ? (
            <RoundButton icon="scan" label={t("map.showAll")} onPress={() => setMoved(null)} />
          ) : null}
        </View>
      )}

      {/* The licence of the map data asks for this line. */}
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-0 left-0 bg-white/80 px-1.5 py-0.5 text-[10px] text-ink-700"
      >
        © OpenStreetMap
      </a>
    </div>
  );
}
