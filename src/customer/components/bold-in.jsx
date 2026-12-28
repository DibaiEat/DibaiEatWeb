import { useT } from "@/core/i18n";

const MARK = "\u0001";

/**
 * A translated sentence with one emphasised value in it. The sentence keeps its own word order in
 * every language: `id` is the string's key and its {{value}} is where the bold part goes.
 */
export function BoldIn({ id, value, className = "font-extrabold" }) {
  const t = useT();
  const [before, after = ""] = t(id, { value: MARK }).split(MARK);
  return (
    <>
      {before}
      <strong className={className}>{value}</strong>
      {after}
    </>
  );
}
