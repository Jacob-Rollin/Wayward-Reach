// Crisp, colour-coded custom SVG icons for every inventory item type.
import { itemThumbnailDataUrl, onItemThumbnailsChanged } from './itemThumbnails';

interface MetalPalette {
  base: string;
  light: string;
  dark: string;
}

const METALS: Record<string, MetalPalette> = {
  wooden: { base: '#b98a52', light: '#e0b77c', dark: '#6f4d27' },
  bronze: { base: '#c9854f', light: '#f2b67c', dark: '#7e4a22' },
  iron: { base: '#aab6c2', light: '#e2eaf1', dark: '#5e6a76' },
  steel: { base: '#dfe8f0', light: '#ffffff', dark: '#8795a3' },
  mithril: { base: '#68b5f8', light: '#d4ecff', dark: '#2d6f9e' },
  titanium: { base: '#f8fafc', light: '#ffffff', dark: '#94a3b8' },
  plasma: { base: '#7df3ff', light: '#ecfeff', dark: '#3f7fbf' },
  runite: { base: '#14b8a6', light: '#a7f5ec', dark: '#0b5d57' },
  dragon: { base: '#dc2626', light: '#ff9b8f', dark: '#7f1d1d' },
  dragonscale: { base: '#dc2626', light: '#ff9b8f', dark: '#7f1d1d' },
  aether: { base: '#a855f7', light: '#e9d5ff', dark: '#6b21a8' },
  gold: { base: '#facc15', light: '#fff2a1', dark: '#9a7208' },
  silver: { base: '#e2e8f0', light: '#ffffff', dark: '#8f9aa8' },
};

const LOG_COLORS: Record<string, { bark: string; ring: string; grain: string }> = {
  wood: { bark: '#b89465', ring: '#e6c996', grain: '#8f6c43' },
  oak: { bark: '#8f6a3f', ring: '#c89a64', grain: '#6d4c29' },
  willow: { bark: '#9fb47c', ring: '#d3e2b0', grain: '#75895a' },
  yew: { bark: '#557a4a', ring: '#96b887', grain: '#3c5b35' },
  magic: { bark: '#3f9aa0', ring: '#8ef0e6', grain: '#2b6f76' },
  birch: { bark: '#d8d2c4', ring: '#f2ebda', grain: '#8d816c' },
  pine: { bark: '#8d5f38', ring: '#d6a36e', grain: '#654122' },
};

const ORE_COLORS: Record<string, { main: string; light: string; dark: string }> = {
  copper: { main: '#ea580c', light: '#ffc08a', dark: '#9a3412' },
  tin: { main: '#e2e8f0', light: '#ffffff', dark: '#8b97a5' },
  iron: { main: '#a16207', light: '#e7c06b', dark: '#5c3705' },
  coal: { main: '#334155', light: '#7d8ca1', dark: '#0f172a' },
  mithril: { main: '#68b5f8', light: '#d4ecff', dark: '#2d6f9e' },
  runite: { main: '#14b8a6', light: '#a5f3ea', dark: '#0f766e' },
  titanium: { main: '#f8fafc', light: '#ffffff', dark: '#8b97a5' },
  aether: { main: '#a855f7', light: '#e9d5ff', dark: '#6b21a8' },
  aetherShard: { main: '#b07cff', light: '#e8dcff', dark: '#4c2b9a' },
  plasmaCrystal: { main: '#c08cff', light: '#e8fdff', dark: '#5b2fa8' },
  overclockedCore: { main: '#ffb347', light: '#fff0b8', dark: '#a34e12' },
};

const BAR_METAL: Record<string, string> = {
  bronzeBar: 'bronze',
  ironBar: 'iron',
  steelBar: 'steel',
  mithrilBar: 'mithril',
  titaniumBar: 'titanium',
  runiteBar: 'runite',
  silverBar: 'silver',
  goldBar: 'gold',
  aetherBar: 'aether',
};

/** Tier-accurate metallic palette for bar icons. */
const BAR_METALS: Record<string, MetalPalette> = {
  bronze: { base: '#cd7f32', light: '#f7c78f', dark: '#7a4418' },
  iron: { base: '#71717a', light: '#d4d4de', dark: '#3f3f46' },
  steel: { base: '#cbd5e1', light: '#ffffff', dark: '#778391' },
  mithril: { base: '#68b5f8', light: '#d4ecff', dark: '#2d6f9e' },
  runite: { base: '#14b8a6', light: '#a7f5ec', dark: '#0b5d57' },
  titanium: { base: '#f1f5f9', light: '#ffffff', dark: '#9aa7b4' },
  silver: { base: '#e2e8f0', light: '#ffffff', dark: '#8f9aa8' },
  gold: { base: '#facc15', light: '#fff2a1', dark: '#9a7208' },
  aether: { base: '#a855f7', light: '#e9d5ff', dark: '#6b21a8' },
};

const STROKE = '#1b130d';

function wrap(inner: string): string {
  return `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" stroke-linejoin="round" stroke-linecap="round">${inner}</svg>`;
}

function logIcon(kind: string): string {
  const c = LOG_COLORS[kind] ?? LOG_COLORS.wood;
  return wrap(
    `<g transform="rotate(-28 16 16)">` +
      `<rect x="5" y="9.5" width="22" height="13" rx="6.5" fill="${c.bark}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M14 12.5h9M14 16h10M14 19.5h9" stroke="${c.grain}" stroke-width="1.3"/>` +
      `<ellipse cx="9.3" cy="16" rx="4.1" ry="6.3" fill="${c.ring}" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<ellipse cx="9.3" cy="16" rx="2.1" ry="3.3" fill="none" stroke="${c.grain}" stroke-width="1.1"/>` +
      `<circle cx="9.3" cy="16" r="0.9" fill="${c.grain}"/>` +
      `</g>`,
  );
}

function oreIcon(kind: string): string {
  const c = ORE_COLORS[kind] ?? ORE_COLORS.copper;
  return wrap(
    // Two-tone weathered granite boulder (#8c96a4 sunlit facet, #64748b shadow).
    `<path d="M3.8 22.4 6.4 11.6 12.6 5.4l9.2 2.4 5.4 8.8-3.6 9.4-12.2 1.6Z" fill="#8c96a4" stroke="#1e293b" stroke-width="1.7"/>` +
      `<path d="M12.6 5.4 22 8l5.2 8.6-3.4 9.4-5.6-3.2 2.2-8.4-7.8-3.2Z" fill="#64748b"/>` +
      `<path d="M12.6 5.4 21 12.4 13.6 17 5.4 15.6Z" fill="#a4aebb" opacity="0.85"/>` +
      `<path d="M12.6 5.4 7.4 12l6.2 4 7.4-3.6Z" fill="none" stroke="#c7d0da" stroke-width="0.8" opacity="0.55"/>` +
      `<path d="M3.8 22.4 13.6 17l7.8 6.4-3 5.2-11.6-.2Z" fill="#64748b"/>` +
      // Three cleanly separated ore nuggets: upper-centre, bottom-left, bottom-right.
      `<g stroke="#1e293b" stroke-width="1.25" stroke-linejoin="round">` +
        `<path d="M13.8 8.2 16.8 6.6l3.2 1.6 1 3-2 2.5-3.6.5-2.4-2.1Z" fill="${c.main}"/>` +
        `<path d="M15.2 8.3 16.8 7.5l1.2 1.4-1.5 1.8-1.4-.9Z" fill="${c.light}" stroke="none"/>` +
        `<path d="M6.2 19.2 8.7 17.5l2.7 1.2.7 2.5-1.8 2.1-2.8-.3-1.3-1.9Z" fill="${c.main}"/>` +
        `<path d="M7.6 19.1 8.9 18.3l1 .6-.8 1.3-1-.3Z" fill="${c.light}" stroke="none"/>` +
        `<path d="M18.4 19.1 21 17.3l3.1 1.1 1.3 2.4-1.5 2.6-3.1.4-2.4-1.7Z" fill="${c.main}"/>` +
        `<path d="M20.4 19l1.4-.8 1.3.7-.5 1.3-1.4.2-.8-1.4Z" fill="${c.light}" stroke="none"/>` +
      `</g>` +
      // Crisp seam accents between nuggets keep them visually separate.
      `<path d="M12.8 15.2 15.8 14.2M15.6 10.8 16.4 13.8M9.4 16.8 11 18.3M21.8 15.7 20.6 17.6" stroke="#475569" stroke-width="0.9" fill="none" opacity="0.8"/>`,
  );
}

function crystalClusterIcon(main: string, light: string, dark: string): string {
  return wrap(
    `<path d="M11 25 9.5 12.5 14 6l4.8 5.2-1.2 14Z" fill="${main}" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M14 6 14.2 25M14 6 9.5 12.5M14 6l4.8 5.2" fill="none" stroke="${light}" stroke-width="1.2" opacity="0.8"/>` +
      `<path d="M6.4 25 5 15.8 8.8 12l2.4 5.4L10 25Z" fill="${dark}" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M21 25.2 19.8 16.4 23.8 12l2.6 6-1.6 7Z" fill="${main}" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M23.8 12v13" stroke="${light}" stroke-width="1" opacity="0.7"/>` +
      `<path d="M8 25h19" stroke="#3b3a3a" stroke-width="2.2" stroke-linecap="round"/>` +
      `<circle cx="15.8" cy="12.8" r="1.1" fill="${light}"/>`,
  );
}

function woolIcon(ball: boolean): string {
  if (ball) {
    return wrap(
      `<path d="M15.8 5.6c4.4-.2 8.4 3 8.8 7.5.4 4.6-3 8.6-7.7 9-4.7.4-8.8-3-9.2-7.6-.4-4.7 3.3-8.7 8.1-8.9Z" fill="#f5f0e2" stroke="${STROKE}" stroke-width="1.5"/>` +
        `<path d="M9.6 11.2c2.4 1.8 4.2 3.6 6.2 6.6M13.2 7.4c2.8 2 4.4 4 6.2 7.6M19.8 7.8c-1 3-2.4 5.2-4.8 7.6M8.4 17.4c2.8-.4 5.6-1.6 8.6-3.6" fill="none" stroke="#c9c0a8" stroke-width="1.2"/>` +
        `<path d="M18.8 22.2c2.6.4 4.6 2 5.2 4.4M19.2 22.6l4.6 3.2" stroke="#d7ad62" stroke-width="1.3" fill="none"/>` +
        `<path d="M9.6 13.4c1.5-2.2 3.3-3.8 5.4-4.7" fill="none" stroke="#ffffff" stroke-width="1.4" opacity="0.8"/>`,
    );
  }
  return wrap(
    `<path d="M8.2 19.2c-1-3.2.6-6.8 3.6-7.8 1.2-2.5 4-3.6 6.4-2.7 2.6-.6 5.1.9 5.7 3.5 2.2 1 3.1 3.8 1.8 6-1.3 2.2-4.2 2.9-6.6 1.8-2.1 2.1-5.6 2.7-8 .8-1.1-.7-1.9-1.6-2.9-1.6Z" fill="#f7f3e7" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M11 15.4c1.8.4 3.4 1.5 4.4 3.1M15.8 10.8c1.6 1.2 2.7 2.8 3.2 4.8M19.8 12.2c-.7 1.7-1.7 3.1-3.2 4.2" fill="none" stroke="#cbc2aa" stroke-width="1.2"/>` +
      `<path d="M9.6 14c1.2-1.8 2.7-3 4.4-3.8" fill="none" stroke="#ffffff" stroke-width="1.3" opacity="0.9"/>`,
  );
}

