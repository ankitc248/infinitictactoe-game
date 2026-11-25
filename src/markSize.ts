/** X and O share one outer square: both marks have the same width and height. */
export function markGeometry(outer: number, stroke: number) {
  const radius = Math.max(0, outer - stroke / 2)
  return { radius, half: radius, stroke }
}
