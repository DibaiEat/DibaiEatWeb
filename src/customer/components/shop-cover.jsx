import { coverArt } from "@/customer/lib/food-images";
import { shopArt } from "@/customer/lib/shop-art";

/**
 * A drawn shop with the restaurant's name on its board, cut to any size: `className` gives the size.
 * The name is decoration here, it is always written next to the picture as well.
 */
export function ShopCover({ restaurant, className = "" }) {
  const { image, mirrored, lines } = shopArt(restaurant);
  const emblem = coverArt(restaurant).image;
  const longest = Math.max(...lines.map((l) => l.length), 6);
  return (
    <div aria-hidden="true" className={`shop relative isolate overflow-hidden ${className}`}>
      <span className="shop-wall" style={{ backgroundImage: `url(${image})` }} />
      <div className="shop-front">
        <img
          src={image}
          alt=""
          loading="lazy"
          className={`h-full w-full ${mirrored ? "-scale-x-100" : ""}`}
        />
        <span
          className="shop-sign"
          style={{
            "--letters": longest,
            "--tall": lines.length > 1 ? 0.057 : 0.076,
            "--room": emblem ? 0.54 : 0.68,
          }}
        >
          {emblem ? <img src={emblem} alt="" loading="lazy" className="shop-emblem" /> : null}
          <span>
            {lines.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </span>
        </span>
      </div>
    </div>
  );
}
