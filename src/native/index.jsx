"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { Link } from "./router";
import { toCss } from "./style";

export { Alert, DialogHost } from "./dialogs";
export { toast } from "./toast";

/**
 * The building blocks of the screens (View, Text, Pressable...) as plain HTML with Tailwind classes.
 * They keep the names the phone apps use, so a screen is written the same way in both places; here
 * they are ordinary <div>, <button>, <a>, <img> and <input> elements. Base looks: src/styles/base.css.
 */
const cx = (...names) => names.filter(Boolean).join(" ");
const InText = createContext(false);
const InModal = createContext(false);
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const ROLES = { header: "heading", image: "img", adjustable: "group", none: "presentation" };

/** accessibility* props to ARIA, and `dataSet={{ dish: "" }}` to data-dish="". */
function aria(
  { accessibilityRole, accessibilityLabel, accessibilityState, pointerEvents, dataSet = {} },
  native,
) {
  const { selected, checked, disabled, expanded } = accessibilityState ?? {};
  const role = ROLES[accessibilityRole] ?? accessibilityRole;
  const choice = role === "radio" || role === "checkbox" || role === "switch";
  return {
    role: role === native ? undefined : role,
    "aria-label": accessibilityLabel,
    "aria-checked": choice ? Boolean(checked ?? selected) : undefined,
    "aria-selected": role === "tab" ? Boolean(selected) : undefined,
    "aria-pressed": !choice && role !== "tab" && native === "button" ? selected : undefined,
    "aria-disabled": disabled || undefined,
    "aria-expanded": expanded,
    "data-through": pointerEvents === "none" ? "" : undefined,
    ...Object.fromEntries(Object.entries(dataSet).map(([key, value]) => [`data-${key}`, value])),
  };
}

/** onLayout({ nativeEvent: { layout } }) for one element. */
function useLayout(ref, onLayout) {
  const latest = useRef(onLayout);
  useEffect(() => {
    latest.current = onLayout;
  });
  const wanted = Boolean(onLayout);
  useBrowserLayoutEffect(() => {
    const el = ref.current;
    if (!wanted || !el) return undefined;
    const report = () =>
      latest.current?.({
        nativeEvent: {
          layout: {
            x: el.offsetLeft,
            y: el.offsetTop,
            width: el.offsetWidth,
            height: el.offsetHeight,
          },
        },
      });
    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, wanted]);
}

export function View({ ref, className, style, onLayout, children, id, testID, ...rest }) {
  const own = useRef(null);
  useImperativeHandle(ref, () => own.current);
  useLayout(own, onLayout);
  return (
    <div
      ref={own}
      id={id}
      data-testid={testID}
      className={cx("rn-view", className)}
      style={toCss(style)}
      {...aria(rest)}
    >
      {children}
    </div>
  );
}
export const KeyboardAvoidingView = View;

export function Text({ className, style, numberOfLines, selectable, children, onPress, ...rest }) {
  const inside = useContext(InText);
  const clamp = numberOfLines
    ? {
        display: "-webkit-box",
        WebkitBoxOrient: "vertical",
        WebkitLineClamp: numberOfLines,
        overflow: "hidden",
      }
    : null;
  const Tag = inside ? "span" : "div";
  return (
    <InText.Provider value>
      <Tag
        className={cx(
          inside ? null : "rn-text",
          numberOfLines === 1 && "break-all",
          selectable && "select-all",
          className,
        )}
        style={{ ...toCss(style), ...clamp }}
        onClick={onPress}
        {...aria({ ...rest, accessibilityRole: rest.accessibilityRole })}
      >
        {children}
      </Tag>
    </InText.Provider>
  );
}

/**
 * Something to tap. With `href` it is a real link; with `nested` it may hold other buttons (HTML does
 * not allow a <button> inside a <button>).
 */
