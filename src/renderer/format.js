// Text helpers for the now-playing view.

export function formatTime(us) {
  if (us === null || us === undefined || !Number.isFinite(us) || us < 0) return '';
  const total = Math.floor(us / 1_000_000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function metaLine(artist, album) {
  return [artist, album].filter(Boolean).join(' · ');
}
