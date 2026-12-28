/** The DEat logo: a serving cloche with speed lines, and the "DEAT / DibaiEat" wordmark. */
export function Logo({ className = "h-10" }) {
  return (
    <span role="img" aria-label="DEat" className="flex items-center gap-1.5 italic">
      <svg viewBox="0 0 128 76" aria-hidden="true" className={`w-auto ${className}`}>
        <g fill="#F2511E">
          <rect y="30" width="30" height="6" rx="3" />
          <rect x="8" y="42" width="26" height="6" rx="3" />
          <rect x="16" y="54" width="22" height="6" rx="3" />
          <circle cx="80" cy="12" r="6" />
          <path d="M40 56a40 40 0 0 1 80 0Z" />
          <rect x="32" y="56" width="96" height="9" rx="4.5" />
        </g>
        <path
          d="M52 46a28 28 0 0 1 24-18"
          fill="none"
          stroke="#fff"
          strokeOpacity=".55"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>
      <span className="leading-none">
        <span className="block text-[26px] font-black leading-7 tracking-tight text-title">
          DEAT
        </span>
        <span className="block text-[13px] font-extrabold leading-4 text-brand-500">DibaiEat</span>
      </span>
    </span>
  );
}

/** The word of a headline that is red, on a yellow brush line. Its headline needs `isolate`. */
export function RedWord({ children }) {
  return (
    <span className="relative inline-block max-w-full text-brand-600">
      <svg
        viewBox="0 0 200 14"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute -bottom-[.1em] left-0 -z-10 h-[.2em] w-full"
      >
        <path
          d="M3 9C46 3 128 2 197 5c-46 0-92 2-128 6"
          fill="none"
          stroke="#FFC21A"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {children}
    </span>
  );
}

/** A headline with its key word in red; the whole of it when `word` is not in the text. */
export function Headline({ text, word }) {
  const at = word ? text.indexOf(word) : -1;
  if (at < 0) return <RedWord>{text}</RedWord>;
  return (
    <>
      {text.slice(0, at)}
      <RedWord>{word}</RedWord>
      {text.slice(at + word.length)}
    </>
  );
}
