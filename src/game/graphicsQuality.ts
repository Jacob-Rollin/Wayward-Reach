export type GraphicsQuality = 'low' | 'high';

const STORAGE_KEY = 'wayward-reach:graphics';

/** Mobile viewports below 768px default to Low. Desktop defaults to High. */
export function defaultGraphicsQuality(): GraphicsQuality {
  const narrow = window.innerWidth < 768;
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const touch =
    (navigator.maxTouchPoints ?? 0) > 0 ||
    'ontouchstart' in window ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  return narrow && (touch || mobileUa) ? 'low' : 'high';
}

export function loadGraphicsQuality(): GraphicsQuality {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'low' || saved === 'high') return saved;
  } catch {
    // Storage can be unavailable in private mode; use the viewport default.
  }
  return defaultGraphicsQuality();
}

export function saveGraphicsQuality(quality: GraphicsQuality): void {
  try {
    localStorage.setItem(STORAGE_KEY, quality);
  } catch {
    // Ignore storage write failures; the toggle still applies for this session.
  }
}
