// Crisp, colour-coded custom SVG icons for every inventory item type.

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
  mithril: { base: '#63dcd2', light: '#c2fff9', dark: '#1f7b78' },
  runite: { base: '#ff8a6b', light: '#ffd3c0', dark: '#9c3a22' },
};

const LOG_COLORS: Record<string, { bark: string; ring: string; grain: string }> = {
  wood: { bark: '#b89465', ring: '#e6c996', grain: '#8f6c43' },
  oak: { bark: '#8f6a3f', ring: '#c89a64', grain: '#6d4c29' },
  willow: { bark: '#9fb47c', ring: '#d3e2b0', grain: '#75895a' },
  yew: { bark: '#557a4a', ring: '#96b887', grain: '#3c5b35' },
  magic: { bark: '#3f9aa0', ring: '#8ef0e6', grain: '#2b6f76' },
};

const ORE_COLORS: Record<string, { main: string; light: string; dark: string }> = {
  copper: { main: '#f2a45a', light: '#ffd3a1', dark: '#9c5a20' },
  tin: { main: '#d7dde3', light: '#ffffff', dark: '#8a949c' },
  iron: { main: '#9db8cf', light: '#d9e8f6', dark: '#4f6c85' },
  mithril: { main: '#63e5dc', light: '#c6fffa', dark: '#1f8a84' },
  runite: { main: '#ff8a6b', light: '#ffd2c0', dark: '#a1361f' },
};

const BAR_METAL: Record<string, string> = {
  bronzeBar: 'bronze',
  ironBar: 'iron',
  steelBar: 'steel',
  mithrilBar: 'mithril',
  runiteBar: 'runite',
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
    `<path d="M5 21.5 8.5 10 15 5.5l8 4.5 3.5 10-5.5 6.5H10.5Z" fill="#6a6e6c" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M8.5 10 15 12.5l8-2.5-8-4.5Z" fill="#868b88"/>` +
      `<path d="M12 17.5 15 12.5l5.5 2 3 5-4 3.5H14.5Z" fill="#555956"/>` +
      `<path d="M14.2 19.2 17 14.6l3.4 1.3 1.5 3.2-2.6 2.4Z" fill="${c.main}" stroke="${c.dark}" stroke-width="1.1"/>` +
      `<path d="M16.4 15.8 18.2 18l-1.2 1.6-1.6-1.2Z" fill="${c.light}"/>` +
      `<circle cx="10.6" cy="14.5" r="1.2" fill="${c.main}" stroke="${c.dark}" stroke-width="0.8"/>` +
      `<circle cx="22.4" cy="20.4" r="1" fill="${c.main}" stroke="${c.dark}" stroke-width="0.8"/>`,
  );
}

function barIcon(metalName: string): string {
  const c = METALS[metalName] ?? METALS.bronze;
  return wrap(
    `<path d="M4.5 20.5 8 13h16l3.5 7.5-4 6.5H8.5Z" fill="${c.base}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M8 13 11.5 8h14L29 13Z" fill="${c.light}" stroke="${STROKE}" stroke-width="1.4"/>` +
      `<path d="M8.6 20.6h17.8" stroke="${c.dark}" stroke-width="1.4"/>` +
      `<path d="M12.5 10.5h10.5" stroke="${c.base}" stroke-width="1.5"/>` +
      `<path d="M10.5 24.4h11" stroke="${c.dark}" stroke-width="1.2" opacity="0.65"/>`,
  );
}