function wheatIcon(sack: boolean): string {
  if (sack) {
    return wrap(
      `<path d="M10.4 10.8c1.8-1.4 3.8-1.4 5.6-2.4 1.8 1 3.8 1 5.6 2.4 2 4.2 2.4 8.8 1.2 13.8-2.6 1.8-5.4 2.4-8 2.4s-5.4-.6-8-2.4c-1.2-5-.8-9.6 1.2-13.8Z" fill="#d8b680" stroke="${STROKE}" stroke-width="1.6"/>` +
        `<path d="M11.2 10.4c1.2-1.8 2.8-2.4 4.8-2.8 2 .4 3.6 1 4.8 2.8-1.6.8-3.2 1.2-4.8 1.2s-3.2-.4-4.8-1.2Z" fill="#ead1a2" stroke="${STROKE}" stroke-width="1.3"/>` +
        `<path d="M10.2 10.8c2 1.4 4 2 6 2s4-.6 6-2" fill="none" stroke="#8c6a3a" stroke-width="1.5"/>` +
        `<path d="M13.2 17.4c1.8-1.1 3.8-1.1 5.6 0-1.8 1.2-3.8 1.2-5.6 0Z" fill="#f2dfb4" stroke="#9d7b45" stroke-width="1"/>`,
    );
  }
  return wrap(
    `<g transform="rotate(-14 16 16)">` +
      `<path d="M16 29V10" stroke="#b98a42" stroke-width="1.8" stroke-linecap="round"/>` +
      `<path d="M16 8.4c1.6-2 3-2.8 4.6-3.4-.4 2-1.4 3.6-3 4.8M16 8.4c-1.6-2-3-2.8-4.6-3.4.4 2 1.4 3.6 3 4.8" fill="#e8c257" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<path d="M16 13.6c1.8-1.6 3.4-2.2 5-2.4-.6 2-1.8 3.4-3.6 4.4M16 13.6c-1.8-1.6-3.4-2.2-5-2.4.6 2 1.8 3.4 3.6 4.4" fill="#d9aa42" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<path d="M16 19c1.8-1.6 3.4-2.2 5-2.4-.6 2-1.8 3.4-3.6 4.4M16 19c-1.8-1.6-3.4-2.2-5-2.4.6 2 1.8 3.4 3.6 4.4" fill="#e8c257" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<path d="M13 24.2c1.8 1.8 4.2 1.8 6 0" fill="none" stroke="#8c5a2a" stroke-width="2"/>` +
      `</g>`,
  );
}

function berriesIcon(glowing: boolean): string {
  const main = glowing ? '#7df3ff' : '#d93b3b';
  const light = glowing ? '#ecfeff' : '#ff9b8c';
  return wrap(
    `<path d="M16 6c-2.6 2.4-3.4 5.4-1.6 9.2M16 8.6c2.2-2.2 4.8-3 7.2-2.8-1 2.8-3.2 4.6-6 5.4" fill="none" stroke="#3f7a42" stroke-width="1.7" stroke-linecap="round"/>` +
      `<path d="M17 6.2c2-2.2 4.6-2.8 6.8-2.2-.6 2.2-2.4 3.7-4.8 4.2Z" fill="#5cae57" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<circle cx="10.2" cy="19" r="4.1" fill="${main}" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<circle cx="19.2" cy="20.2" r="4.4" fill="${main}" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<circle cx="15.6" cy="13.4" r="3.8" fill="${main}" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<circle cx="14.5" cy="12.2" r="1.2" fill="${light}"/><circle cx="8.8" cy="17.6" r="1.1" fill="${light}"/><circle cx="17.8" cy="18.6" r="1.2" fill="${light}"/>` +
      (glowing ? `<circle cx="15.6" cy="13.4" r="6" fill="none" stroke="#7df3ff" stroke-width="0.8" opacity="0.55"/>` : ''),
  );
}

function herbIcon(leaf: string, light: string, glow: string): string {
  return wrap(
    `<path d="M16 27V9" stroke="#3f7a42" stroke-width="1.8" stroke-linecap="round"/>` +
      `<path d="M16 12.2c-1.2-3.4.2-6.4 3.2-8.2 1 3.6.2 6.8-3.2 8.2ZM16 17.2c4.2-2.4 7.4-1.4 9.4 1.6-3.4 1.8-6.8 1.4-9.4-1.6ZM16 20.8c-4.2-1.8-7.4-.4-9 2.8 3.4 1.2 6.6.2 9-2.8ZM16 15.2c2.8-3.4 5.8-4 8.4-2.6-1.8 3-4.8 4.2-8.4 2.6Z" fill="${leaf}" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M16 15.2c-2.4-2.8-5.4-3.4-7.8-1.8 1.6 2.8 4.4 3.8 7.8 1.8Z" fill="${light}" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<circle cx="17.8" cy="11.4" r="1.1" fill="${glow}"/><circle cx="20.4" cy="12.8" r="0.9" fill="${glow}"/>`,
  );
}

function shearsIcon(): string {
  return wrap(
    // Heavy-duty U-bow sheep shears: two wide forged blades and a spring-steel U-loop.
    `<path d="M15.8 19.8 4.6 5.4l4.6-1.4 8 13Z" fill="#cbd5e1" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M16.2 19.8 27.4 5.4 22.8 4l-8 13Z" fill="#e2e8f0" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M7 6.2 15.4 17.6M25 6.2 16.6 17.6" stroke="#f8fafc" stroke-width="1.2" opacity="0.9"/>` +
      `<path d="M11.4 17.8 16 18.6 20.6 17.8" fill="none" stroke="#596673" stroke-width="1.6"/>` +
      // Curved spring-steel U-loop handle.
      `<path d="M12.4 19.8C6.2 22.6 6.6 29.2 16 29.2s9.8-6.6 3.6-9.4" fill="none" stroke="#4b5864" stroke-width="4.2" stroke-linecap="round"/>` +
      `<path d="M12.4 19.8C6.2 22.6 6.6 29.2 16 29.2s9.8-6.6 3.6-9.4" fill="none" stroke="#a9b6c2" stroke-width="1.7" stroke-linecap="round"/>` +
      `<path d="M8.6 24.2c.8 2.2 2.8 3.6 5.2 4" fill="none" stroke="#eef4f8" stroke-width="0.9" opacity="0.75"/>` +
      // Brass rivet accents at the pivot and spring mounts.
      `<circle cx="16" cy="18.4" r="1.9" fill="#d6a23f" stroke="${STROKE}" stroke-width="1"/>` +
      `<circle cx="15.5" cy="17.9" r="0.6" fill="#fff0b8"/>` +
      `<circle cx="12.2" cy="20.2" r="1.4" fill="#c99235" stroke="${STROKE}" stroke-width="0.9"/>` +
      `<circle cx="19.8" cy="20.2" r="1.4" fill="#c99235" stroke="${STROKE}" stroke-width="0.9"/>`,
  );
}

function bowstringIcon(): string {
  return wrap(
    `<path d="M7.4 5.2c8 4.4 10.4 15.4 2 22.2" fill="none" stroke="#c9a26b" stroke-width="3" stroke-linecap="round"/>` +
      `<path d="M7.4 5.2 9.4 27.4" fill="none" stroke="#f2ead6" stroke-width="1.3"/>` +
      `<path d="M18.4 10.2c4.4-.8 7.2 2 6.8 6.2-.4 3.6-3.6 6.2-7.8 5.8-3.8-.4-6.2-2.8-6.2-5.8" fill="none" stroke="#e5d6ae" stroke-width="2.2"/>` +
      `<path d="M12 20.4l-1.8 4.8 4.4-2.2" fill="#d8c690" stroke="${STROKE}" stroke-width="1.2"/>`,
  );
}

function barIcon(metalName: string): string {
  const c = BAR_METALS[metalName] ?? BAR_METALS.bronze;
  return wrap(
    // 3D beveled trapezoidal RuneScape-style metal ingot.
    `<path d="M5.6 14.8 9.4 8.6h13.4l3.6 6.2-2.4 3.2H8Z" fill="${c.base}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M9.4 8.6h13.4l-2.2 6.2H7.2Z" fill="${c.light}" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<path d="M10.6 10.2h7.2l-1.2 3.2H9.2Z" fill="#ffffff" opacity="0.42"/>` +
      `<path d="M8 18h17.2l-1.1 6-2.7 3.2H11.8L9 24Z" fill="${c.base}" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M25.2 18h2.4l-1.3 6.2-3.2 3.2-1.2-2.2Z" fill="${c.dark}" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M11.8 24h12.2l-1 2.2H12.8Z" fill="${c.dark}" opacity="0.8"/>` +
      `<path d="M10.4 19.6h13" stroke="${c.light}" stroke-width="1.1" opacity="0.65"/>` +
      `<path d="M23.4 20.2v5.4" stroke="${c.dark}" stroke-width="1.1" opacity="0.75"/>`,
  );
}

function fishIcon(raw: boolean, variant: 'fish' | 'shrimp' | 'trout' | 'lobster' | 'swordfish', roast = false): string {
  const body = raw ? '#9dc3dc' : '#e79a55';
  const light = raw ? '#e4f2fb' : '#ffd39b';
  const dark = raw ? '#587c95' : '#9a5626';
  let shape = '';
  if (variant === 'shrimp') {
    shape =
      `<path d="M21.5 7.5c-7.2.4-12.4 5.4-12.4 11.2 0 4.9 3.8 8 8.6 8 3.2 0 5.8-1.7 7-4.7-3.2 1.3-7.4.5-8.8-3-1.2-2.9.4-6.2 4-7.3 2.8-.8 4.9-1.4 5.8-3-1.6-.9-2.8-1.3-4.2-1.2Z" fill="${body}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M12.5 17.4c1.2-2.8 3.7-4.6 6.8-5.2" fill="none" stroke="${dark}" stroke-width="1.3"/>` +
      `<path d="M14.6 25.6c2.2 1 4.8.8 6.6-.6" fill="none" stroke="${dark}" stroke-width="1.2"/>` +
      `<path d="M22.8 7.3 26.4 5M23.8 9.4l4.1-.7" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<circle cx="19.4" cy="12.2" r="1" fill="${STROKE}"/>`;
  } else if (variant === 'lobster') {
    shape =
      `<path d="M11 12.5c-2.8-2.4-5.6-2-6.9.6 2 0 3.3.9 4.1 2.3" fill="${body}" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M21 12.5c2.8-2.4 5.6-2 6.9.6-2 0-3.3.9-4.1 2.3" fill="${body}" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<ellipse cx="16" cy="18.2" rx="6" ry="8.2" fill="${body}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M10.6 15h10.8M10.3 18.4h11.4M10.8 21.8h10.4" stroke="${dark}" stroke-width="1.2"/>` +
      `<path d="M12.4 26.2 16 30l3.6-3.8-1.8.5L16 25l-1.8 1.7Z" fill="${light}" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M10.6 11.6c-1.2-1.6-2.7-2.6-4.4-3M21.4 11.6c1.2-1.6 2.7-2.6 4.4-3" stroke="${STROKE}" stroke-width="1.4" fill="none"/>` +
      `<circle cx="13.4" cy="9.6" r="1" fill="${STROKE}"/><circle cx="18.6" cy="9.6" r="1" fill="${STROKE}"/>`;
  } else if (variant === 'swordfish') {
    shape =
      `<path d="M3.4 16h3.2c2.2-4.8 8.2-6.8 14.4-4.2L27.6 8l-3.8 8 3.8 8-6.6-3.8c-6.2 2.6-12.2.6-14.4-4.2H3.4Z" fill="${body}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M9 15.6c4.2 2 9 2 13.4.4" fill="none" stroke="${light}" stroke-width="2"/>` +
      `<path d="M13 9.4 10.2 5.6l5 2.2M12.4 22.2 9.6 26l5-2.2" fill="${body}" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M16.6 13.4c1 1.6 1 3.6 0 5.2M19.8 13.2c.8 1.7.8 3.7-.1 5.4" fill="none" stroke="${dark}" stroke-width="1.1"/>` +
      `<circle cx="11.4" cy="14.6" r="1.1" fill="${STROKE}"/>`;
  } else if (variant === 'trout') {
    shape =
      `<path d="M4.5 16c4.2-6.4 13.6-7.4 20.2-2.8L29.5 9v14l-4.8-4.2C18.1 23.4 8.7 22.4 4.5 16Z" fill="${body}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M6.6 16c4.4 3 11.2 3.4 16.8.6" fill="none" stroke="${light}" stroke-width="2.1"/>` +
      `<path d="M14.6 10.8c1.4 2.8 1.6 7 .4 10.4M19 10.6c1.3 2.9 1.4 7 .2 10.2" fill="none" stroke="${dark}" stroke-width="1.1"/>` +
      `<circle cx="9.6" cy="14.2" r="1.1" fill="${STROKE}"/>`;
  } else {
    shape =
      `<path d="M4.5 16c4.4-6.6 14.2-7.6 21-3l4-4.2v14.4l-4-4.2c-6.8 4.6-16.6 3.6-21-3Z" fill="${body}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M7 16c4.6 2.9 11.4 3.3 17 .5" fill="none" stroke="${light}" stroke-width="2.2"/>` +
      `<path d="M13 14.2c3.8 1.6 8.3 1.4 11.8-.4" fill="none" stroke="${dark}" stroke-width="1.2"/>` +
      `<circle cx="10.2" cy="13.8" r="1.1" fill="${STROKE}"/>` +
      `<path d="M18 8.6 16.4 6M21 9.8l.6-3" stroke="${dark}" stroke-width="1.1"/>`;
  }
  if (roast) {
    shape +=
      `<path d="M25 4.2c1.7 1.5 2.7 2.8 2.7 4.6a2.7 2.7 0 0 1-5.4 0c0-1.1.6-2 1.4-3 .3.7.7 1.1 1.2 1.4-.2-1.1 0-2.1.1-3Z" fill="#ffb347" stroke="${STROKE}" stroke-width="1"/>`;
  }
  return wrap(shape);
}

