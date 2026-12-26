/**
 * Swaps hex colours in raw SVG text. Used to make Manual mode's neon-red copies of the
 * shared blue art at load time, so there is one drawing per part, not two to keep in step.
 * Matching is case-insensitive on #RRGGBB; each colour is replaced in a single pass, so a
 * replacement can never be swapped again by a later entry.
 */
export function recolorSvg(rawSvg: string, map: Readonly<Record<string, string>>): string {
  const lookup = new Map<string, string>();
  for (const [from, to] of Object.entries(map)) lookup.set(from.toUpperCase(), to);
  if (lookup.size === 0) return rawSvg;
  return rawSvg.replace(/#[0-9a-fA-F]{6}\b/g, (hex) => lookup.get(hex.toUpperCase()) ?? hex);
}