function fishIcon(raw: boolean, variant: 'fish' | 'shrimp' | 'trout' | 'lobster', roast = false): string {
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
  const meat = raw ? '#d97f7f' : '#b5744c';
  const light = raw ? '#f6b9b9' : '#e0a276';
  const dark = raw ? '#8d4444' : '#74452b';
  return wrap(
    `<path d="M8.5 21.5 4.5 26l2 2 4.4-4.4Z" fill="#efe6d2" stroke="${STROKE}" stroke-width="1.4"/>` +
      `<circle cx="5.4" cy="26.4" r="1.8" fill="#efe6d2" stroke="${STROKE}" stroke-width="1.3"/>` +
      `<path d="M10.5 19c-2-3.4-.8-8 2.6-10 3.2-1.9 7.6-1.5 10.4.9 3.4 2.9 4.2 7.5 1.6 10.3-2.2 2.4-6 2.7-8.8 1.2-2-1-3.8-.6-5.8-2.4Z" fill="${meat}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M13.6 12.4c1.5-1.6 4-2.2 6.4-1.5" fill="none" stroke="${light}" stroke-width="2.2"/>` +
      `<path d="M15 16.5c2.2.9 5 .6 7-1" fill="none" stroke="${dark}" stroke-width="1.2"/>`,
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

function hideIcon(): string {
  return wrap(
    `<path d="M11 5.5 16 8l5-2.5 2 3.5-2.5 3.4 5 3.2-2.2 5.2-4.8-.8L16 27l-2.5-6.5-4.8.8L6.5 16l5-3.2L9 9.4Z" fill="#a57a58" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M12.5 11.5c2.2-1.6 4.8-1.6 7 0 1.6 1.4 1.8 4.6.2 6.2-2 1.8-5.6 1.8-7.4 0-1.6-1.6-1.6-4.6.2-6.2Z" fill="#c79a70" opacity="0.85"/>`,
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

function potionIcon(kind: 'speed' | 'strength'): string {
  const liquid = kind === 'speed' ? '#7ce8f2' : '#ff8760';
  const glow = kind === 'speed' ? '#d6fbff' : '#ffd1a8';
  const dark = kind === 'speed' ? '#237f8c' : '#a13d1d';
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
  const body = raw ? '#f3d2ae' : '#d99a52';
  const shade = raw ? '#d6ab80' : '#a76a2f';
  const bone = '#f4ead0';
  return wrap(
    `<path d="M19.5 21.5 26 28" stroke="${bone}" stroke-width="3.4" stroke-linecap="round"/>` +
      `<circle cx="26.4" cy="28.4" r="2" fill="${bone}" stroke="${STROKE}" stroke-width="1"/>` +
      `<path d="M5.5 15.5c0-5 4.6-8.6 10.2-8.6 5 0 8.8 3.2 8.8 7.4 0 5-4.6 8.3-10.3 8.3-5 0-8.7-2.8-8.7-7.1Z" fill="${body}" stroke="${STROKE}" stroke-width="1.6"/>` +
      `<path d="M9.5 16.8c2.6 2.8 7.6 3.3 11.2.8" fill="none" stroke="${shade}" stroke-width="1.5" opacity="0.85"/>` +
      `<path d="M8 11.2c1.6-2.4 4.5-3.8 7.6-4" fill="none" stroke="#fff5e2" stroke-width="1.4" opacity="0.65"/>`,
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

function gearKeyIcon(key: string): string | null {
  if (key === 'hideArmor') return armorVestIcon('#8e623f', '#c79a70', '#5b3b21', false);
  if (key.endsWith('Sword')) return swordIcon(key.replace('Sword', ''), false);
  if (key === 'woodenSword') return swordIcon('wooden', false);
  if (key === 'bronzeDagger') return swordIcon('bronze', true);
  for (const tier of ['bronze', 'iron', 'steel', 'mithril']) {
    const cap = tier[0].toUpperCase() + tier.slice(1);
    if (key === `${tier}Hatchet`) return hatchetIcon(tier);
    if (key === `${tier}Pickaxe`) return pickaxeIcon(tier);
    if (key === `${tier}Shield`) return shieldIcon(tier);
    if (key === `${tier}Helmet`) return helmetIcon(tier);
    if (key === `${tier}Platebody`) {
      const c = METALS[tier];
      return armorVestIcon(c.base, c.light, c.dark, false);
    }
    if (key === `${tier}Platelegs`) {
      const c = METALS[tier];
      return armorLegsIcon(c.base, c.light, c.dark, false);
    }
    void cap;
  }
  if (key === 'woodenBow' || key === 'oakBow' || key === 'willowBow') return bowIcon(key);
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
  return null;
}

const iconCache = new Map<string, string>();

/** Returns the inline SVG markup for one inventory item key. */
export function itemIconSvg(key: string): string {
  const cached = iconCache.get(key);
  if (cached) return cached;
  let svg: string;
  switch (key) {
    case 'wood':
    case 'oak':
    case 'willow':
    case 'yew':
    case 'magic':
      svg = logIcon(key);
      break;
    case 'copper':
    case 'tin':
    case 'iron':
    case 'mithril':
    case 'runite':
      svg = oreIcon(key);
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
    case 'steelBar':
    case 'mithrilBar':
    case 'runiteBar':
      svg = barIcon(BAR_METAL[key] ?? 'bronze');
      break;
    case 'rawFish':
      svg = fishIcon(true, 'fish');
      break;
    case 'cookedFish':
      svg = fishIcon(false, 'fish');
      break;
    case 'rawMeat':
      svg = meatIcon(true);
      break;
    case 'cookedMeat':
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
      svg = hideIcon();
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
      svg = hideIcon();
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
    case 'coins':
      svg = coinsIcon();
      break;
    default: {
      const gear = gearKeyIcon(key);
      svg =
        gear ??
        wrap(
          `<rect x="6" y="9" width="20" height="17" rx="3" fill="#b08a5b" stroke="${STROKE}" stroke-width="1.6"/>` +
            `<path d="M6 14h20M11 9V6.5h10V9" fill="none" stroke="${STROKE}" stroke-width="1.4"/>` +
            `<path d="M11 19h10" stroke="#7d5a35" stroke-width="1.5"/>`,
        );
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