function meatIcon(raw: boolean): string {
  const meat = raw ? '#b92d3a' : '#9b5537';
  const light = raw ? '#e85a64' : '#c27a52';
  const dark = raw ? '#6e1725' : '#5f321f';
  const fat = raw ? '#f8e6cf' : '#efd2a6';
  const bone = '#fbf3e4';
  return wrap(
    // Marbled steak cut with a creamy fat rim and angled white T-bone/rib bone.
    `<path d="M5.4 18.2c-.6-5 2.8-9.8 8-11.2 5-1.3 10.2.4 12.8 4.2 2.2 3.3 1.8 7.8-1.2 10.6-3.1 2.9-8.2 3-11.8 1.7-3.3-1.2-6.8-1.9-7.8-5.3Z" fill="${fat}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M8.2 18c-.2-4 2.6-7.8 6.6-9 4.1-1.2 8.6 0 10.6 3.2 1.8 2.8 1.2 6.2-1.2 8.4-2.6 2.3-6.8 2.4-9.8 1.4-2.8-.9-5.8-1.3-6.2-4Z" fill="${meat}" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M10.2 16.8c.4-2.4 2-4.6 4.4-5.8" fill="none" stroke="${light}" stroke-width="2" stroke-linecap="round"/>` +
      // Angled white T-bone with a rib branch.
      `<path d="M8.8 21.4c3.2-2.6 6.8-4.6 11-6.2" fill="none" stroke="${STROKE}" stroke-width="4.2" stroke-linecap="round"/>` +
      `<path d="M8.8 21.4c3.2-2.6 6.8-4.6 11-6.2" fill="none" stroke="${bone}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M15.8 12.4c1.4 2.8 1.2 6-.2 8.8" fill="none" stroke="${STROKE}" stroke-width="4" stroke-linecap="round"/>` +
      `<path d="M15.8 12.4c1.4 2.8 1.2 6-.2 8.8" fill="none" stroke="${bone}" stroke-width="2.4" stroke-linecap="round"/>` +
      `<circle cx="8.4" cy="21.8" r="2.1" fill="${bone}" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<circle cx="15.4" cy="11.8" r="1.9" fill="${bone}" stroke="${STROKE}" stroke-width="1.2"/>` +
      // Creamy fat marbling lines.
      `<path d="M19.2 11.4c2.2 1 3.4 2.8 3.4 5.2M20.6 19.6c1.8-.8 3.2-2.2 3.8-4M16.6 21.4c2.4-.4 4.4-1.4 6-3" fill="none" stroke="${fat}" stroke-width="1.25" stroke-linecap="round" opacity="0.92"/>` +
      `<path d="M11.4 15.8c1.2-1.4 2.8-2.4 4.4-2.8" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.35"/>` +
      `<path d="M22.6 21.2c1.4-.8 2.6-2 3.2-3.4" fill="none" stroke="${dark}" stroke-width="1.1" opacity="0.7"/>`,
  );
}

function rationIcon(hearty: boolean): string {
  if (hearty) {
    return wrap(
      `<path d="M5.5 16.5h21c-.6 5.4-4.4 8.8-10.5 8.8S6.1 21.9 5.5 16.5Z" fill="#b57340" stroke="${STROKE}" stroke-width="1.6"/>` +
        `<path d="M7 16.5h18" stroke="#ffd36e" stroke-width="2"/>` +
        `<path d="M9.5 13.5c0-2 1.5-2.4 1.5-4.2M15.6 13.5c0-2.4 1.8-2.7 1.8-5M21.6 13.5c0-2 1.5-2.4 1.5-4.2" fill="none" stroke="#f4e6c8" stroke-width="1.6"/>` +
        `<circle cx="12" cy="19.4" r="1.3" fill="#ff9a5a"/><circle cx="17.4" cy="20" r="1.2" fill="#8ec76a"/><circle cx="20.8" cy="18.8" r="1.1" fill="#ffd36e"/>`,
    );
  }
  return wrap(
    `<path d="M5.5 21.5c0-6.4 4.6-11 10.5-11s10.5 4.6 10.5 11v2.5H5.5Z" fill="#d9a066" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M8.5 17.5h15" stroke="#ffcf8a" stroke-width="2"/>` +
      `<path d="M10 22.5v3.4M16 22.5v3.4M22 22.5v3.4" stroke="${STROKE}" stroke-width="1.4"/>` +
      `<path d="M10.5 13.8h11" stroke="#a46d3a" stroke-width="1.3"/>` +
      `<circle cx="16" cy="10.2" r="2" fill="#e8b475" stroke="${STROKE}" stroke-width="1.3"/>`,
  );
}

function boneIcon(): string {
  return wrap(
    `<g transform="rotate(-38 16 16)">` +
      `<rect x="9" y="13" width="14" height="6" rx="2.4" fill="#efe7d2" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<circle cx="8" cy="12.4" r="2.7" fill="#f6efdc" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<circle cx="8" cy="19.6" r="2.7" fill="#f6efdc" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<circle cx="24" cy="12.4" r="2.7" fill="#f6efdc" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<circle cx="24" cy="19.6" r="2.7" fill="#f6efdc" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M12.5 16h7" stroke="#c8bfa6" stroke-width="1.3"/>` +
      `</g>`,
  );
}

function cowhideIcon(): string {
  return wrap(
    // Stretched cream-and-tan cattle pelt with dark patches and stitched edges.
    `<path d="M10.2 4.8c2.6 2.4 4.2 3.2 5.8 3.2s3.2-.8 5.8-3.2l2.8 3.4-3.6 4.4 2.6 5.2-3.8 3.8c-1.6 2.2-2.6 3.4-3.8 4.6-1.2-1.2-2.2-2.4-3.8-4.6l-3.8-3.8 2.6-5.2-3.6-4.4Z" fill="#e7c796" stroke="#3d2a1c" stroke-width="1.6"/>` +
      `<path d="M12.6 8.2c2.2 1.4 4.6 1.4 6.8 0" fill="none" stroke="#f8ead2" stroke-width="1.3" opacity="0.85"/>` +
      // Dark-brown cattle spots.
      `<path d="M10.6 12.2c1.8-1.4 4-1 4.8.8.7 1.5-.2 3.4-1.8 4.1-1.8.8-3.8-.2-4.3-2-.4-1.2.1-2.3 1.3-2.9Z" fill="#6d4529" stroke="#3d2a1c" stroke-width="0.9"/>` +
      `<path d="M18.2 16.2c2.2-1.2 4.6-.2 5.2 1.8.5 1.8-.9 3.6-2.8 4.1-2 .5-3.9-.8-4.2-2.7-.2-1.2.3-2.5 1.8-3.2Z" fill="#5a3721" stroke="#3d2a1c" stroke-width="0.9"/>` +
      `<ellipse cx="18.4" cy="10.4" rx="2.2" ry="1.5" fill="#7a5031" stroke="#3d2a1c" stroke-width="0.8"/>` +
      // Stitched hide edges.
      `<path d="M11 8.4c1.9 1.7 3.3 2.4 5 2.4s3.1-.7 5-2.4" fill="none" stroke="#fff3dc" stroke-width="1" stroke-dasharray="1.4 1.8" opacity="0.9"/>` +
      `<path d="M9.2 12.4 7.8 14.7l2.2 4.4-3.1 3.1 3.1 3c1.6 2.1 2.5 3.1 3.6 4.2m7.4-16.9 1.4 2.2-2.2 4.4 3.1 3.1-3.1 3c-1.6 2.1-2.5 3.1-3.6 4.2" fill="none" stroke="#7a5636" stroke-width="1" stroke-dasharray="1.2 1.7" opacity="0.9"/>`,
  );
}

function monsterHideIcon(): string {
  return wrap(
    // Jagged charcoal-and-emerald scaly beast pelt with three bone dorsal spikes.
    `<path d="M8.2 6.6 11.6 9l4.4-2.8L20.4 9l3.4-2.4 1.8 5.2-2.6 3.4 3.8 2.8-2.2 5.4-4.4 1.2-2.2 4.6-2.8-2.6-3 2.2-2-4.4-4.6-.8-1.6-5.2 3.6-3.2-2.4-3.8Z" fill="#2f3733" stroke="${STROKE}" stroke-width="1.6"/>` +
      // Bone-white dorsal spikes/ridges along the top edge.
      `<path d="M9.2 8.2 8 3.4l4.2 4.2Z" fill="#f1e8d4" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<path d="M16 7.8 16.4 2.6 19 8Z" fill="#fbf3e2" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<path d="M22.8 8.2 24.2 3.6 25.6 9.4Z" fill="#f1e8d4" stroke="${STROKE}" stroke-width="1.2"/>` +
      // Mossy-emerald scales and ridge plates.
      `<path d="M12.2 12.2c2.4-1.4 5.2-1.4 7.6.2 1.8 1.4 2 4.2.4 5.8-2 1.8-5.8 1.8-7.8 0-1.6-1.6-1.8-4.6-.2-6Z" fill="#3f6b4c" stroke="#1d2b22" stroke-width="1.1"/>` +
      `<path d="M12 17.2c2.2 1.2 4.6 2.2 7 3.2M19.6 11.8c1.2 1.4 1.8 3 1.8 4.8M11.8 22.2c2.4-.2 4.8-1 6.8-2.4" fill="none" stroke="#7bb38a" stroke-width="1" opacity="0.85"/>` +
      `<path d="M14 13.6c1.3-.6 2.8-.6 4.1 0M13.4 16.4c1.6.8 3.6.8 5.2 0M12.4 20.2c1.6 1.2 3.8 1.2 5.4 0" fill="none" stroke="#22352a" stroke-width="1.1"/>`,
  );
}

function arrowsIcon(): string {
  let out = '';
  for (const offset of [-5, 0, 5]) {
    out +=
      `<g transform="translate(${offset} 0) rotate(38 16 16)">` +
      `<path d="M16 4 18.6 9.6h-5.2Z" fill="#c8d2da" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<rect x="15" y="9" width="2" height="16" fill="#c9a26b" stroke="${STROKE}" stroke-width="1.1"/>` +
      `<path d="M15 25.5 12.2 29h3.8Z" fill="#e8e2d2" stroke="${STROKE}" stroke-width="1.1"/>` +
      `<path d="M17 25.5 19.8 29H16Z" fill="#d8cfba" stroke="${STROKE}" stroke-width="1.1"/>` +
      `</g>`;
  }
  return wrap(out);
}

function armorVestIcon(base: string, light: string, dark: string, scale: boolean): string {
  const scales = scale
    ? `<path d="M11 14h10M11 18h10M12 22h8" stroke="${light}" stroke-width="1.2" opacity="0.75"/><path d="M14 12l2 2 2-2M14 16l2 2 2-2M15 20l1 2 1-2" stroke="${dark}" stroke-width="1"/>`
    : '';
  return wrap(
    `<path d="M10.5 6.5 16 9l5.5-2.5 4.5 3-1.8 5-2.2-.6V26H10v-12l-2.2.6L6 9.5Z" fill="${base}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M13 9.5c.8 2 2 3 3 3s2.2-1 3-3" fill="none" stroke="${dark}" stroke-width="1.3"/>` +
      `<path d="M9 13.5c1.6 1 3.4 1 5 .2M23 13.5c-1.6 1-3.4 1-5 .2" fill="none" stroke="${light}" stroke-width="1.3"/>` +
      `<path d="M12 22.5h8" stroke="${dark}" stroke-width="1.4"/>` +
      scales,
  );
}

