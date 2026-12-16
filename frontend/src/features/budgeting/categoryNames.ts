/** Separate an existing leading emoji without changing stored category IDs. */
export function categoryName(value: string) {
  const first =
    [...new Intl.Segmenter("it", { granularity: "grapheme" }).segment(value)][0]
      ?.segment || "";
  const emoji = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(
    first,
  )
    ? first
    : "";
  return { emoji, name: emoji ? value.slice(emoji.length).trimStart() : value };
}
