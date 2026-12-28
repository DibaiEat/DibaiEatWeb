/** A piece of food that flies around the dish (a picture in public/food/bits): decoration only. */
export function Bit({ kind, className = "", style }) {
  return (
    <img src={`/food/bits/${kind}.webp`} alt="" className={`w-full ${className}`} style={style} />
  );
}