function armorLegsIcon(base: string, light: string, dark: string, scale: boolean): string {
  const scales = scale
    ? `<path d="M10 12h5M17 12h5M10.5 16h4.6M16.9 16h4.6" stroke="${light}" stroke-width="1.1" opacity="0.7"/>`
    : '';
  return wrap(
    `<path d="M8.5 6h15l-1 7-2 15h-4.5L16 16l-1 12H10.5L8.5 13Z" fill="${base}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M8.8 9.5h14.4" stroke="${dark}" stroke-width="1.8"/>` +
      `<path d="M11.5 13v9M20.5 13v9" stroke="${light}" stroke-width="1.2" opacity="0.8"/>` +
      scales,
  );
}

function swordIcon(metalName: string, dagger: boolean): string {
  const c = METALS[metalName] ?? METALS.bronze;
  const blade = dagger
    ? `<path d="M13 4.5 18.5 11l-.7 10-2.3 1-1.5-1.2L13 10.5Z" fill="${c.base}" stroke="${STROKE}" stroke-width="1.5"/>`
    : `<path d="M16 2.5 19.6 8v15.5h-7.2V8Z" fill="${c.base}" stroke="${STROKE}" stroke-width="1.6"/>`;
  return wrap(
    `<g transform="rotate(42 16 16)">` +
      blade +
      `<path d="M16 4.8v15" stroke="${c.light}" stroke-width="1.4" opacity="0.9"/>` +
      `<rect x="9.5" y="23.2" width="13" height="2.6" rx="1.3" fill="${c.dark}" stroke="${STROKE}" stroke-width="1.4"/>` +
      `<rect x="14.2" y="25.6" width="3.6" height="5.2" rx="1.2" fill="#6b4226" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<circle cx="16" cy="30.4" r="1.7" fill="${c.base}" stroke="${STROKE}" stroke-width="1.2"/>` +
      `</g>`,
  );
}

function hatchetIcon(metalName: string): string {
  const c = METALS[metalName] ?? METALS.bronze;
  return wrap(
    `<g transform="rotate(38 16 16)">` +
      `<rect x="14.4" y="6" width="3.6" height="23" rx="1.7" fill="#7a5634" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M17 8.5c5.6.2 8.8 2.6 9.6 6.8-2.8 1-5.8 1.4-9.6 1.2Z" fill="${c.base}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M17.6 9.8c3.8.3 6 1.6 7.2 3.8" fill="none" stroke="${c.light}" stroke-width="1.6"/>` +
      `<path d="M17 16.5c2.6.2 5 0 7.2-.8" stroke="${c.dark}" stroke-width="1.3" fill="none"/>` +
      `</g>`,
  );
}

function pickaxeIcon(metalName: string): string {
  const c = METALS[metalName] ?? METALS.bronze;
  return wrap(
    `<g transform="rotate(38 16 16)">` +
      `<rect x="14.6" y="6.5" width="3.4" height="22.5" rx="1.6" fill="#7a5634" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M4.5 12.5c3.8-4.2 8-6 11.8-5.6 3.6.4 7.4 2.2 11.2 5.6-3.2-1.6-6.4-2.4-9.6-2.4-1 2.2-2.4 3.4-4.2 4-1.8-.6-3.2-1.6-4-3.6-2 .3-3.8 1-5.2 2Z" fill="${c.base}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M6.4 13.5c3.2-2.2 6-3 8.6-3" fill="none" stroke="${c.light}" stroke-width="1.5"/>` +
      `</g>`,
  );
}

function bowIcon(wood: string): string {
  const colors: Record<string, { base: string; dark: string }> = {
    woodenBow: { base: '#b98a52', dark: '#7a5528' },
    oakBow: { base: '#93643a', dark: '#5e3d1f' },
    willowBow: { base: '#a9c68a', dark: '#657f4b' },
  };
  const c = colors[wood] ?? colors.woodenBow;
  return wrap(
    `<path d="M10 4.5c9 3.6 12.6 18.6 2.4 24.4" fill="none" stroke="${c.base}" stroke-width="3.4" stroke-linecap="round"/>` +
      `<path d="M10 4.5c9 3.6 12.6 18.6 2.4 24.4" fill="none" stroke="${STROKE}" stroke-width="1.1" stroke-linecap="round" opacity="0.55"/>` +
      `<path d="M10 4.5 12.4 28.9" stroke="#efe6d2" stroke-width="1.3"/>` +
      `<rect x="12.5" y="15.4" width="9" height="2.2" rx="1.1" fill="${c.dark}" stroke="${STROKE}" stroke-width="1.1" transform="rotate(8 17 16.5)"/>` +
      `<path d="M21 15.5 24.8 14l-1.4 3.6Z" fill="#d7dde3" stroke="${STROKE}" stroke-width="1"/>`,
  );
}

function staffIcon(metalName: string): string {
  const c = METALS[metalName] ?? METALS.wooden;
  return wrap(
    `<g transform="rotate(30 16 16)">` +
      `<rect x="14.6" y="7" width="2.8" height="23" rx="1.4" fill="#7a5634" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M14.4 10.5h3.2M14.4 18h3.2M14.4 25h3.2" stroke="#4f3420" stroke-width="1" opacity="0.8"/>` +
      `<path d="M16 8.5c-4.6-2.8-5.8-6.4-2.2-7.6 2-.7 4.6.8 5 3.1.3 1.6-.5 3.5-2.8 4.5Z" fill="${c.base}" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M14.8 5.8c.8-1.8 2.2-2.4 3.6-1.9" fill="none" stroke="${c.light}" stroke-width="1.3"/>` +
      `<path d="M13.2 10.2c-1.8.7-3.1.1-3.8-1.1 1.3-.6 2.7-.5 3.8.1ZM18.8 10.2c1.8.7 3.1.1 3.8-1.1-1.3-.6-2.7-.5-3.8.1Z" fill="${c.dark}" stroke="${STROKE}" stroke-width="1"/>` +
      `<circle cx="16" cy="5.2" r="1.7" fill="${c.light}" stroke="${STROKE}" stroke-width="0.9"/>` +
      `</g>`,
  );
}

function shieldIcon(metalName: string): string {
  const c = METALS[metalName] ?? METALS.bronze;
  return wrap(
    `<path d="M6.5 6.5h19v10.2c0 5.8-4 9.4-9.5 11.6C10.5 26.1 6.5 22.5 6.5 16.7Z" fill="${c.base}" stroke="${STROKE}" stroke-width="1.7"/>` +
      `<path d="M9 9h14v7.6c0 4.4-2.9 7.2-7 9.1-4.1-1.9-7-4.7-7-9.1Z" fill="${c.light}" opacity="0.35"/>` +
      `<path d="M16 9.5v14.8M10 15.6h12" stroke="${c.dark}" stroke-width="1.7"/>` +
      `<circle cx="16" cy="15.6" r="2.4" fill="${c.light}" stroke="${STROKE}" stroke-width="1.2"/>`,
  );
}

function helmetIcon(metalName: string): string {
  const c = METALS[metalName] ?? METALS.bronze;
  return wrap(
    `<path d="M6.5 24V15C6.5 9.2 10.6 5 16 5s9.5 4.2 9.5 10v9l-4.2-1.6V15c0-2.4-2.2-4.2-5.3-4.2S10.7 12.6 10.7 15v7.4Z" fill="${c.base}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M11.8 15.6h8.4v2.6h-8.4Z" fill="#1b130d"/>` +
      `<path d="M16 5.6v5.4" stroke="${c.light}" stroke-width="1.8"/>` +
      `<path d="M16 5 15 2.6h2Z" fill="${c.light}" stroke="${STROKE}" stroke-width="1"/>` +
      `<path d="M8.5 17.5c.8 2.4 2 4 3.8 5.1M23.5 17.5c-.8 2.4-2 4-3.8 5.1" fill="none" stroke="${c.light}" stroke-width="1.2" opacity="0.8"/>`,
  );
}

function capeIcon(col: string, trim: string): string {
  return wrap(
    `<path d="M10 5.5c2 1.6 3.8 2.2 6 2.2s4-.6 6-2.2l3.5 4.2-1.8 3.4c1 4.4 1.6 8.8 1.8 13.4-3.2-1.2-6.4-1.2-9.5 0-3.1-1.2-6.3-1.2-9.5 0 .2-4.6.8-9 1.8-13.4L6.5 9.7Z" fill="${col}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M10.4 7.4c2 1.2 3.8 1.8 5.6 1.8s3.6-.6 5.6-1.8" fill="none" stroke="${trim}" stroke-width="1.8"/>` +
      `<path d="M8.6 24.2c.2-3.8.6-7.6 1.4-11.4M23.4 24.2c-.2-3.8-.6-7.6-1.4-11.4" fill="none" stroke="${trim}" stroke-width="1.2" opacity="0.85"/>` +
      `<circle cx="16" cy="9.6" r="1.5" fill="${trim}" stroke="${STROKE}" stroke-width="0.9"/>`,
  );
}

const POTION_PALETTES: Record<string, { liquid: string; glow: string; dark: string }> = {
  speed: { liquid: '#7ce8f2', glow: '#d6fbff', dark: '#237f8c' },
  strength: { liquid: '#ff8760', glow: '#ffd1a8', dark: '#a13d1d' },
  heal: { liquid: '#7dff96', glow: '#e2ffe6', dark: '#1f8a44' },
  vitality: { liquid: '#e0364f', glow: '#ffd6de', dark: '#7a1224' },
  defense: { liquid: '#c9b28f', glow: '#fff0d9', dark: '#7e6540' },
  ironskin: { liquid: '#7f8b96', glow: '#e3edf4', dark: '#38434d' },
  stoneskin: { liquid: '#d8c9a8', glow: '#fff8e8', dark: '#837252' },
  regen: { liquid: '#27d17a', glow: '#d9ffe9', dark: '#0e6b3c' },
  surge: { liquid: '#5ee7ff', glow: '#e8dcff', dark: '#6a39a8' },
  leech: { liquid: '#6b2a9e', glow: '#e2c8ff', dark: '#2b0f4d' },
  nano: { liquid: '#7df3ff', glow: '#e8fdff', dark: '#2a7f9c' },
};

function potionIcon(kind: string): string {
  const palette = POTION_PALETTES[kind] ?? POTION_PALETTES.strength;
  const liquid = palette.liquid;
  const glow = palette.glow;
  const dark = palette.dark;
  return wrap(
    `<rect x="13.2" y="3.8" width="5.6" height="3.4" rx="1.2" fill="#b98a52" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M13.4 7.2h5.2v2.6c0 1.4 4.4 3.6 4.4 8.4v6.4c0 2.2-1.8 3.8-4 3.8h-6c-2.2 0-4-1.6-4-3.8v-6.4c0-4.8 4.4-7 4.4-8.4Z" fill="#dcecef" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M10.2 19c0-2.8 1.6-4.4 3.2-5.6v10.4h-1.2c-1.1 0-2-.8-2-1.9Z" fill="${liquid}"/>` +
      `<path d="M21.8 19c0-2.8-1.6-4.4-3.2-5.6v10.4h1.2c1.1 0 2-.8 2-1.9Z" fill="${liquid}"/>` +
      `<path d="M8.6 19.6c0-2.4 1.2-4 2.6-5.2.6 3.4.8 6.8.2 10.2h-.6c-1.2 0-2.2-1-2.2-2.2Z" fill="${liquid}" stroke="${dark}" stroke-width="0.9"/>` +
      `<path d="M23.4 19.6c0-2.4-1.2-4-2.6-5.2-.6 3.4-.8 6.8-.2 10.2h.6c1.2 0 2.2-1 2.2-2.2Z" fill="${liquid}" stroke="${dark}" stroke-width="0.9"/>` +
      `<circle cx="14.2" cy="20.4" r="1.1" fill="${glow}"/><circle cx="17.6" cy="22.6" r="0.8" fill="${glow}"/>` +
      `<path d="M11.8 13.4c1-1.2 2.2-2 3.6-2.6" fill="none" stroke="${glow}" stroke-width="1.2" opacity="0.8"/>`,
  );
}

