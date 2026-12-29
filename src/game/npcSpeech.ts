/**
 * Five-line ambient dialogue pools for every named Wayward Reach NPC:
 * three role / local-region lines followed by two natural shared greetings.
 */
export const SHARED_NPC_LINES = [
  'Good to see a friendly face out on the roads.',
  'Stay sharp out there—plenty of danger beyond the gates.',
] as const;

export const NPC_UNIQUE_LINES: Record<string, [string, string, string]> = {
  roland: [
    'The Grand Bank vaults are sealed tight under my watch.',
    'Keep your coin pouch close once you leave Emberwood.',
    'Goblins have been bold along the east road lately.',
  ],
  quests: [
    "Emberwood thrives thanks to brave adventurers like you.",
    "Check the notice board if you're looking for work.",
    'Our smiths and bakers keep the whole valley supplied.',
  ],
  bank: [
    "Your items and gold are safe in Emberwood's vaults.",
    'Need to store heavy ore before heading back out?',
    'Every deposit is tallied to the last copper coin.',
  ],
  garrick: [
    'Nothing beats the ring of fresh iron on the anvil.',
    'Bring me copper or tin bars if you need sturdy gear.',
    'Keep your blade sharp before heading into the woods.',
  ],
  store: [
    'Axes, pickaxes, shears—if you need it, I stock it!',
    'Fresh supplies just arrived from the Sunvale road.',
    'Always pack extra rations before a long trek.',
  ],
  farmer_barnaby: [
    'The wheat and berry rows are coming in strong this season.',
    "Mind the pasture gate so the sheep don't wander off.",
    'Our spinning wheel is ready whenever you gather wool.',
  ],
  maren: [
    'Whispering Woods rewards a keen eye and a steady bow.',
    'Cut oak and willow logs if you want stronger shafts.',
    "Stay clear of the Moss Giant's clearing unless you're geared up.",
  ],
  thrain: [
    'Ironridge veins run deep beneath the quarry terraces.',
    'Good dwarven coal keeps the forge hot all night.',
    'Those Stone Golems guard the richest mithril seams.',
  ],
  dwarf_provisioner: [
    'Fresh Ironridge rations for the climb ahead!',
    'The quarry smelters are hungry for copper and tin.',
    'Mind the Stone Golem tracks along the lower quarry road.',
  ],
  mastery_vendor: [
    'The Guild Yard opens its gates to seasoned adventurers.',
    'Train past level fifteen and the guild will sharpen your craft.',
    'Step through my portal whenever you are ready to prove yourself.',
  ],
  slayer: [
    'Every bounty tells a story written in steel and patience.',
    'The wilds beyond Emberwood are thick with worthy quarry.',
    'Bring me proof of your kills and I will see you rewarded.',
  ],
  archivist: [
    'The Iron Lattice hums with old secrets beneath the ruins.',
    'Every relic from that realm belongs in the archives.',
    'Study the glyphs before you step through the lattice gate.',
  ],
  tech_vendor: [
    'Scrap from the lattice makes fine gear for a wasteland survivor.',
    'My circuits were built to trade, not to wander the dunes.',
    'Bring salvage and I will fit you for the wasteland.',
  ],
  bank_dwarf: [
    'Ironridge vaults keep every nugget safe from the dust.',
    'Deposit your mithril here before heading deeper into the quarry.',
    'Dwarven ledgers do not lose a single copper coin.',
  ],
  trailhead_keeper: [
    'Sylvan Trailhead is the last warm hearth before Whispering Woods.',
    'Pack rations; the forest paths stretch a long way from here.',
    'Rest by my fire before the trees close in around you.',
  ],
  trailhead_bank: [
    'The trailhead vaults are open to every ranger and wayfarer.',
    'Leave your heavy ore here before tracing the Whispering trails.',
    'Not a single coin goes missing in these ledgers.',
  ],
  waystation_smith: [
    'Crossroads steel is forged for long roads and hard fights.',
    'Bring me bars and I will hammer out a blade that lasts.',
    'The roads meet here, so good gear matters more than ever.',
  ],
  astral_lyra: [
    'The stars over Starfall Sanctuary remember every fallen shard.',
    'Watchtower skeletons walk the north ridge when the sky grows dark.',
    'Bring the Fallen Star-Shards home and the constellation will shine again.',
  ],
  fisherman_pike: [
    'Mistshore Pier holds the finest trout, salmon, and lobster on the lake.',
    'Cook your catch on my beach fire before the gulls get to it.',
    'The one that got away still tugs at my line in the mist.',
  ],
  prospector_durnik: [
    'The upper Highland terraces are thick with mithril veins.',
    'My Iron Bank chest keeps a miner’s haul safe right here at camp.',
    'Ironridge Rock Golems guard the deepest coal and runite seams.',
  ],
};

export function npcSpeechPool(station: string): string[] {
  const unique = NPC_UNIQUE_LINES[station];
  if (unique) return [...unique, ...SHARED_NPC_LINES];
  return [...SHARED_NPC_LINES];
}