export function Pressable({
  href,
  replace,
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  hitSlop,
  nested,
  className,
  style,
  children,
  ...rest
}) {
  const props = {
    className: cx("rn-view rn-press", hitSlop && "rn-hit", className),
    style: toCss(style),
    onPointerDown: onPressIn,
    onPointerUp: onPressOut,
    onPointerLeave: onPressOut,
    children: <InText.Provider value={false}>{children}</InText.Provider>,
  };
  const press = (e) => {
    // A button on a card must not also open the card, and a button inside a link must not follow it.
    e.stopPropagation();
    e.preventDefault();
    if (!disabled) onPress?.(e);
  };
  if (href && !disabled)
    return (
      <Link
        href={href}
        replace={replace}
        prefetch={false}
        {...props}
        {...aria({ ...rest, accessibilityRole: null })}
        onClick={(e) => {
          e.stopPropagation();
          onPress?.(e);
        }}
      />
    );
  if (nested)
    return (
      <div
        {...props}
        {...aria({ accessibilityRole: "button", ...rest })}
        tabIndex={disabled ? -1 : 0}
        onClick={press}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) press(e);
        }}
      />
    );
  return (
    <button
      type="button"
      disabled={disabled}
      {...props}
      {...aria(rest, "button")}
      onClick={press}
    />
  );
}

/** Pictures from ImageKit are asked for in the size they are shown (twice that, for sharp screens). */
function sized(uri, width) {
  if (!uri?.startsWith("https://ik.imagekit.io/") || uri.includes("tr=")) return uri;
  const w = typeof width === "number" ? Math.min(1600, Math.ceil(width / 50) * 100) : 900;
  return `${uri}${uri.includes("?") ? "&" : "?"}tr=w-${w},q-80,f-auto`;
}

export function Image({
  source,
  className,
  style,
  resizeMode,
  onLoad,
  onError,
  accessibilityLabel,
  priority,
  pointerEvents,
}) {
  const uri = typeof source === "string" ? source : (source?.uri ?? source?.src);
  const css = toCss(style);
  const [failed, setFailed] = useState(null);
  const box = Array.isArray(style) ? Object.assign({}, ...style) : style;
  if (!uri) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- ImageKit already resizes and converts
    <img
      src={sized(uri, box?.width)}
      alt={accessibilityLabel ?? ""}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      draggable={false}
      data-through={pointerEvents === "none" ? "" : undefined}
      className={cx("rn-image", className)}
      style={{
        objectFit:
          { contain: "contain", stretch: "fill", center: "none" }[resizeMode ?? box?.resizeMode] ??
          "cover",
        ...css,
        ...(failed === uri ? { opacity: 0 } : null), // the coloured box behind stays, no broken-picture icon
      }}
      onLoad={onLoad}
      onError={(e) => {
        setFailed(uri);
        onError?.(e);
      }}
    />
  );
}
Image.getSize = (uri, done, fail) => {
  const img = new window.Image();
  img.onload = () => done(img.naturalWidth, img.naturalHeight);
  img.onerror = () => fail?.();
  img.src = sized(uri);
};

export function ImageBackground({
  source,
  className,
  style,
  imageStyle,
  resizeMode,
  children,
  ...rest
}) {
  return (
    <View className={cx("overflow-hidden", className)} style={style} {...rest}>
      <Image
        source={source}
        resizeMode={resizeMode}
        className="absolute inset-0 h-full w-full"
        style={imageStyle}
      />
      {children}
    </View>
  );
}

const point = (el) => ({
  nativeEvent: {
    contentOffset: { x: el.scrollLeft, y: el.scrollTop },
    contentSize: { width: el.scrollWidth, height: el.scrollHeight },
    layoutMeasurement: { width: el.clientWidth, height: el.clientHeight },
  },
});

/**
 * Sideways it is a scrolling row. Up and down the page itself scrolls (as on any website), so it is a
 * plain box there; inside a sheet it scrolls on its own.
 */
export function ScrollView({
  ref,
  horizontal,
  className,
  style,
  contentContainerStyle,
  contentContainerClassName,
  onScroll,
  onLayout,
  snapToInterval,
  onContentSizeChange,
  children,
}) {
  const inModal = useContext(InModal);
  const own = useRef(null);
  const content = useRef(null);
  useLayout(own, onLayout);
  useLayout(content, onContentSizeChange && (() => onContentSizeChange()));
  const scrolls = horizontal || inModal;
  useImperativeHandle(ref, () => {
    const target = () => (scrolls ? own.current : window);
    return {
      scrollTo: ({ x = 0, y = 0, animated = true }) =>
        target()?.scrollTo({ left: x, top: y, behavior: animated ? "smooth" : "auto" }),
      scrollToEnd: ({ animated = true } = {}) =>
        target()?.scrollTo({
          top: scrolls ? own.current.scrollHeight : document.documentElement.scrollHeight,
          behavior: animated ? "smooth" : "auto",
        }),
    };
  }, [scrolls]);
  return (
    <div
      ref={own}
      className={cx(
        horizontal ? "rn-row-scroll" : inModal ? "rn-sheet-scroll" : "rn-page-scroll",
        snapToInterval && "rn-snap",
        className,
      )}
      style={toCss(style)}
      onScroll={onScroll ? (e) => onScroll(point(e.currentTarget)) : undefined}
    >
      <div
        ref={content}
        className={cx(horizontal ? "rn-row" : "rn-view rn-grow", contentContainerClassName)}
        style={toCss(contentContainerStyle)}
      >
        {children}
      </div>
    </div>
  );
}
export const RefreshControl = () => null;