function coinsIcon(): string {
  return wrap(
    `<ellipse cx="13.5" cy="23.5" rx="8.5" ry="3.4" fill="#b8862c" stroke="${STROKE}" stroke-width="1.4"/>` +
      `<ellipse cx="13.5" cy="21" rx="8.5" ry="3.4" fill="#f2c65c" stroke="${STROKE}" stroke-width="1.4"/>` +
      `<ellipse cx="18.4" cy="17.4" rx="8.5" ry="3.4" fill="#b8862c" stroke="${STROKE}" stroke-width="1.4"/>` +
      `<ellipse cx="18.4" cy="15" rx="8.5" ry="3.4" fill="#ffd873" stroke="${STROKE}" stroke-width="1.4"/>` +
      `<ellipse cx="18.4" cy="15" rx="5.2" ry="1.8" fill="none" stroke="#b8862c" stroke-width="1.1"/>` +
      `<path d="M21.6 7.2l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1Z" fill="#fff3c4" stroke="${STROKE}" stroke-width="0.9"/>`,
  );
}

function chickenIcon(raw: boolean): string {
  const body = raw ? '#f8d4bf' : '#d99a52';
  const light = raw ? '#ffece0' : '#f0be78';
  const shade = raw ? '#dfa88e' : '#a76a2f';
  const bone = '#fff8ea';
  return wrap(
    // Plump poultry breast silhouette behind the drumstick.
    `<path d="M7.6 12.2c1.2-4.2 5.2-7.2 9.8-7.4 4.6-.2 8.2 2.6 9.2 6.6 1 4.2-1.4 8.6-5.6 10.4-3.8 1.6-8.2.6-10.8-2.2-2.2-2.4-3.4-4.4-2.6-7.4Z" fill="${body}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M9.4 11.2c1.6-2.6 4.4-4.2 7.6-4.4" fill="none" stroke="${light}" stroke-width="1.8" stroke-linecap="round" opacity="0.9"/>` +
      // Raw drumstick protruding to the lower-left.
      `<path d="M11.6 17.6c-2.8-.2-5.2 1.8-5.4 4.4-.2 2.4 1.6 4.2 4 4.2 2.8 0 4.8-2.2 6.6-4.6 1.8-2.4 4.6-3.4 6.6-5.6 2.6-2.8 2-6.6-.8-8.4-2.4-1.6-5.6-1-7.4 1.2-1.8 2.2-1.2 5.6-3.6 8.8Z" fill="${body}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M9.6 19.4c1.4-1 3.4-1 4.8.2M12.2 22.6c1.4-1.2 2.8-2.6 3.8-4.2" fill="none" stroke="${shade}" stroke-width="1.2" stroke-linecap="round" opacity="0.8"/>` +
      `<path d="M18.6 12.8c1.2-2 3.4-3 5.6-2.4" fill="none" stroke="${light}" stroke-width="1.5" stroke-linecap="round" opacity="0.8"/>` +
      // Small white bone tip with two knuckle ends.
      `<path d="M8.8 24.2 5.6 27.2" stroke="${STROKE}" stroke-width="4" stroke-linecap="round"/>` +
      `<path d="M8.8 24.2 5.6 27.2" stroke="${bone}" stroke-width="2.4" stroke-linecap="round"/>` +
      `<circle cx="4.8" cy="26.6" r="1.7" fill="${bone}" stroke="${STROKE}" stroke-width="1"/>` +
      `<circle cx="6.2" cy="28.4" r="1.7" fill="${bone}" stroke="${STROKE}" stroke-width="1"/>`,
  );
}

function feathersIcon(): string {
  return wrap(
    `<g transform="rotate(24 16 16)">` +
      `<path d="M16 4.5c5.6 3.2 6.8 9.8 1 19.5-6-3.6-7.2-12.2-1-19.5Z" fill="#f7f2e4" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M16 6.5v18.5" stroke="#a68356" stroke-width="1.3"/>` +
      `<path d="M16 11.2 12.4 10M16 15 11.6 13.6M16 18.6 12.4 17.2M16 11.6 19.6 10.4M16 15.4 20 14" stroke="#c7a778" stroke-width="1.1"/>` +
      `</g>` +
      `<g transform="rotate(-28 16 18) translate(1 4) scale(.8)">` +
      `<path d="M16 4.5c5.6 3.2 6.8 9.8 1 19.5-6-3.6-7.2-12.2-1-19.5Z" fill="#efe3c8" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M16 6.5v18.5" stroke="#a68356" stroke-width="1.3"/>` +
      `</g>`,
  );
}

const GEAR_TIERS = ['wooden', 'bronze', 'iron', 'steel', 'mithril', 'runite', 'titanium', 'dragon', 'dragonscale', 'aether', 'gold', 'silver'] as const;

function tierFromKey(key: string): string {
  const lower = key.toLowerCase();
  for (const tier of GEAR_TIERS) {
    if (lower.includes(tier)) return tier;
  }
  if (lower.includes('dragon')) return 'dragon';
  if (lower.includes('runit')) return 'runite';
  if (lower.includes('aether')) return 'aether';
  return 'bronze';
}

function gearKeyIcon(key: string): string | null {
  if (key === 'hideArmor') return armorVestIcon('#8e623f', '#c79a70', '#5b3b21', false);
  if (key.endsWith('Sword')) return swordIcon(tierFromKey(key), false);
  if (key === 'woodenSword') return swordIcon('wooden', false);
  if (key === 'bronzeDagger') return swordIcon('bronze', true);
  if (key === 'plasmaBlade') return swordIcon('plasma', false);
  if (key === 'deflectorShield') return shieldIcon('titanium');
  if (key === 'thrusterBoots') {
    const c = METALS.titanium;
    return armorLegsIcon(c.base, c.light, c.dark, false);
  }
  if (key === 'harvesterDrone') return capeIcon('#4e8f6a', '#c8ffd4');
  if (key === 'entwoodLongbow') return bowIcon('oakBow');
  if (key === 'serratedCleaver') return swordIcon('iron', false);
  if (key === 'aetherRuniteSword') return swordIcon('plasma', false);
  if (key === 'bulwarkTowerShield' || key === 'aetherRuniteShield') return shieldIcon('titanium');
  if (key === 'dragonscalePlate') return armorVestIcon('#dc2626', '#ff9b8f', '#7f1d1d', true);
  if (key === 'aetherRunitePlatebody') return armorVestIcon('#a855f7', '#e9d5ff', '#6b21a8', true);
  if (key === 'aetherRunitePlatelegs') return armorLegsIcon('#a855f7', '#e9d5ff', '#6b21a8', true);
  if (key.endsWith('Greatsword')) return swordIcon(tierFromKey(key), false);
  if (key.endsWith('Battleaxe')) return hatchetIcon(tierFromKey(key));
  if (key.endsWith('Staff') || key === 'staff') return staffIcon(tierFromKey(key));
  if (/robe/i.test(key)) return armorVestIcon('#6d4aa8', '#b79be6', '#3a2568', false);
  if (/chaps/i.test(key)) {
    const c = METALS[tierFromKey(key)] ?? METALS.bronze;
    return armorLegsIcon(c.base, c.light, c.dark, false);
  }
  for (const tier of ['bronze', 'iron', 'steel', 'mithril', 'titanium', 'runite', 'dragon', 'aether']) {
    if (key === `${tier}Hatchet`) return hatchetIcon(tier);
    if (key === `${tier}Pickaxe`) return pickaxeIcon(tier);
    if (key === `${tier}Shield`) return shieldIcon(tier);
    if (key === `${tier}Helmet`) return helmetIcon(tier);
    if (key === `${tier}Sword`) return swordIcon(tier, false);
    if (key === `${tier}Platebody`) {
      const c = METALS[tier] ?? METALS.bronze;
      return armorVestIcon(c.base, c.light, c.dark, false);
    }
    if (key === `${tier}Platelegs`) {
      const c = METALS[tier] ?? METALS.bronze;
      return armorLegsIcon(c.base, c.light, c.dark, false);
    }
  }
  if (key === 'woodenBow' || key === 'oakBow' || key === 'willowBow') return bowIcon(key);
  if (key === 'fishingRod') return fishingRodIcon();
  if (key === 'fishingNet') return fishingNetIcon();
  if (key === 'leatherBody') return armorVestIcon('#a9744a', '#d8a878', '#6c4527', false);
  if (key === 'leatherLegs') return armorLegsIcon('#a9744a', '#d8a878', '#6c4527', false);
  if (key === 'hardLeatherBody') return armorVestIcon('#7d5433', '#b58258', '#4a2e18', false);
  if (key === 'hardLeatherLegs') return armorLegsIcon('#7d5433', '#b58258', '#4a2e18', false);
  if (key === 'dragonhideBody') return armorVestIcon('#557a3f', '#9bc477', '#314a22', true);
  if (key === 'dragonhideLegs') return armorLegsIcon('#557a3f', '#9bc477', '#314a22', true);
  if (key === 'capeRed') return capeIcon('#c94a3f', '#f2c65c');
  if (key === 'capeBlue') return capeIcon('#4a76c9', '#e8d18e');
  if (key === 'capeForest') return capeIcon('#3f8a58', '#e0b153');
  if (key === 'capeGold') return capeIcon('#e2b34c', '#fff0b8');
  const capePalette: Record<string, [string, string]> = {
    capeMasteryWoodcutting: ['#3f8a4a', '#9fe08a'],
    capeMasteryMining: ['#5d7d99', '#7df3ff'],
    capeMasteryFishing: ['#2f8f9a', '#aef3ff'],
    capeMasteryCrafting: ['#8a5a32', '#f2c65c'],
    capeMasteryCombat: ['#8f2f2f', '#ffd36e'],
    capeMasteryRanged: ['#2f6a4a', '#ffe29a'],
    capeMasteryPrayer: ['#5b3fa0', '#e6dcff'],
    capeMasterySmithing: ['#8c6a3a', '#ffe08a'],
    capeMasteryCooking: ['#b5652e', '#ffd2a0'],
    capeRenown: ['#a8324a', '#f2c65c'],
    capeHeroic: ['#1c2a44', '#7df3ff'],
  };
  const cape = capePalette[key];
  if (cape) return capeIcon(cape[0], cape[1]);
  return null;
}

function leafRosetteIcon(): string {
  return wrap(
    `<path d="M16 28c-1-6-1-12 0-18" stroke="#4c7a32" stroke-width="1.6" fill="none"/>` +
      `<path d="M16 25c-4-6-9-8-11-14 5 1 9 5 11 10 2-5 6-9 11-10-2 6-7 8-11 14Z" fill="#8fc94a" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M16 22c-3-4-7-5-9-9 4 .6 7 3 9 6 2-3 5-5.4 9-6-2 4-6 5-9 9Z" fill="#d7e36a" stroke="${STROKE}" stroke-width="1.1"/>` +
      `<path d="M16 18c-1.6-2-3.2-3-5-4 2 .8 3.6 2.2 5 4Zm0 0c1.6-2 3.2-3 5-4-2 .8-3.6 2.2-5 4Z" fill="#f4e58a"/>` +
      `<circle cx="16" cy="11" r="1.2" fill="#fff6b0"/>`,
  );
}

function pepperIcon(): string {
  return wrap(
    `<path d="M13 8c1-3 4-4 6.4-2.4-1.4.6-2.6 1.6-3.2 3.2" fill="#4f8a3a" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<path d="M11.5 9.4c3.8-1.8 8 .2 9.4 4.2 1.4 4.2-.8 8.6-3.6 11.8-2.2 2.6-5.8 3.2-7.6 1.2-1.6-1.8-.8-4.2.8-5.8 2.2-2.2 3.8-4.4 2.8-7.6-.4-1.4-.8-2.8-1.8-3.8Z" fill="#ef4b2f" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M13 12.4c2.4 1.2 4.2 3.4 4.6 6.2" fill="none" stroke="#ffb07a" stroke-width="1.5"/>` +
      `<path d="M15 25c1.8-.4 3.4-1.4 4.4-3" fill="none" stroke="#a52412" stroke-width="1.2"/>` +
      `<path d="M18 5.6c1.4-.6 2.6-.4 3.4.4-1 .2-1.8.8-2.4 1.6Z" fill="#5fa84a" stroke="${STROKE}" stroke-width="1"/>`,
  );
}

