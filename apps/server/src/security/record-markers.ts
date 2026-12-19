/**
 * Short display markers for internal record ids. Each marker starts at a short
 * prefix and expands only when it collides with another record in the same set.
 */
export function shortMarkers(ids: Iterable<string>, minimum = 8): Map<string, string> {
  const unique = Array.from(new Set(ids));
  const markers = new Map<string, string>();
  for (const id of unique) {
    let length = Math.min(id.length, Math.max(1, minimum));
    for (;;) {
      const candidate = id.slice(0, length);
      const collides = unique.some(
        (other) => other !== id && other.slice(0, Math.min(length, other.length)) === candidate,
      );
      if (!collides || length >= id.length) {
        markers.set(id, candidate);
        break;
      }
      length += 1;
    }
  }
  return markers;
}
