/* The look of the front page for all the other pages: waves in the corners, and pictures that stand on
   a yellow round table. */

/** Waves that run from the top edge to the right one. */
export function Corner({ className }) {
  return (
    <svg
      viewBox="0 0 300 220"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none absolute -z-10 hidden md:block ${className}`}
    >
      <path fill="#FFD766" d="M0 0C14 52 60 72 118 84 196 100 214 164 300 220V0Z" />
      <path fill="#FF9A2E" d="M48 0C62 42 104 58 160 72 224 88 242 136 300 176V0Z" />
      <path fill="#D8201C" d="M98 0C110 32 146 44 198 56 250 68 266 100 300 130V0Z" />
    </svg>
  );
}

/** Behind a whole page, on a big screen. A phone has the waves of its page header instead. */
export function PageWaves() {
  return (
    <>
      <Corner className="right-0 top-0 h-[clamp(150px,14vw,270px)] w-[clamp(180px,19vw,370px)]" />
      <Corner className="bottom-0 left-0 h-[clamp(120px,11vw,210px)] w-[clamp(170px,18vw,350px)] rotate-180" />
    </>
  );
}

/** A picture on a yellow round table. `beside`: small pictures in front, on the left and the right. */
export function Stand({ art, beside, className = "" }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none relative aspect-[1.42] ${className}`}>
      <svg
        viewBox="0 0 400 104"
        className="absolute inset-x-0 bottom-0 w-full drop-shadow-[0_14px_16px_rgba(120,60,0,.2)]"
      >
        <path fill="#E99B06" d="M4 40v22c0 21 88 38 196 38s196-17 196-38V40Z" />
        <ellipse cx="200" cy="40" rx="196" ry="38" fill="#FFCB3D" />
        <ellipse cx="200" cy="42" rx="150" ry="25" fill="#B46A00" fillOpacity=".22" />
      </svg>
      <svg
        viewBox="0 0 40 40"
        className="absolute right-[4%] top-[2%] h-[15%] w-[11%]"
        stroke="#FFC21A"
        strokeWidth="5"
        strokeLinecap="round"
      >
        <path d="M6 22 3 6M17 19l7-14M24 28l13-7" />
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element -- small local picture */}
      <img
        src={`/art/${art}.webp`}
        alt=""
        className={`page-art absolute inset-x-0 mx-auto object-contain object-bottom ${beside ? "bottom-[19%] h-[80%] w-[70%]" : "bottom-[15%] h-[82%] w-[76%]"}`}
      />
      {beside?.map((food, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- small local picture
        <img
          key={food}
          src={`/food/${food}.webp`}
          alt=""
          className={`page-art absolute bottom-[11%] w-[29%] object-contain [animation-delay:.18s] ${i ? "right-[7%]" : "left-[7%]"}`}
        />
      ))}
    </div>
  );
}