function mossIcon(): string {
  return wrap(
    `<path d="M5 25c0-4 3-6 6-5 1-4 5-6 8-4 2-3 6-2 7 2 3-.4 5 2 4 6-3-2-6-1-8 1-3-2-7-2-10 0-2-2-5-2-7 0Z" fill="#5f806a" stroke="${STROKE}" stroke-width="1.4"/>` +
      `<path d="M8 21c2-2 4-2 6-1M15 17c2-2 4-2 6 0M20 22c1.6-2 4-2 6-1" fill="none" stroke="#a8c9b1" stroke-width="1.2"/>` +
      `<path d="M10 25c1.6 2 4 2 5.6.4M18 24c1.4 1.8 3.6 2 5.2.6" fill="none" stroke="#879e8c" stroke-width="1.2"/>`,
  );
}

function sugarIcon(): string {
  return wrap(
    `<path d="M8 13h16l2.4 14H5.6Z" fill="#e8d7b4" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M9.4 10.2c2.4-3.2 5-4.6 6.6-4.6s4.2 1.4 6.6 4.6c-2.2-1-4.4-1.6-6.6-1.6s-4.4.6-6.6 1.6Z" fill="#fffaf0" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M6.6 14.4c3.2 1 6.2 1.4 9.4 1.4s6.2-.4 9.4-1.4" fill="none" stroke="#8c7448" stroke-width="1.4"/>` +
      `<path d="M11 19.4h10M10.4 23.2h11.2" stroke="#c3ae86" stroke-width="1.2"/>` +
      `<path d="M13.4 17.4 14 21M18.4 17.4 17.8 21M15.8 17.6l-.4 3.2" stroke="#fffaf0" stroke-width="0.9"/>`,
  );
}

function vialIcon(filled: boolean): string {
  return wrap(
    `<rect x="13.4" y="4" width="5.2" height="3.4" rx="1.2" fill="#8a7048" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M13.2 7.4h5.6v3c0 1.6 4 3.6 4 7.6v7c0 2-1.6 3.4-3.6 3.4h-6.4c-2 0-3.6-1.4-3.6-3.4v-7c0-4 4-6 4-7.6Z" fill="#d8eef2" stroke="${STROKE}" stroke-width="1.5"/>` +
      (filled
        ? `<path d="M9.8 18.4c2-1.4 4.4-2 6.2-2s4.2.6 6.2 2v8.2c0 1.2-1 2.2-2.2 2.2h-8c-1.2 0-2.2-1-2.2-2.2Z" fill="#3b9fe0" stroke="#1a5a8a" stroke-width="1.1"/>` +
          `<path d="M11.4 19.4c1.2-.8 2.6-1.2 4-1.2" fill="none" stroke="#aee6ff" stroke-width="1.3"/>`
        : `<path d="M11 18.8c2.2 1.2 4.4 1.6 6 1.6" fill="none" stroke="#ffffff" stroke-width="1.2" opacity="0.7"/>`) +
      `<circle cx="13.4" cy="17.4" r="1" fill="#ffffff" opacity="0.8"/>`,
  );
}

function pieIcon(): string {
  return wrap(
    `<ellipse cx="16" cy="22.4" rx="11" ry="5.4" fill="#b9823d" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M5.4 19.4c0-4.4 4.8-7.8 10.6-7.8s10.6 3.4 10.6 7.8c0 2.2-4.8 4-10.6 4s-10.6-1.8-10.6-4Z" fill="#e8b45e" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M7.4 18.8c3.2-1.4 6-2 8.6-2s5.4.6 8.6 2" fill="none" stroke="#a56828" stroke-width="1.3"/>` +
      `<path d="M8.4 16.4 11 15l2.6 1.6 2.6-1.8 2.6 1.8L21.4 15l2.2 1.6" fill="none" stroke="#b9823d" stroke-width="1.4"/>` +
      `<circle cx="12.4" cy="19.6" r="1.6" fill="#c8342f"/><circle cx="16.6" cy="20.2" r="1.5" fill="#d8443d"/><circle cx="20" cy="19.4" r="1.3" fill="#b62b28"/>` +
      `<path d="M9 17.2c1.4-.8 2.8-1.2 4.2-1.4" fill="none" stroke="#ffe0a0" stroke-width="1.1" opacity="0.8"/>`,
  );
}

function stewIcon(): string {
  return wrap(
    `<path d="M5.4 16h21.2c-.6 5-4 8.4-10.6 8.4S6 21 5.4 16Z" fill="#8a5a32" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<ellipse cx="16" cy="16" rx="10.6" ry="3.4" fill="#e8cf96" stroke="${STROKE}" stroke-width="1.4"/>` +
      `<ellipse cx="16" cy="16" rx="8.2" ry="2.2" fill="#caa24e"/>` +
      `<circle cx="12.4" cy="16" r="1.1" fill="#d96b4a"/><circle cx="15.6" cy="15.6" r="1" fill="#7fae5a"/><circle cx="19" cy="16.2" r="1.1" fill="#f3e2b4"/>` +
      `<path d="M10 12.6c0-2 1.6-2.4 1.6-4.2M15.8 12.6c0-2.2 1.8-2.6 1.8-4.8M21 12.6c0-2 1.5-2.4 1.5-4.2" fill="none" stroke="#f2e7cd" stroke-width="1.4" opacity="0.85"/>` +
      `<path d="M9 25.4h14" stroke="#5f3c20" stroke-width="2" stroke-linecap="round"/>`,
  );
}

function roastIcon(): string {
  return wrap(
    `<path d="M5.4 22.6 2.8 26.4l2.2 1.8 4.2-4.6Z" fill="#f2e6cc" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<circle cx="3.6" cy="26.6" r="1.7" fill="#f2e6cc" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<path d="M8.4 20.4c-2.2-3.8-.6-8.6 3.4-10.8 3.6-2 8.4-1.4 11.2 1.6 2.8 3 2.8 7.6.2 10.2-2.4 2.4-6.2 2.4-9 .8-2-1-4.2-.4-5.8-1.8Z" fill="#a85c30" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M12.6 14c1.8-2 4.6-2.6 7.2-1.6" fill="none" stroke="#ffb56e" stroke-width="2"/>` +
      `<path d="M13.4 18.6c2.4.8 5 .6 7.2-1" fill="none" stroke="#6f3418" stroke-width="1.3"/>` +
      `<path d="M21.4 10.4c2.6.2 4.8 1.6 6 4-2.2-.4-4.2-.2-6 .8M23 13c2 .8 3.4 2.4 4 4.6-2-.8-4-1-6-.4" fill="#5b8a3a" stroke="${STROKE}" stroke-width="1.1"/>`,
  );
}

function spoolIcon(silver = false): string {
  const c = silver ? '#c9c7de' : '#e6dcc0';
  const d = silver ? '#7e7b9c' : '#9a845a';
  return wrap(
    `<rect x="9" y="6" width="14" height="3.6" rx="1.6" fill="#b98a52" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<rect x="9" y="22.4" width="14" height="3.6" rx="1.6" fill="#b98a52" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<rect x="10.6" y="9.4" width="10.8" height="13.2" rx="2.2" fill="${c}" stroke="${STROKE}" stroke-width="1.4"/>` +
      `<path d="M11.4 12.2c3 1 6.2 1 9.2 0M11.4 15.4c3 1 6.2 1 9.2 0M11.4 18.6c3 1 6.2 1 9.2 0" fill="none" stroke="${d}" stroke-width="1.2"/>` +
      `<path d="M20.6 11c3 1.4 3.6 4 2 6.2-1.4 1.8-3.8 2-5.2.8" fill="none" stroke="${c}" stroke-width="1.4"/>`,
  );
}

function relicIcon(kind: string): string {
  const palettes: Record<string, [string, string, string]> = {
    lens: ['#63d9dc', '#c8fffb', '#1d7a86'],
    geode: ['#5c9fd6', '#c8efff', '#1e4f80'],
    phylactery: ['#6ad36a', '#c8ffb8', '#245a2a'],
    sigil: ['#7a5cd6', '#d9c8ff', '#2c1c6e'],
    heartwood: ['#6da84e', '#c6f2a0', '#2d5a24'],
    crystal: ['#b07cff', '#ecdcff', '#4c2b9a'],
    core: ['#ff935c', '#fff0c4', '#a34412'],
    awakening: ['#ffd36e', '#fff8d8', '#9c6a18'],
  };
  const [main, light, dark] = palettes[kind] ?? palettes.crystal;
  if (kind === 'heartwood') {
    return wrap(
      `<path d="M8 27c-2-8 2-14 8-17 6 3 10 9 8 17-2 2-5 2-7 1-2 1-4 1-5 0-1 0-3 0-4-1Z" fill="${main}" stroke="${STROKE}" stroke-width="1.5"/>` +
        `<path d="M13 25c-1-5 1-9 3-12 2 3 4 7 3 12" fill="none" stroke="${dark}" stroke-width="1.6"/>` +
        `<path d="M16 13c0-3 2-5 4-6-1 3-1 5 0 7" fill="${light}" stroke="${STROKE}" stroke-width="1.1"/>` +
        `<path d="M10 18c1.6-2 3.4-3 5.4-3.4" fill="none" stroke="${light}" stroke-width="1.2"/>`,
    );
  }
  return wrap(
    `<path d="M16 4.6 25 12l-3 12.4-6 3-6-3L7 12Z" fill="${main}" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M16 4.6 17.6 16l7.4-4M17.6 16l4.4 8.4M17.6 16l-5.6 8.4L7 12l8.8 4" fill="none" stroke="${dark}" stroke-width="1.2"/>` +
      `<path d="M16 4.6 13 13l-6-1M17.6 16l-2 11.4" fill="none" stroke="${light}" stroke-width="1.2"/>` +
      `<circle cx="16" cy="15.4" r="2.4" fill="${light}" stroke="${STROKE}" stroke-width="1"/>`,
  );
}

function scrapIcon(): string {
  return wrap(
    `<path d="M5 24 8 15l6 2 3-7 6 4-2 9-5 2-3-3-4 4Z" fill="#9aa4ae" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M14 17l4 2-2 6M20 12l4 5-5 3" fill="none" stroke="#4e5862" stroke-width="1.3"/>` +
      `<circle cx="10" cy="20" r="1.4" fill="#5f6a75"/><circle cx="21.4" cy="21" r="1.2" fill="#c9d2da"/>` +
      `<path d="M7 26h18" stroke="#4a535c" stroke-width="1.6"/>`,
  );
}

function circuitIcon(): string {
  return wrap(
    `<rect x="5" y="7" width="22" height="18" rx="2.4" fill="#1f6b58" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M8 12h5v4h6v-4h5M8 20h4l2-3M21 20h3l-2-4" fill="none" stroke="#9ff2c4" stroke-width="1.4"/>` +
      `<circle cx="13" cy="16" r="1.8" fill="#253a3a" stroke="#ffd36e" stroke-width="1"/>` +
      `<circle cx="22" cy="12" r="1.3" fill="#ffd36e"/><circle cx="8" cy="20" r="1.1" fill="#7df3ff"/>` +
      `<path d="M5 12H3M5 20H3M27 12h2M27 20h2" stroke="#d9b25f" stroke-width="1.3"/>`,
  );
}

function coilIcon(): string {
  return wrap(
    `<circle cx="16" cy="16" r="9" fill="none" stroke="#b56a2c" stroke-width="3.4"/>` +
      `<circle cx="16" cy="16" r="9" fill="none" stroke="#f0a45a" stroke-width="1.6"/>` +
      `<path d="M7 16c0-5 4-9 9-9 4 0 7 2.6 8.4 6" fill="none" stroke="#ffd29a" stroke-width="1.5"/>` +
      `<path d="M18 25c3-2 5-4.8 5.6-8.4" fill="none" stroke="#a35a20" stroke-width="1.3"/>`,
  );
}

