/** Keep IDs, coverage, prices and gameplay fields; omit presentation metadata. */
const secondary = new Set(['header_image', 'avatar', 'avatar_url', 'profile_url',
  'icon', 'icon_url', 'img_icon_url', 'short_description', 'description',
  'developers', 'publishers', 'real_name']);

export function compact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compact);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !secondary.has(key))
      .map(([key, item]) => [key, compact(item)]));
  }
  return value;
}

export function encodeOutput(value: unknown, detail: 'compact' | 'detailed'): string {
  return JSON.stringify(detail === 'compact' ? compact(value) : value);
}