const node = (Part) => (typeof Part === "function" ? <Part /> : (Part ?? null));

export function FlatList({
  data,
  renderItem,
  keyExtractor = (item, i) => item.id ?? item.key ?? String(i),
  ListHeaderComponent,
  ListEmptyComponent,
  ListFooterComponent,
  ItemSeparatorComponent,
  onEndReached,
  listClassName,
  ...scroll
}) {
  const items = data ?? [];
  const end = useRef(null);
  const reached = useRef(onEndReached);
  useEffect(() => {
    reached.current = onEndReached;
  });
  const wanted = Boolean(onEndReached) && items.length > 0;
  useEffect(() => {
    if (!wanted) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && reached.current?.(),
      { rootMargin: "400px" },
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [wanted, items.length]);
  const rows = items.map((item, index) => (
    <View key={keyExtractor(item, index)}>
      {index > 0 ? node(ItemSeparatorComponent) : null}
      {renderItem({ item, index })}
    </View>
  ));
  return (
    <ScrollView {...scroll}>
      {node(ListHeaderComponent)}
      {items.length === 0 ? (
        node(ListEmptyComponent)
      ) : listClassName ? (
        <div className={listClassName}>{rows}</div>
      ) : (
        rows
      )}
      {wanted ? <div ref={end} /> : null}
      {node(ListFooterComponent)}
    </ScrollView>
  );
}

const KEYBOARDS = {
  "email-address": { type: "email", inputMode: "email" },
  "number-pad": { inputMode: "numeric" },
  numeric: { inputMode: "numeric" },
  "decimal-pad": { inputMode: "decimal" },
  "phone-pad": { type: "tel", inputMode: "tel" },
  url: { type: "url", inputMode: "url" },
  time: { type: "time" }, // the clock of the device; the value is always "13:00"
};

export function TextInput({
  ref,
  value,
  onChangeText,
  onSubmitEditing,
  keyboardType,
  multiline,
  secureTextEntry,
  editable = true,
  placeholderTextColor = "#8A8A94",
  accessibilityLabel,
  autoCorrect,
  autoCapitalize,
  autoFocus,
  className,
  style,
  onFocus,
  onBlur,
  placeholder,
  maxLength,
  autoComplete,
  testID,
}) {
  const own = useRef(null);
  useImperativeHandle(ref, () => own.current);
  // A longer text makes the box taller instead of scrolling inside it.
  useBrowserLayoutEffect(() => {
    const el = own.current;
    if (!multiline || !el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value, multiline]);
  const props = {
    ref: own,
    value: value ?? "",
    placeholder,
    maxLength,
    autoComplete,
    readOnly: !editable,
    autoFocus,
    autoCapitalize: autoCapitalize === "none" ? "off" : autoCapitalize,
    autoCorrect: autoCorrect === false ? "off" : undefined,
    spellCheck: autoCorrect === false ? false : undefined,
    "aria-label": accessibilityLabel ?? undefined,
    "data-testid": testID,
    className: cx("rn-input", className),
    style: { "--placeholder": placeholderTextColor, ...toCss(style) },
    onChange: (e) => onChangeText?.(e.target.value),
    onFocus,
    onBlur,
  };
  if (multiline) return <textarea rows={1} {...props} />;
  return (
    <input
      type={secureTextEntry ? "password" : "text"}
      {...(keyboardType ? KEYBOARDS[keyboardType] : null)}
      {...props}
      enterKeyHint={onSubmitEditing ? "go" : undefined}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing && onSubmitEditing) {
          e.preventDefault();
          onSubmitEditing({ nativeEvent: { text: e.currentTarget.value } });
        }
      }}
    />
  );
}