function fishingRodIcon(): string {
  return wrap(
    `<g transform="rotate(32 16 16)">` +
      // Curved bamboo/oak rod with node bands.
      `<path d="M8 27C14 22 21 15 26 5" fill="none" stroke="#70491f" stroke-width="3.6" stroke-linecap="round"/>` +
      `<path d="M8 27C14 22 21 15 26 5" fill="none" stroke="#c99755" stroke-width="2.2" stroke-linecap="round"/>` +
      `<path d="M11 24.2 12.4 25.6M15 20.4l1.4 1.4M19 15.8l1.3 1.3M22.6 10.6l1.2 1.2" stroke="#6d4822" stroke-width="0.9"/>` +
      // Silver reel spool and crank by the grip.
      `<circle cx="11.4" cy="23.8" r="2.9" fill="#b8c4ce" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<circle cx="11.4" cy="23.8" r="1.3" fill="#5e6a76"/>` +
      `<path d="M13.8 24.2 16 25.2" stroke="#dbe5ed" stroke-width="1.2" stroke-linecap="round"/>` +
      // White line hanging from the tip to the bobber.
      `<path d="M26 5c3.4 4.2 4.2 9 2.6 13.6" fill="none" stroke="#f4f7f8" stroke-width="1.1" stroke-linecap="round"/>` +
      `<path d="M28.6 18.6 28.2 20.4" stroke="#f4f7f8" stroke-width="1"/>` +
      // Red-and-white bobber.
      `<circle cx="28.1" cy="22.4" r="2.3" fill="#e83f35" stroke="${STROKE}" stroke-width="1.1"/>` +
      `<path d="M26 22.4a2.1 2.1 0 0 1 4.2 0Z" fill="#f7fafb"/>` +
      `<circle cx="28.1" cy="19.8" r="0.7" fill="#f7fafb" stroke="${STROKE}" stroke-width="0.5"/>` +
    `</g>`,
  );
}

function fishingNetIcon(): string {
  return wrap(
    `<path d="M8 6c8 2 14 8 17 18" fill="none" stroke="#9a6a3a" stroke-width="2.2" stroke-linecap="round"/>` +
      `<path d="M9.4 9.4c5.6 2 10.4 6.8 13 14.2 2.2 1 5 .8 6.8-.8-4.4-7.4-10.6-12-17.6-14.6Z" fill="#d8c79e" fill-opacity="0.45" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<path d="M12 12.4 23.4 23M16 10.8 25.4 20.8M19.8 11.4 26.4 18.6M11.8 14.6 21.2 24.4M14.2 18.4 18.8 23.4" stroke="#8b7c58" stroke-width="0.9"/>` +
      `<path d="M7 5.8 10 8.4" stroke="${STROKE}" stroke-width="2.4"/>`,
  );
}

function gearItemIcon(): string {
  return wrap(
    `<path d="M13 5h6l1.2 4 3.2 1.6 3.6-1.8 3 5.2-2.8 2.8v3.8l2.8 2.8-3 5.2-3.6-1.8-3.2 1.6L19 33h-6l-1.2-4-3.2-1.6-3.6 1.8-3-5.2 2.8-2.8v-3.8L4.2 14l3-5.2 3.6 1.8L14 9Z" transform="translate(-2 -2) scale(.94)" fill="#9ba7b3" stroke="${STROKE}" stroke-width="1.4"/>` +
      `<circle cx="16" cy="16" r="4.4" fill="#37424c" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<circle cx="16" cy="16" r="1.8" fill="#dbe5ed"/>`,
  );
}

function scaleIcon(): string {
  return wrap(
    `<path d="M16 5c5 0 8 4 7 8-1 4-4 7-4 11-3 2-6 2-8 0 0-4-3-6-4-10-1-5 3-9 9-9Z" fill="#d95a30" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M16 7v17M11 12c3 2 6 2 9 0M10.6 17c3 2 7 2 10.4 0" fill="none" stroke="#ffb27a" stroke-width="1.3"/>` +
      `<path d="M16 25.6 13 29l3 1.6L19 29Z" fill="#ffd36e" stroke="${STROKE}" stroke-width="1.1"/>` +
      `<path d="M22 8c2 .4 3.6 2 4.4 4-2-.2-3.8-.8-5.4-2" fill="#f4a84c" stroke="${STROKE}" stroke-width="1"/>`,
  );
}

function whetstoneIcon(): string {
  return wrap(
    `<path d="M5 21 18 7l9 5-12 13Z" fill="#8d8188" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M5 21 14.4 25 27 12" fill="#5f5960" stroke="${STROKE}" stroke-width="1.2"/>` +
      `<path d="M10 18 20 8" stroke="#d9c8a6" stroke-width="1.3" opacity="0.65"/>` +
      `<path d="M22 5l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1Z" fill="#ffd36e" stroke="${STROKE}" stroke-width="0.8"/>`,
  );
}

function powderIcon(color: string, dark: string): string {
  return wrap(
    `<path d="M8 14h16l2 11c-2.4 2.6-5 3.8-10 3.8S8.4 27.6 6 25Z" fill="#463b2c" stroke="${STROKE}" stroke-width="1.5"/>` +
      `<path d="M8.4 14c1.6-2 4-3.2 7.6-3.2s6 1.2 7.6 3.2" fill="${color}" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M10 22c3 1.4 6 2 12 1" fill="none" stroke="${dark}" stroke-width="1.2"/>` +
      `<circle cx="12.4" cy="12" r="1.5" fill="${color}"/><circle cx="18" cy="10.6" r="1.1" fill="${color}"/><circle cx="21" cy="13.4" r="1" fill="${color}"/>`,
  );
}

const ICON_ALIASES: Record<string, string> = {
  scrap_parts: 'metalScraps',
  leather: 'hide',
  monster_hide: 'hide',
  deerhide: 'cowhide',
  raw_beef: 'rawBeef',
  raw_meat: 'rawMeat',
  raw_chicken: 'rawChicken',
  raw_wool: 'rawWool',
  ball_of_wool: 'ballOfWool',
  vial_of_water: 'vialOfWater',
  empty_vial: 'emptyVial',
  spider_silk: 'thickSpiderSilk',
  titanium_ore: 'titanium',
  titanium_bar: 'titaniumBar',
  aether_crystal: 'aetherCrystal',
  overclocked_core: 'overclockedCore',
  nano_repair_gel: 'nanoRepairGel',
  plasma_cell: 'plasmaCells',
  awakening_crystal: 'awakeningCrystal',
  warlords_whetstone: 'warlordsWhetstone',
  living_heartwood: 'livingHeartwood',
  dragonfire_scale: 'dragonfireScale',
  ironbark_moss: 'ironbarkMoss',
  herb_fish_stew: 'herbFishStew',
  spiced_roast: 'spicedHuntersRoast',
  berry_pie: 'berryPie',
  redberries: 'redberries',
  fishing_rod: 'fishingRod',
  fishing_pole: 'fishingRod',
  fishingPole: 'fishingRod',
  normal_log: 'wood',
  normalLog: 'wood',
  wood_log: 'wood',
  woodLog: 'wood',
  oak_log: 'oak',
  oakLog: 'oak',
  willow_log: 'willow',
  willowLog: 'willow',
  yew_log: 'yew',
  yewLog: 'yew',
  birch_log: 'birch',
  birchLog: 'birch',
  pine_log: 'pine',
  pineLog: 'pine',
  magic_log: 'magic',
  magicLog: 'magic',
  bronze_bar: 'bronzeBar',
  iron_bar: 'ironBar',
  silver_bar: 'silverBar',
  steel_bar: 'steelBar',
  gold_bar: 'goldBar',
  mithril_bar: 'mithrilBar',
  runite_bar: 'runiteBar',
  aether_bar: 'aetherBar',
};

function fallbackKeywordIcon(key: string): string {
  const k = key.toLowerCase();
  if (/sunleaf|herb|leaf|moss/.test(k)) return k.includes('moss') ? mossIcon() : leafRosetteIcon();
  if (/berry|berries|glowberry/.test(k)) return berriesIcon(k.includes('glow'));
  if (/pepper|chili/.test(k)) return pepperIcon();
  if (/wool/.test(k)) return woolIcon(k.includes('ball'));
  if (/wheat|flour/.test(k)) return wheatIcon(k.includes('flour'));
  if (/sugar/.test(k)) return sugarIcon();
  if (/silk|string|bowstring/.test(k)) return spoolIcon(k.includes('silk'));
  if (/vial|water/.test(k)) return vialIcon(k !== 'emptyvial' && k !== 'empty_vial');
  if (/pie/.test(k)) return pieIcon();
  if (/stew/.test(k)) return stewIcon();
  if (/roast/.test(k)) return roastIcon();
  if (/potion|elixir|draught|gel/.test(k)) return potionIcon(k.includes('leech') ? 'leech' : k.includes('regen') ? 'regen' : k.includes('iron') || k.includes('stone') ? 'defense' : k.includes('surge') || k.includes('aether') ? 'surge' : k.includes('speed') ? 'speed' : k.includes('strength') ? 'strength' : k.includes('nano') ? 'nano' : 'heal');
  if (/ore/.test(k)) return oreIcon(k.includes('tin') ? 'tin' : k.includes('iron') ? 'iron' : k.includes('coal') ? 'coal' : k.includes('mithril') ? 'mithril' : k.includes('runite') ? 'runite' : k.includes('titan') ? 'titanium' : 'copper');
  if (/bar/.test(k)) return barIcon(k.includes('silver') ? 'silver' : k.includes('titan') ? 'titanium' : k.includes('steel') ? 'steel' : k.includes('mithril') ? 'mithril' : k.includes('gold') ? 'gold' : k.includes('aether') ? 'aether' : k.includes('iron') ? 'iron' : k.includes('runit') ? 'runite' : 'bronze');
  if (/sword|blade|dagger|cleaver/.test(k)) return swordIcon(key.includes('plasma') ? 'plasma' : tierFromKey(key), k.includes('dagger'));
  if (/staff/.test(k)) return staffIcon(tierFromKey(key));
  if (/hatchet|battleaxe/.test(k)) return hatchetIcon(tierFromKey(key));
  if (/pickaxe/.test(k)) return pickaxeIcon(tierFromKey(key));
  if (/bow/.test(k)) return bowIcon(key.includes('oak') ? 'oakBow' : key.includes('willow') ? 'willowBow' : 'woodenBow');
  if (/helmet|helm/.test(k)) return helmetIcon(k.includes('bronze') ? 'bronze' : k.includes('iron') ? 'iron' : k.includes('steel') ? 'steel' : k.includes('mithril') ? 'mithril' : 'titanium');
  if (/shield/.test(k)) return shieldIcon(k.includes('bronze') ? 'bronze' : k.includes('iron') ? 'iron' : k.includes('steel') ? 'steel' : k.includes('mithril') ? 'mithril' : 'titanium');
  if (/plate|cuirass|body|vest|armor|lining|robe/.test(k)) {
    const c = METALS[tierFromKey(key)] ?? METALS.iron;
    if (/leather|hide/.test(k)) return armorVestIcon('#a9744a', '#d8a878', '#6c4527', false);
    if (/robe|mage|wizard/.test(k)) return armorVestIcon('#6d4aa8', '#b79be6', '#3a2568', false);
    return armorVestIcon(c.base, c.light, c.dark, false);
  }
  if (/legs|greaves|boots|chaps/.test(k)) {
    const c = METALS[tierFromKey(key)] ?? METALS.iron;
    if (/leather|hide/.test(k)) return armorLegsIcon('#a9744a', '#d8a878', '#6c4527', false);
    return armorLegsIcon(c.base, c.light, c.dark, false);
  }
  if (/cape|cloak/.test(k)) return capeIcon('#4d7a4f', '#e0c173');
  if (/fish|ray|swordfish|trout|lobster|shrimp/.test(k)) return fishIcon(!/cooked|roast/.test(k), k.includes('lobster') ? 'lobster' : k.includes('shrimp') ? 'shrimp' : k.includes('sword') ? 'swordfish' : k.includes('trout') ? 'trout' : 'fish');
  if (/chicken/.test(k)) return chickenIcon(!/cooked/.test(k));
  if (/meat|beef/.test(k)) return meatIcon(!/cooked/.test(k));
  if (/cowhide|deerhide|cattle/.test(k)) return cowhideIcon();
  if (/monster.?hide|hide|pelt/.test(k)) return monsterHideIcon();
  if (/shear/.test(k)) return shearsIcon();
  if (/rod|fishing.?pole/.test(k)) return fishingRodIcon();
  if (/net/.test(k)) return fishingNetIcon();
  if (/leather/.test(k)) return monsterHideIcon();
  if (/moss/.test(k)) return mossIcon();
  if (/log|wood|oak|willow|yew|magic|birch|pine/.test(k)) return logIcon(key);
  if (/bone/.test(k)) return boneIcon();
  if (/crystal|shard|core|sigil|lens|geode|phylactery|beacon|matrix|capacitor|dust|scrap|coil|gear|circuit|whetstone|scale/.test(k)) {
    if (/scrap/.test(k)) return scrapIcon();
    if (/coil/.test(k)) return coilIcon();
    if (/gear/.test(k) && !/circuit/.test(k)) return gearItemIcon();
    if (/circuit/.test(k)) return circuitIcon();
    if (/whetstone/.test(k)) return whetstoneIcon();
    if (/scale/.test(k)) return scaleIcon();
    if (/dust|powder/.test(k)) return powderIcon('#b08cff', '#5b3fa0');
    if (/heartwood/.test(k)) return relicIcon('heartwood');
    if (/phylactery/.test(k)) return relicIcon('phylactery');
    if (/sigil/.test(k)) return relicIcon('sigil');
    if (/geode|lens/.test(k)) return relicIcon(k.includes('lens') ? 'lens' : 'geode');
    if (/core|cell|capacitor|matrix|beacon|crystal|shard/.test(k)) return relicIcon(/core|cell/.test(k) ? 'core' : /awakening/.test(k) ? 'awakening' : 'crystal');
  }
  return relicIcon('crystal');
}

