/**
 * Extracts a concise intersection or street subtitle from a generated QA question.
 */
export function extractLocationLabel(
  question: string,
  lat: number,
  lng: number
): string {
  const patterns = [
    /along\s+(.+?)\s+at least 5 feet/i,
    /have yellow tactile.*$/i, // handled separately below
    /(?:along|across)\s+(.+?)\??$/i,
    /at\s+(.+?)\s+have yellow tactile/i,
    /near\s+(.+?)\??$/i,
    /at\s+this intersection\??$/i,
  ];

  // Curb ramp format: "Does this curb ramp at Ogden & 9th (SE corner) have yellow tactile bump tiles?"
  const curbMatch = question.match(/curb ramp at\s+(.+?)\s+have\b/i);
  if (curbMatch?.[1]) {
    return curbMatch[1].trim();
  }

  // Sidewalk width format: "Is this sidewalk along Butler Market near Nasu Park at least 5 feet..."
  const widthMatch = question.match(
    /sidewalk\s+(?:along|near)\s+(.+?)\s+at least\b/i
  );
  if (widthMatch?.[1]) {
    return widthMatch[1].trim();
  }

  // Standard sidewalk / crosswalk format ending in "along ...", "across ...", or "near ..."
  for (const regex of [patterns[2], patterns[4]]) {
    const match = question.match(regex);
    if (match?.[1]) {
      return match[1].replace(/\?$/, "").trim();
    }
  }

  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}