export function Switch({ value, onValueChange, disabled, trackColor, accessibilityLabel }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(value)}
      aria-label={accessibilityLabel}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onValueChange?.(!value);
      }}
      className={cx(
        "relative h-8 w-[52px] shrink-0 rounded-full transition-colors disabled:opacity-50",
        value ? "bg-brand-500" : "bg-ink-300",
      )}
      style={value && trackColor?.true ? { backgroundColor: trackColor.true } : undefined}
    >
      <span
        className={cx(
          "absolute left-1 top-1 h-6 w-6 rounded-full bg-white shadow transition-transform",
          value && "translate-x-5",
        )}
      />
    </button>
  );
}

export function ActivityIndicator({ size = "small", color = "#F2511E", style }) {
  const px = size === "large" ? 38 : typeof size === "number" ? size : 22;
  return (
    <span
      role="status"
      aria-label="Loading"
      className="inline-block shrink-0 animate-spin rounded-full"
      style={{
        width: px,
        height: px,
        // not `${color}33`: with a short color such as #fff that is no color at all, and nothing is drawn
        border: `${px > 30 ? 4 : 3}px solid color-mix(in srgb, ${color} 25%, transparent)`,
        borderTopColor: color,
        ...toCss(style),
      }}
    />
  );
}

let open = 0;
/** Sheets and pop-ups: over the page, Escape and Back close them, the page behind does not scroll. */
export function Modal({ visible = true, transparent, animationType, onRequestClose, children }) {
  return visible ? (
    <OpenModal full={!transparent} kind={animationType} onClose={onRequestClose}>
      {children}
    </OpenModal>
  ) : null;
}

function OpenModal({ full, kind, onClose, children }) {
  const box = useRef(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement;
    open += 1;
    document.documentElement.classList.add("rn-locked");
    box.current?.focus({ preventScroll: true });
    // Only the sheet on top answers, so Escape closes one at a time.
    const onKey = (e) => {
      const all = document.querySelectorAll("[data-rn-modal]");
      if (all[all.length - 1] !== box.current) return;
      if (e.key === "Escape") close.current?.();
      if (e.key !== "Tab") return;
      const stops = [
        ...box.current.querySelectorAll(
          "a[href],button:not(:disabled),input,textarea,[tabindex='0']",
        ),
      ];
      if (stops.length === 0) return;
      const edge = e.shiftKey ? stops[0] : stops.at(-1);
      if (document.activeElement === edge || !box.current.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? stops.at(-1) : stops[0]).focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      open -= 1;
      if (open === 0) document.documentElement.classList.remove("rn-locked");
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div
      ref={box}
      data-rn-modal
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] flex justify-center bg-black/50 outline-none animate-fade"
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <InModal.Provider value>
        <InText.Provider value={false}>
          <div
            className={cx(
              "rn-sheet",
              full && "rn-sheet-full",
              kind === "slide" && "animate-slide-up",
            )}
          >
            {children}
          </div>
        </InText.Provider>
      </InModal.Provider>
    </div>,
    document.body,
  );
}

// ---- the browser itself ----------------------------------------------------------------------------
const PHONE = { width: 390, height: 844, fontScale: 1 };
let size = PHONE;
const readSize = () => {
  const { innerWidth: width, innerHeight: height } = window;
  if (width !== size.width || height !== size.height) size = { width, height, fontScale: 1 };
  return size;
};
const onResize = (cb) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};
export const useWindowDimensions = () => useSyncExternalStore(onResize, readSize, () => PHONE);

/** False while the server draws the page and for the first moment in the browser. */
export const useMounted = () =>
  useSyncExternalStore(
    useCallback(() => () => {}, []),
    () => true,
    () => false,
  );

export const Platform = { OS: "web", select: (o) => o.web ?? o.default };

export const Linking = {
  /** Phone and mail addresses open their app; websites open in a new tab that cannot touch this one. */
  async openURL(url) {
    if (/^(tel|mailto|sms|geo):/.test(url)) window.location.href = url;
    else if (url.startsWith("https://")) window.open(url, "_blank", "noopener,noreferrer");
    else throw new Error("This address cannot be opened");
  },
};

export const Share = {
  async share({ title, message, url }) {
    if (navigator.share) {
      try {
        await navigator.share({ title, text: message, url });
      } catch {
        // closed without sharing
      }
      return { action: "shared" };
    }
    await navigator.clipboard.writeText([message, url].filter(Boolean).join("\n"));
    return { action: "copied" };
  },
};

export const Vibration = {
  vibrate: (pattern) => navigator.vibrate?.(pattern),
  cancel: () => navigator.vibrate?.(0),
};