const iconCache = new Map<string, string>();

/** Returns the inline SVG markup for one inventory item key. */
export function itemIconSvg(key: string): string {
  const cached = iconCache.get(key);
  if (cached) return cached;
  key = ICON_ALIASES[key] ?? key;
  // Real 45-degree KayKit 3D thumbnails for tools, weapons and shields.
  const thumb = itemThumbnailDataUrl(key);
  if (thumb) {
    const img = `<img src="${thumb}" width="32" height="32" alt="" draggable="false" style="display:block;width:100%;height:100%;object-fit:contain" />`;
    iconCache.set(key, img);
    return img;
  }
  let svg: string;
  switch (key) {
    case 'wood':
    case 'oak':
    case 'willow':
    case 'yew':
    case 'magic':
    case 'birch':
    case 'pine':
      svg = logIcon(key);
      break;
    case 'copper':
    case 'tin':
    case 'iron':
    case 'mithril':
    case 'titanium':
    case 'runite':
    case 'coal':
    case 'aether':
    case 'aetherCrystal':
    case 'overclockedCore':
      svg = oreIcon(key === 'aetherCrystal' ? 'aether' : key);
      break;
    case 'aetherShard':
    case 'plasmaCrystal':
      svg = crystalClusterIcon(ORE_COLORS[key].main, ORE_COLORS[key].light, ORE_COLORS[key].dark);
      break;
    case 'wheat':
      svg = wheatIcon(false);
      break;
    case 'wheatFlour':
      svg = wheatIcon(true);
      break;
    case 'redberries':
    case 'sunberry':
    case 'starberry':
    case 'duskberry':
    case 'frostberry':
      svg = berriesIcon(false);
      break;
    case 'glowberry':
      svg = berriesIcon(true);
      break;
    case 'sunleaf':
      svg = leafRosetteIcon();
      break;
    case 'ironbarkMoss':
      svg = mossIcon();
      break;
    case 'firepepper':
      svg = pepperIcon();
      break;
    case 'sugar':
      svg = sugarIcon();
      break;
    case 'vialOfWater':
    case 'emptyVial':
      svg = vialIcon(key === 'vialOfWater');
      break;
    case 'thickSpiderSilk':
      svg = spoolIcon(true);
      break;
    case 'crushedShellPowder':
      svg = powderIcon('#f0e2cc', '#8e7656');
      break;
    case 'cursedDust':
      svg = powderIcon('#b08cff', '#5b3fa0');
      break;
    case 'metalScraps':
    case 'scrap':
      svg = scrapIcon();
      break;
    case 'copperCoil':
      svg = coilIcon();
      break;
    case 'gear':
      svg = gearItemIcon();
      break;
    case 'circuitBoard':
      svg = circuitIcon();
      break;
    case 'livingHeartwood':
      svg = relicIcon('heartwood');
      break;
    case 'warlordsWhetstone':
      svg = whetstoneIcon();
      break;
    case 'necroticPhylactery':
      svg = relicIcon('phylactery');
      break;
    case 'voidSigil':
      svg = relicIcon('sigil');
      break;
    case 'runicGeode':
    case 'crackedAetherLens':
      svg = relicIcon(key === 'crackedAetherLens' ? 'lens' : 'geode');
      break;
    case 'dragonfireScale':
      svg = scaleIcon();
      break;
    case 'awakeningCrystal':
    case 'plasmaCells':
    case 'overchargedCapacitor':
    case 'resonanceCapacitor':
    case 'primaryIgnitionMatrix':
    case 'riftBeacon':
    case 'gyroStabilizer':
    case 'singularityCore':
    case 'stoneGolemCore':
    case 'ancientSchematic':
    case 'aetherDust':
      svg = key === 'aetherDust'
        ? powderIcon('#c9a6ff', '#6a45b8')
        : relicIcon(/core|cell|capacitor|matrix/.test(key) ? 'core' : /awakening/.test(key) ? 'awakening' : 'crystal');
      break;
    case 'rangerCloak':
      svg = capeIcon('#3d6b46', '#e0c173');
      break;
    case 'paddedLining':
      svg = armorVestIcon('#c9bca2', '#efe4cc', '#8b7c62', false);
      break;
    case 'deepRay':
      svg = fishIcon(true, 'swordfish');
      break;
    case 'rawWool':
      svg = woolIcon(false);
      break;
    case 'ballOfWool':
      svg = woolIcon(true);
      break;
    case 'shears':
      svg = shearsIcon();
      break;
    case 'fishingRod':
      svg = fishingRodIcon();
      break;
    case 'bowstring':
    case 'reinforcedBowstrings':
    case 'thickSpiderSilk':
      svg = bowstringIcon();
      break;
    case 'flux':
      svg = wrap(
        `<path d="M10.5 11.5 16 9l5.5 2.5 2.5 10.5c-2.6 3.2-5.4 4.8-8 4.8s-5.4-1.6-8-4.8Z" fill="#c9975f" stroke="${STROKE}" stroke-width="1.6"/>` +
          `<path d="M10.5 11.5c1.8 1.2 3.6 1.8 5.5 1.8s3.7-.6 5.5-1.8" fill="none" stroke="#7e5a30" stroke-width="1.5"/>` +
          `<path d="M12.4 8.6c1.2-1.4 2.4-1.4 3.6-2.4 1.2 1 2.4 1 3.6 2.4-1.2.8-2.4 1.2-3.6 1.2s-2.4-.4-3.6-1.2Z" fill="#e8c088" stroke="${STROKE}" stroke-width="1.3"/>` +
          `<path d="M13.4 17.4c1.6-1 3.6-1 5.2 0-1.4 2.2-3.8 2.2-5.2 0Z" fill="#ff9d5c" stroke="${STROKE}" stroke-width="1"/>` +
          `<circle cx="19.6" cy="14.2" r="1.1" fill="#ff9d5c"/><circle cx="12.4" cy="21" r="0.9" fill="#ff9d5c"/>`,
      );
      break;
    case 'bronzeBar':
    case 'ironBar':
    case 'silverBar':
    case 'steelBar':
    case 'goldBar':
    case 'mithrilBar':
    case 'titaniumBar':
    case 'runiteBar':
    case 'aetherBar':
      svg = barIcon(BAR_METAL[key] ?? 'bronze');
      break;
    case 'rawFish':
      svg = fishIcon(true, 'fish');
      break;
    case 'cookedFish':
      svg = fishIcon(false, 'fish');
      break;
    case 'swordfish':
      svg = fishIcon(true, 'swordfish');
      break;
    case 'cookedSwordfish':
      svg = fishIcon(false, 'swordfish');
      break;
    case 'rawMeat':
      svg = meatIcon(true);
      break;
    case 'cookedMeat':
    case 'cookedVenison':
      svg = meatIcon(false);
      break;
    case 'rawBeef':
      svg = meatIcon(true);
      break;
    case 'cookedBeef':
      svg = meatIcon(false);
      break;
    case 'rawChicken':
      svg = chickenIcon(true);
      break;
    case 'cookedChicken':
      svg = chickenIcon(false);
      break;
    case 'cowhide':
      svg = cowhideIcon();
      break;
    case 'feathers':
      svg = feathersIcon();
      break;
    case 'shrimp':
      svg = fishIcon(true, 'shrimp');
      break;
    case 'cookedShrimp':
      svg = fishIcon(false, 'shrimp');
      break;
    case 'roastShrimp':
      svg = fishIcon(false, 'shrimp', true);
      break;
    case 'trout':
      svg = fishIcon(true, 'trout');
      break;
    case 'salmon':
      svg = fishIcon(true, 'fish');
      break;
    case 'cookedTrout':
      svg = fishIcon(false, 'trout');
      break;
    case 'roastTrout':
      svg = fishIcon(false, 'trout', true);
      break;
    case 'lobster':
      svg = fishIcon(true, 'lobster');
      break;
    case 'cookedLobster':
      svg = fishIcon(false, 'lobster');
      break;
    case 'roastLobster':
      svg = fishIcon(false, 'lobster', true);
      break;
    case 'rations':
      svg = rationIcon(false);
      break;
    case 'heartyRation':
      svg = rationIcon(true);
      break;
    case 'bones':
      svg = boneIcon();
      break;
    case 'hide':
      svg = monsterHideIcon();
      break;
    case 'arrows':
      svg = arrowsIcon();
      break;
    case 'speedPotion':
      svg = potionIcon('speed');
      break;
    case 'strengthPotion':
      svg = potionIcon('strength');
      break;
    case 'vitalityPotion':
      svg = potionIcon('vitality');
      break;
    case 'ironskinPotion':
      svg = potionIcon('ironskin');
      break;
    case 'stoneskinElixir':
      svg = potionIcon('stoneskin');
      break;
    case 'regenerationDraught':
      svg = potionIcon('regen');
      break;
    case 'aetherSurgePotion':
      svg = potionIcon('surge');
      break;
    case 'lichLeechElixir':
      svg = potionIcon('leech');
      break;
    case 'nanoRepairGel':
      svg = potionIcon('nano');
      break;
    case 'berryPie':
      svg = pieIcon();
      break;
    case 'herbFishStew':
      svg = stewIcon();
      break;
    case 'spicedHuntersRoast':
      svg = roastIcon();
      break;
    case 'coins':
      svg = coinsIcon();
      break;
    default: {
      const gear = gearKeyIcon(key);
      svg = gear ?? fallbackKeywordIcon(key);
    }
  }
  iconCache.set(key, svg);
  return svg;
}

/** Wraps one item icon in a span with the shared icon styling. */
export function itemIconHtml(key: string, extraClass = ''): string {
  const classes = extraClass ? `item-icon ${extraClass}` : 'item-icon';
  return `<span class="${classes}" data-icon="${key}" aria-hidden="true">${itemIconSvg(key)}</span>`;
}

/** Fills an existing element with the item icon (reuses cached markup). */
export function setItemIcon(el: HTMLElement, key: string): void {
  el.classList.add('item-icon');
  el.dataset.icon = key;
  el.innerHTML = itemIconSvg(key);
}

/** Re-renders mounted icon slots when a late GLB thumbnail becomes available. */
let iconRefreshScheduled = false;
function scheduleIconRefresh(): void {
  if (iconRefreshScheduled) return;
  iconRefreshScheduled = true;
  const run = (): void => {
    iconRefreshScheduled = false;
    if (typeof document === 'undefined') return;
    for (const [cacheKey] of [...iconCache]) {
      if (itemThumbnailDataUrl(cacheKey)) iconCache.delete(cacheKey);
    }
    document.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
      const raw = el.dataset.icon;
      if (!raw) return;
      const key = ICON_ALIASES[raw] ?? raw;
      if (!itemThumbnailDataUrl(key)) return;
      iconCache.delete(raw);
      iconCache.delete(key);
      el.innerHTML = itemIconSvg(raw);
    });
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
  else setTimeout(run, 0);
}

onItemThumbnailsChanged(() => scheduleIconRefresh());
