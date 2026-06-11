/**
 * Shared variant recipe pools for collection sync and gacha catalog generation.
 * Industry-style abundance: signature SSR/UR prints + deep SR/R alt-art finish library.
 */

export const CASE_TOTAL = 2160;

/** Universal SR finish prints (applied on archetype base). */
export const SR_PRINT_VARIANTS = [
  {
    id: 'radiant_finish',
    name: 'Radiant Finish',
    gachaTier: 'sr',
    section: 'vfx_sfx',
    description: 'intensified radiant particle bloom and prestige shine across the portrait',
  },
  {
    id: 'nocturne_veil',
    name: 'Nocturne Veil',
    gachaTier: 'sr',
    section: 'background',
    description: 'deeper nocturnal contrast with moody rim shadows in the backdrop',
  },
  {
    id: 'prismatic_halo',
    name: 'Prismatic Halo',
    gachaTier: 'sr',
    section: 'vfx_sfx',
    description: 'prismatic light fracture halo refracting rainbow edges along the silhouette',
  },
  {
    id: 'ember_crown',
    name: 'Ember Crown',
    gachaTier: 'sr',
    section: 'accessories',
    description: 'floating ember crown motes and prestige sigil accents at the temples',
  },
  {
    id: 'aurora_ribbon',
    name: 'Aurora Ribbon',
    gachaTier: 'sr',
    section: 'vfx_sfx',
    description: 'aurora ribbon light trails weaving through hair and cheek highlights',
  },
  {
    id: 'stained_glass',
    name: 'Stained Glass',
    gachaTier: 'sr',
    section: 'background',
    description: 'cathedral stained-glass color shards refracting across the backdrop',
  },
  {
    id: 'molten_foil',
    name: 'Molten Foil',
    gachaTier: 'sr',
    section: 'costume_visible_region_only',
    description: 'molten foil heat-map accents along collar and shoulder plating',
  },
  {
    id: 'eclipse_frame',
    name: 'Eclipse Frame',
    gachaTier: 'sr',
    section: 'additional_elements',
    description: 'solar eclipse corona framing the portrait with prestige ring geometry',
  },
  {
    id: 'hologram_sheen',
    name: 'Hologram Sheen',
    gachaTier: 'sr',
    section: 'vfx_sfx',
    description: 'holographic foil sheen rippling across cheekbones and brow with prestige scanlines',
  },
  {
    id: 'sakura_petal',
    name: 'Sakura Petal',
    gachaTier: 'sr',
    section: 'background',
    description: 'sakura petal storm bokeh with soft pink backlight diffusion',
  },
  {
    id: 'thunderframe',
    name: 'Thunderframe',
    gachaTier: 'sr',
    section: 'additional_elements',
    description: 'thunderframe lightning brackets and charged prestige border geometry',
  },
  {
    id: 'void_lattice',
    name: 'Void Lattice',
    gachaTier: 'sr',
    section: 'vfx_sfx',
    description: 'void lattice filaments weaving a prestige hex grid across the face',
  },
  {
    id: 'gilded_script',
    name: 'Gilded Script',
    gachaTier: 'sr',
    section: 'accessories',
    description: 'gilded script filigree tattoos glowing at temples and ear rims',
  },
  {
    id: 'chronos_patina',
    name: 'Chronos Patina',
    gachaTier: 'sr',
    section: 'costume_visible_region_only',
    description: 'chronos patina age-wear with time-worn prestige bronze inlay accents',
  },
  {
    id: 'crown_jewel',
    name: 'Crown Jewel',
    gachaTier: 'sr',
    section: 'accessories',
    description: 'crown jewel forehead gem with refracted prestige light fans at the temples',
  },
  {
    id: 'frostfire_veil',
    name: 'Frostfire Veil',
    gachaTier: 'sr',
    section: 'vfx_sfx',
    description: 'frostfire veil particles alternating icy blue and ember-orange along the cheeks',
  },
  {
    id: 'phantom_glow',
    name: 'Phantom Glow',
    gachaTier: 'sr',
    section: 'facial_expression',
    description: 'phantom glow eyes with spectral afterimage shimmer and haunted prestige calm',
  },
  {
    id: 'sunspire_aura',
    name: 'Sunspire Aura',
    gachaTier: 'sr',
    section: 'background',
    description: 'sunspire aura pillar with golden god-rays piercing through cloud haze',
  },
  {
    id: 'lunar_foil',
    name: 'Lunar Foil',
    gachaTier: 'sr',
    section: 'vfx_sfx',
    description: 'lunar foil shimmer with cool silver prestige scanlines across the portrait',
  },
  {
    id: 'verdant_crest',
    name: 'Verdant Crest',
    gachaTier: 'sr',
    section: 'accessories',
    description: 'verdant crest leaf filigree and living vine prestige accents at the temples',
  },
  {
    id: 'storm_crown',
    name: 'Storm Crown',
    gachaTier: 'sr',
    section: 'additional_elements',
    description: 'storm crown lightning filaments framing the head with charged prestige geometry',
  },
  {
    id: 'oracle_gleam',
    name: 'Oracle Gleam',
    gachaTier: 'sr',
    section: 'facial_expression',
    description: 'oracle gleam eyes with prophetic gold iris rings and prestige foresight calm',
  },
  {
    id: 'void_petal',
    name: 'Void Petal',
    gachaTier: 'sr',
    section: 'background',
    description: 'void petal fall bokeh with dark floral silhouettes and violet rim glow',
  },
  {
    id: 'aether_weave',
    name: 'Aether Weave',
    gachaTier: 'sr',
    section: 'vfx_sfx',
    description: 'aether weave prestige filaments stitching light across the brow and cheeks',
  },
  {
    id: 'royal_enamel',
    name: 'Royal Enamel',
    gachaTier: 'sr',
    section: 'costume_visible_region_only',
    description: 'royal enamel inlay lines and lacquered prestige trim along collar edges',
  },
  {
    id: 'starlit_veil',
    name: 'Starlit Veil',
    gachaTier: 'sr',
    section: 'additional_elements',
    description: 'starlit veil constellation map softly orbiting behind the portrait frame',
  },
  {
    id: 'celestial_shard',
    name: 'Celestial Shard',
    gachaTier: 'sr',
    section: 'accessories',
    description: 'celestial shard hair pins refracting starlight across the temples',
  },
  {
    id: 'inferno_lattice',
    name: 'Inferno Lattice',
    gachaTier: 'sr',
    section: 'vfx_sfx',
    description: 'inferno lattice heat grid glowing across the cheeks with prestige ember nodes',
  },
];

/** Universal R finish prints (alt-art abundance layer). */
export const R_PRINT_VARIANTS = [
  {
    id: 'arcane_sigil',
    name: 'Arcane Sigil',
    gachaTier: 'r',
    section: 'additional_elements',
    description: 'floating arcane sigils and spell-glyphs accenting the frame',
  },
  {
    id: 'battle_worn',
    name: 'Battle Worn',
    gachaTier: 'r',
    section: 'costume_visible_region_only',
    description: 'weathered battle-worn detailing along collar and shoulders',
  },
  {
    id: 'jeweled_regalia',
    name: 'Jeweled Regalia',
    gachaTier: 'r',
    section: 'accessories',
    description: 'additional jeweled regalia accents at temples and ears',
  },
  {
    id: 'mythic_gaze',
    name: 'Mythic Gaze',
    gachaTier: 'r',
    section: 'facial_expression',
    description: 'heightened mythic intensity in the eyes and expression',
  },
  {
    id: 'shadow_fracture',
    name: 'Shadow Fracture',
    gachaTier: 'r',
    section: 'background',
    description: 'fractured shadow plane with dramatic split-light contrast',
  },
  {
    id: 'glacial_bloom',
    name: 'Glacial Bloom',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'frost bloom particles crystallizing along the cheekbones',
  },
  {
    id: 'storm_mark',
    name: 'Storm Mark',
    gachaTier: 'r',
    section: 'costume_visible_region_only',
    description: 'storm-scar markings and wind-worn fabric texture at the shoulders',
  },
  {
    id: 'blood_moon',
    name: 'Blood Moon',
    gachaTier: 'r',
    section: 'background',
    description: 'crimson moon backlight with eerie fog wash',
  },
  {
    id: 'crystal_shard',
    name: 'Crystal Shard',
    gachaTier: 'r',
    section: 'accessories',
    description: 'crystal shard hair pins and glass-facet ear charms',
  },
  {
    id: 'void_whisper',
    name: 'Void Whisper',
    gachaTier: 'r',
    section: 'facial_expression',
    description: 'subtle void-touched eyes and hushed otherworldly expression',
  },
  {
    id: 'dawn_chorus',
    name: 'Dawn Chorus',
    gachaTier: 'r',
    section: 'background',
    description: 'soft dawn chorus light with morning mist and gold rim haze',
  },
  {
    id: 'dusk_ember',
    name: 'Dusk Ember',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'dusk ember motes drifting upward from the jawline',
  },
  {
    id: 'fey_trail',
    name: 'Fey Trail',
    gachaTier: 'r',
    section: 'additional_elements',
    description: 'fey dust trail spiraling behind the ears like firefly script',
  },
  {
    id: 'ruin_patina',
    name: 'Ruin Patina',
    gachaTier: 'r',
    section: 'costume_visible_region_only',
    description: 'ancient ruin patina weathering along armor edges and fabric folds',
  },
  {
    id: 'starfall_dust',
    name: 'Starfall Dust',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'micro starfall dust sparkling across the temples and brow',
  },
  {
    id: 'thunder_scar',
    name: 'Thunder Scar',
    gachaTier: 'r',
    section: 'facial_expression',
    description: 'storm-lit scar highlights and charged intensity in the gaze',
  },
  {
    id: 'velvet_night',
    name: 'Velvet Night',
    gachaTier: 'r',
    section: 'background',
    description: 'velvet night backdrop with deep indigo fog and silver pinpoints',
  },
  {
    id: 'wisp_lantern',
    name: 'Wisp Lantern',
    gachaTier: 'r',
    section: 'accessories',
    description: 'tiny wisp lantern charms dangling near the ear with warm glow',
  },
  {
    id: 'ash_veil',
    name: 'Ash Veil',
    gachaTier: 'r',
    section: 'background',
    description: 'soft ash veil haze with drifting ember flecks in muted grey-gold',
  },
  {
    id: 'copper_patina',
    name: 'Copper Patina',
    gachaTier: 'r',
    section: 'costume_visible_region_only',
    description: 'oxidized copper patina streaks along armor trim and fabric hems',
  },
  {
    id: 'frost_ribbon',
    name: 'Frost Ribbon',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'frost ribbon mist curling from the lips with icy breath sparkle',
  },
  {
    id: 'honey_glow',
    name: 'Honey Glow',
    gachaTier: 'r',
    section: 'facial_expression',
    description: 'warm honey-glow complexion with amber-lit gentle intensity',
  },
  {
    id: 'moss_crown',
    name: 'Moss Crown',
    gachaTier: 'r',
    section: 'accessories',
    description: 'moss crown sprouts and tiny woodland blooms at the hairline',
  },
  {
    id: 'sandstorm_trace',
    name: 'Sandstorm Trace',
    gachaTier: 'r',
    section: 'background',
    description: 'sandstorm trace particles and sun-bleached dust haze in the backdrop',
  },
  {
    id: 'ember_ash',
    name: 'Ember Ash',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'ember ash drift motes rising from the collar with soft heat shimmer',
  },
  {
    id: 'lunar_echo',
    name: 'Lunar Echo',
    gachaTier: 'r',
    section: 'facial_expression',
    description: 'lunar echo eyes with pale silver catchlights and dreamlike calm',
  },
  {
    id: 'pine_resin',
    name: 'Pine Resin',
    gachaTier: 'r',
    section: 'costume_visible_region_only',
    description: 'pine resin gloss and forest sap sheen along leather and cloth edges',
  },
  {
    id: 'silver_mist',
    name: 'Silver Mist',
    gachaTier: 'r',
    section: 'background',
    description: 'silver mist veil with cool moonlit fog and faint star pinpricks',
  },
  {
    id: 'mirage_haze',
    name: 'Mirage Haze',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'heat mirage haze rippling across the cheeks with desert shimmer distortion',
  },
  {
    id: 'obsidian_dust',
    name: 'Obsidian Dust',
    gachaTier: 'r',
    section: 'costume_visible_region_only',
    description: 'obsidian dust freckles and volcanic glass shard highlights on armor trim',
  },
  {
    id: 'petal_fall',
    name: 'Petal Fall',
    gachaTier: 'r',
    section: 'additional_elements',
    description: 'slow petal fall motes drifting past the ears in soft chromatic scatter',
  },
  {
    id: 'quartz_gleam',
    name: 'Quartz Gleam',
    gachaTier: 'r',
    section: 'accessories',
    description: 'quartz gleam ear studs and crystal chip hair ornaments catching light',
  },
  {
    id: 'rust_tide',
    name: 'Rust Tide',
    gachaTier: 'r',
    section: 'background',
    description: 'rust tide oxidation haze with weathered copper fog and patina bokeh',
  },
  {
    id: 'vapor_crown',
    name: 'Vapor Crown',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'vapor crown mist coiling from the shoulders up across the temples',
  },
  {
    id: 'cinder_trace',
    name: 'Cinder Trace',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'cinder trace embers leaving faint scorch-line highlights along the jaw',
  },
  {
    id: 'tide_pearl',
    name: 'Tide Pearl',
    gachaTier: 'r',
    section: 'accessories',
    description: 'tide pearl droplet charms and sea-glass ear beads with soft glow',
  },
  {
    id: 'gloom_wisp',
    name: 'Gloom Wisp',
    gachaTier: 'r',
    section: 'background',
    description: 'gloom wisp fog with faint will-o-wisp pinpoints in charcoal mist',
  },
  {
    id: 'iron_filings',
    name: 'Iron Filings',
    gachaTier: 'r',
    section: 'costume_visible_region_only',
    description: 'iron filings magnet-dust texture speckling collar and pauldron edges',
  },
  {
    id: 'prism_dust',
    name: 'Prism Dust',
    gachaTier: 'r',
    section: 'additional_elements',
    description: 'prism dust motes refracting micro-rainbows around the ears',
  },
  {
    id: 'sable_trim',
    name: 'Sable Trim',
    gachaTier: 'r',
    section: 'facial_expression',
    description: 'sable trim shadow lining the eyes with velvet-dark elegant intensity',
  },
  {
    id: 'crimson_wash',
    name: 'Crimson Wash',
    gachaTier: 'r',
    section: 'background',
    description: 'crimson colorwash backdrop with warm scarlet fog and ember pinlights',
  },
  {
    id: 'azure_wash',
    name: 'Azure Wash',
    gachaTier: 'r',
    section: 'background',
    description: 'azure colorwash backdrop with cool oceanic haze and cerulean rim glow',
  },
  {
    id: 'jade_wash',
    name: 'Jade Wash',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'jade colorwash particle veil with verdant mist along the cheekbones',
  },
  {
    id: 'amethyst_wash',
    name: 'Amethyst Wash',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'amethyst colorwash shimmer with violet crystal dust at the temples',
  },
  {
    id: 'bronze_glint',
    name: 'Bronze Glint',
    gachaTier: 'r',
    section: 'accessories',
    description: 'bronze glint studs and antique metal ear cuffs with warm patina glow',
  },
  {
    id: 'coral_mist',
    name: 'Coral Mist',
    gachaTier: 'r',
    section: 'background',
    description: 'coral mist reef haze with soft tropical bokeh and sea spray pinlights',
  },
  {
    id: 'graphite_smoke',
    name: 'Graphite Smoke',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'graphite smoke curls and charcoal sketch-like shading along the jaw',
  },
  {
    id: 'lotus_dew',
    name: 'Lotus Dew',
    gachaTier: 'r',
    section: 'facial_expression',
    description: 'lotus dew skin luminance with serene petal-pink cheek highlights',
  },
  {
    id: 'onyx_gleam',
    name: 'Onyx Gleam',
    gachaTier: 'r',
    section: 'costume_visible_region_only',
    description: 'onyx gleam polish along armor edges with mirror-dark fabric sheen',
  },
  {
    id: 'topaz_spark',
    name: 'Topaz Spark',
    gachaTier: 'r',
    section: 'additional_elements',
    description: 'topaz spark motes and golden gem dust floating near the temples',
  },
  {
    id: 'pearl_haze',
    name: 'Pearl Haze',
    gachaTier: 'r',
    section: 'background',
    description: 'pearl haze iridescence with soft mother-of-pearl fog and nacre pinlights',
  },
  {
    id: 'scarlet_thread',
    name: 'Scarlet Thread',
    gachaTier: 'r',
    section: 'costume_visible_region_only',
    description: 'scarlet thread embroidery accents along collar with silk sheen highlights',
  },
  {
    id: 'umbral_weft',
    name: 'Umbral Weft',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'umbral weft shadows stitching faint dark filaments across the brow',
  },
  {
    id: 'zephyr_trace',
    name: 'Zephyr Trace',
    gachaTier: 'r',
    section: 'facial_expression',
    description: 'zephyr trace wind-kissed expression with airy sky-blue eye highlights',
  },
  {
    id: 'amber_drizzle',
    name: 'Amber Drizzle',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'amber drizzle droplets catching warm light along the cheekbones',
  },
  {
    id: 'basalt_grain',
    name: 'Basalt Grain',
    gachaTier: 'r',
    section: 'costume_visible_region_only',
    description: 'basalt grain texture freckles and volcanic stone dust along armor trim',
  },
  {
    id: 'citrine_glow',
    name: 'Citrine Glow',
    gachaTier: 'r',
    section: 'accessories',
    description: 'citrine glow ear beads and pale gold gem chips near the temples',
  },
  {
    id: 'dewfall_mist',
    name: 'Dewfall Mist',
    gachaTier: 'r',
    section: 'background',
    description: 'dewfall mist morning haze with cool green bokeh and soft sun pins',
  },
  {
    id: 'ember_fleck',
    name: 'Ember Fleck',
    gachaTier: 'r',
    section: 'vfx_sfx',
    description: 'ember fleck sparks scattered across the temples like firefly ash',
  },
  {
    id: 'frost_lace',
    name: 'Frost Lace',
    gachaTier: 'r',
    section: 'additional_elements',
    description: 'frost lace filigree motes crystallizing in delicate patterns near the ears',
  },
  {
    id: 'gilded_mist',
    name: 'Gilded Mist',
    gachaTier: 'r',
    section: 'background',
    description: 'gilded mist veil with antique gold dust and soft imperial haze',
  },
  {
    id: 'hex_dust',
    name: 'Hex Dust',
    gachaTier: 'r',
    section: 'additional_elements',
    description: 'hex dust motes and tiny spell-grid particles orbiting the frame edges',
  },
  {
    id: 'ivory_bloom',
    name: 'Ivory Bloom',
    gachaTier: 'r',
    section: 'facial_expression',
    description: 'ivory bloom complexion with porcelain-soft highlights and gentle poise',
  },
];

/** Per-category themed SR accents layered on archetype recipes. */
export const CATEGORY_ACCENT_VARIANTS = {
  mythic_beasts: [
    {
      id: 'scale_sovereign',
      name: 'Scale Sovereign',
      section: 'vfx_sfx',
      description: 'dragon-scale shimmer and ancient beast-spirit embers across the face',
    },
    {
      id: 'skyfire_plume',
      name: 'Skyfire Plume',
      section: 'background',
      description: 'skyfire plume backdrop with drifting feather-ash and thermal glow',
    },
    {
      id: 'primordial_crown',
      name: 'Primordial Crown',
      section: 'accessories',
      description: 'primordial beast horn crown fragments and ancient scale filigree',
    },
    {
      id: 'beastheart_flare',
      name: 'Beastheart Flare',
      section: 'facial_expression',
      description: 'beastheart flare eyes with primal gold ember pupils and apex calm',
    },
    {
      id: 'wyrm_echo',
      name: 'Wyrm Echo',
      section: 'additional_elements',
      description: 'wyrm echo spirit silhouette coiling behind the head in molten scale light',
    },
    {
      id: 'dynasty_scale',
      name: 'Dynasty Scale',
      section: 'background',
      description: 'dynasty scale mural backdrop with ancient beast dynasty seal geometry',
    },
  ],
  abyssal_depths: [
    {
      id: 'tidal_crown',
      name: 'Tidal Crown',
      section: 'vfx_sfx',
      description: 'tidal crown foam and bioluminescent depth streaks along the jaw',
    },
    {
      id: 'abyssal_mirror',
      name: 'Abyssal Mirror',
      section: 'background',
      description: 'abyssal mirror reflections with crushing deep-sea pressure haze',
    },
    {
      id: 'pearl_abyss',
      name: 'Pearl Abyss',
      section: 'facial_expression',
      description: 'pearl-lit abyssal eyes with bioluminescent tear-track glow',
    },
    {
      id: 'kelp_wreath',
      name: 'Kelp Wreath',
      section: 'accessories',
      description: 'kelp wreath strands and barnacle pearl charms woven at the temples',
    },
    {
      id: 'current_weave',
      name: 'Current Weave',
      section: 'vfx_sfx',
      description: 'deep-current weave ribbons flowing along the jaw with pressure-bubble sparkle',
    },
    {
      id: 'hadal_seal',
      name: 'Hadal Seal',
      section: 'additional_elements',
      description: 'hadal seal glyphs and trench-court crest rings orbiting the frame',
    },
  ],
  fae_sylvan: [
    {
      id: 'pollen_court',
      name: 'Pollen Court',
      section: 'vfx_sfx',
      description: 'enchanted pollen court swirls and woodland spirit motes',
    },
    {
      id: 'moonpetal_veil',
      name: 'Moonpetal Veil',
      section: 'background',
      description: 'moonpetal veil bokeh with firefly constellation lights',
    },
    {
      id: 'thorn_glamour',
      name: 'Thorn Glamour',
      section: 'costume_visible_region_only',
      description: 'living thorn glamour vines curling along shoulders and collarbone',
    },
    {
      id: 'dew_spark',
      name: 'Dew Spark',
      section: 'vfx_sfx',
      description: 'morning dew sparkles crystallizing along lashes and cheek freckles',
    },
    {
      id: 'grove_whisper',
      name: 'Grove Whisper',
      section: 'background',
      description: 'grove whisper canopy bokeh with ancient tree spirit light filtering through leaves',
    },
    {
      id: 'fae_dynasty',
      name: 'Fae Dynasty',
      section: 'accessories',
      description: 'fae dynasty circlet leaves and court pollen jewels at the temples',
    },
  ],
  wild_frontier: [
    {
      id: 'gale_hunter',
      name: 'Gale Hunter',
      section: 'vfx_sfx',
      description: 'gale hunter wind streaks and dust-trail motion accents',
    },
    {
      id: 'stone_warden',
      name: 'Stone Warden',
      section: 'background',
      description: 'ancient stone warden pillars emerging from frontier mist',
    },
    {
      id: 'prairie_sigil',
      name: 'Prairie Sigil',
      section: 'additional_elements',
      description: 'prairie hunter sigils and spirit-track markings orbiting the frame',
    },
    {
      id: 'horizon_flame',
      name: 'Horizon Flame',
      section: 'background',
      description: 'horizon flame sunset wash with dust-gold rim light across the silhouette',
    },
    {
      id: 'stampede_dust',
      name: 'Stampede Dust',
      section: 'vfx_sfx',
      description: 'stampede dust plumes and hoof-rumble vibration shimmer at the temples',
    },
    {
      id: 'frontier_seal',
      name: 'Frontier Seal',
      section: 'additional_elements',
      description: 'frontier seal brand marks and hunter dynasty sigils framing the portrait',
    },
  ],
  undead_legion: [
    {
      id: 'grave_court',
      name: 'Grave Court',
      section: 'vfx_sfx',
      description: 'grave court soul wisps and tomb-mist curls at the temples',
    },
    {
      id: 'ossuary_glow',
      name: 'Ossuary Glow',
      section: 'background',
      description: 'ossuary glow backdrop with pale bone lantern light',
    },
    {
      id: 'soul_chain',
      name: 'Soul Chain',
      section: 'accessories',
      description: 'spectral soul-chain ear loops and grave-iron temple studs',
    },
    {
      id: 'tomb_lantern',
      name: 'Tomb Lantern',
      section: 'additional_elements',
      description: 'floating tomb lantern motes and pale grave-candle halos behind the head',
    },
    {
      id: 'crypt_chill',
      name: 'Crypt Chill',
      section: 'facial_expression',
      description: 'crypt chill breath mist and deathly pale blue eye luminescence',
    },
    {
      id: 'necro_dynasty',
      name: 'Necro Dynasty',
      section: 'background',
      description: 'necro dynasty tomb fresco backdrop with legion crest skull mandala',
    },
  ],
  dark_arcane: [
    {
      id: 'pact_seal',
      name: 'Pact Seal',
      section: 'additional_elements',
      description: 'rotating pact seals and curse-script geometry framing the portrait',
    },
    {
      id: 'void_script',
      name: 'Void Script',
      section: 'vfx_sfx',
      description: 'void-script embers crawling along the cheekbones',
    },
    {
      id: 'hex_bloom',
      name: 'Hex Bloom',
      section: 'background',
      description: 'hex bloom ritual circle expanding in smoky violet backlight',
    },
    {
      id: 'curse_thread',
      name: 'Curse Thread',
      section: 'vfx_sfx',
      description: 'curse thread stitches glowing across the cheeks like living spell-sutures',
    },
    {
      id: 'summon_smoke',
      name: 'Summon Smoke',
      section: 'background',
      description: 'summon smoke vortex backdrop with arcane circle ember geometry',
    },
    {
      id: 'arcane_dynasty',
      name: 'Arcane Dynasty',
      section: 'accessories',
      description: 'arcane dynasty seal earrings and pact-crown filigree at the ear rims',
    },
  ],
  celestial_orders: [
    {
      id: 'choirlight',
      name: 'Choirlight',
      section: 'vfx_sfx',
      description: 'choirlight rays and consecrated particle streams',
    },
    {
      id: 'sanctum_dawn',
      name: 'Sanctum Dawn',
      section: 'background',
      description: 'sanctum dawn backdrop with stained-glass color beams',
    },
    {
      id: 'reliquary_gleam',
      name: 'Reliquary Gleam',
      section: 'accessories',
      description: 'reliquary gleam halos and consecrated filigree at the temples',
    },
    {
      id: 'halo_fracture',
      name: 'Halo Fracture',
      section: 'vfx_sfx',
      description: 'fractured halo shards refracting sanctified light around the brow',
    },
    {
      id: 'vesper_chime',
      name: 'Vesper Chime',
      section: 'additional_elements',
      description: 'vesper chime light motes and faint choir bell ripple rings behind the ears',
    },
    {
      id: 'sanctum_seal',
      name: 'Sanctum Seal',
      section: 'background',
      description: 'sanctum seal stained-glass crest backdrop with choir dynasty rays',
    },
  ],
  elemental_cosmic: [
    {
      id: 'astral_weave',
      name: 'Astral Weave',
      section: 'vfx_sfx',
      description: 'astral weave filaments and elemental particle fusion trails',
    },
    {
      id: 'nebula_veil',
      name: 'Nebula Veil',
      section: 'background',
      description: 'nebula veil backdrop with micro-starfield depth',
    },
    {
      id: 'prism_core',
      name: 'Prism Core',
      section: 'facial_expression',
      description: 'prism-core eyes refracting elemental spectrum highlights',
    },
    {
      id: 'comet_wake',
      name: 'Comet Wake',
      section: 'additional_elements',
      description: 'comet wake streaks and micro-meteor sparkle trails behind the shoulders',
    },
    {
      id: 'rift_spark',
      name: 'Rift Spark',
      section: 'vfx_sfx',
      description: 'dimensional rift sparks and elemental discharge filaments at the cheekbones',
    },
    {
      id: 'cosmic_dynasty',
      name: 'Cosmic Dynasty',
      section: 'additional_elements',
      description: 'cosmic dynasty glyph ring and spell-empire constellation map behind the head',
    },
  ],
  eastern_spirits: [
    {
      id: 'spirit_flame',
      name: 'Spirit Flame',
      section: 'vfx_sfx',
      description: 'spirit flame ribbons and paper-talisman sparks',
    },
    {
      id: 'shrine_mist',
      name: 'Shrine Mist',
      section: 'background',
      description: 'shrine mist atmosphere with lantern bokeh and torii silhouettes',
    },
    {
      id: 'ofuda_wreath',
      name: 'Ofuda Wreath',
      section: 'additional_elements',
      description: 'floating ofuda wreath charms and spirit seal paper flutter',
    },
    {
      id: 'ink_wash',
      name: 'Ink Wash',
      section: 'background',
      description: 'sumi ink wash backdrop with brushstroke mist and vermillion seal accents',
    },
    {
      id: 'moon_fox',
      name: 'Moon Fox',
      section: 'facial_expression',
      description: 'moon fox gaze with silver kitsune fire reflected in luminous pale eyes',
    },
    {
      id: 'spirit_dynasty',
      name: 'Spirit Dynasty',
      section: 'accessories',
      description: 'spirit dynasty hair pins and shrine-court jade charms at the temples',
    },
  ],
  brutish_horde: [
    {
      id: 'war_paint',
      name: 'War Paint',
      section: 'facial_expression',
      description: 'ritual war paint streaks and battle-fury glare',
    },
    {
      id: 'iron_banner',
      name: 'Iron Banner',
      section: 'background',
      description: 'iron banner smoke and siege-camp ember haze',
    },
    {
      id: 'siege_brand',
      name: 'Siege Brand',
      section: 'vfx_sfx',
      description: 'siege-brand heat shimmer and iron spark bursts along the jaw',
    },
    {
      id: 'blood_totem',
      name: 'Blood Totem',
      section: 'additional_elements',
      description: 'blood totem carvings and clan sigil smoke curling at the frame edges',
    },
    {
      id: 'rampart_ash',
      name: 'Rampart Ash',
      section: 'background',
      description: 'rampart ash fallout and siege smoke columns rising in war-torn backdrop haze',
    },
    {
      id: 'horde_dynasty',
      name: 'Horde Dynasty',
      section: 'additional_elements',
      description: 'horde dynasty war banners and clan dynasty iron seals framing the portrait',
    },
  ],
};

/** Expected variation count per collection character (sync validates >= 8). */
export const EXPECTED_VARIATIONS_PER_CHARACTER = 104;

/** Per-category themed R alt-art accents (deep collection abundance). */
export const CATEGORY_R_ACCENT_VARIANTS = {
  mythic_beasts: [
    {
      id: 'scale_dust',
      name: 'Scale Dust',
      section: 'vfx_sfx',
      description: 'fine scale dust motes catching torchlight across the cheekbones',
    },
    {
      id: 'claw_mark',
      name: 'Claw Mark',
      section: 'facial_expression',
      description: 'faint ritual claw-mark lines and feral gold eye highlights',
    },
    {
      id: 'ember_pelt',
      name: 'Ember Pelt',
      section: 'costume_visible_region_only',
      description: 'ember pelt texture highlights and warm beast-fur glow along the shoulders',
    },
  ],
  abyssal_depths: [
    {
      id: 'brine_trace',
      name: 'Brine Trace',
      section: 'vfx_sfx',
      description: 'salt brine trace streaks and sea-foam sparkle along the jaw',
    },
    {
      id: 'depth_glimmer',
      name: 'Depth Glimmer',
      section: 'background',
      description: 'depth glimmer pinpoints like distant angler lights in dark water haze',
    },
    {
      id: 'salt_crown',
      name: 'Salt Crown',
      section: 'accessories',
      description: 'salt crown crystals and sea-glass shard charms woven at the hairline',
    },
  ],
  fae_sylvan: [
    {
      id: 'spore_drift',
      name: 'Spore Drift',
      section: 'vfx_sfx',
      description: 'enchanted spore drift and mushroom-lantern motes around the ears',
    },
    {
      id: 'bark_whisper',
      name: 'Bark Whisper',
      section: 'costume_visible_region_only',
      description: 'living bark whisper texture along shoulders with lichen freckles',
    },
    {
      id: 'spore_lantern',
      name: 'Spore Lantern',
      section: 'additional_elements',
      description: 'spore lantern motes and bioluminescent mushroom lights behind the ears',
    },
  ],
  wild_frontier: [
    {
      id: 'trail_dust',
      name: 'Trail Dust',
      section: 'vfx_sfx',
      description: 'trail dust swirls and hoofbeat echo particles at the temples',
    },
    {
      id: 'campfire_ember',
      name: 'Campfire Ember',
      section: 'background',
      description: 'campfire ember bokeh and smoke-washed frontier night backdrop',
    },
    {
      id: 'ridge_wind',
      name: 'Ridge Wind',
      section: 'vfx_sfx',
      description: 'ridge wind streaks and highland grass pollen swept across the cheeks',
    },
  ],
  undead_legion: [
    {
      id: 'bone_dust',
      name: 'Bone Dust',
      section: 'vfx_sfx',
      description: 'bone dust motes and pale grave-candle flicker along the cheeks',
    },
    {
      id: 'shroud_mist',
      name: 'Shroud Mist',
      section: 'background',
      description: 'shroud mist veil with tombstone silhouettes in cold grey fog',
    },
    {
      id: 'grave_ivy',
      name: 'Grave Ivy',
      section: 'accessories',
      description: 'grave ivy tendrils and wilted black rose pins at the temples',
    },
  ],
  dark_arcane: [
    {
      id: 'rune_ember',
      name: 'Rune Ember',
      section: 'additional_elements',
      description: 'faint rune ember glyphs orbiting the ears like cursed fireflies',
    },
    {
      id: 'shadow_ink',
      name: 'Shadow Ink',
      section: 'facial_expression',
      description: 'shadow ink tear lines and void-touched violet eye rims',
    },
    {
      id: 'candle_wax',
      name: 'Candle Wax',
      section: 'vfx_sfx',
      description: 'dripping candle wax motes and ritual flame flicker along the jaw',
    },
  ],
  celestial_orders: [
    {
      id: 'feather_drift',
      name: 'Feather Drift',
      section: 'vfx_sfx',
      description: 'drifting consecrated feather motes and soft choir-light particles',
    },
    {
      id: 'dawn_sigil',
      name: 'Dawn Sigil',
      section: 'additional_elements',
      description: 'dawn sigil halos and faint scripture rings behind the head',
    },
    {
      id: 'psalm_light',
      name: 'Psalm Light',
      section: 'background',
      description: 'psalm light shafts and choir-loft dust motes in sanctified gold haze',
    },
  ],
  elemental_cosmic: [
    {
      id: 'mana_spark',
      name: 'Mana Spark',
      section: 'vfx_sfx',
      description: 'mana spark crackles and elemental motes fusing at the temples',
    },
    {
      id: 'orbit_dust',
      name: 'Orbit Dust',
      section: 'background',
      description: 'orbit dust ring and micro-planet bokeh in cosmic depth haze',
    },
    {
      id: 'spell_ash',
      name: 'Spell Ash',
      section: 'additional_elements',
      description: 'spell ash glyphs dissolving into glittering arcane residue behind the head',
    },
  ],
  eastern_spirits: [
    {
      id: 'talisman_ash',
      name: 'Talisman Ash',
      section: 'vfx_sfx',
      description: 'talisman ash motes and fox-fire cinders drifting across the cheeks',
    },
    {
      id: 'shrine_lantern',
      name: 'Shrine Lantern',
      section: 'background',
      description: 'shrine lantern bokeh and torii-gate silhouettes in warm mist',
    },
    {
      id: 'spirit_bell',
      name: 'Spirit Bell',
      section: 'accessories',
      description: 'tiny spirit bell charms and prayer bead loops glinting near the ears',
    },
  ],
  brutish_horde: [
    {
      id: 'iron_spark',
      name: 'Iron Spark',
      section: 'vfx_sfx',
      description: 'iron spark bursts and forge-heat flicker along the jawline',
    },
    {
      id: 'clan_scar',
      name: 'Clan Scar',
      section: 'facial_expression',
      description: 'clan scar ritual lines and battle-hardened ember glare',
    },
    {
      id: 'anvil_smoke',
      name: 'Anvil Smoke',
      section: 'background',
      description: 'anvil smoke haze and forge-charcoal bokeh in war-camp night air',
    },
  ],
};

/** Per-category banner spotlight SSR prints (50/50-style featured accent). */
export const CATEGORY_SPOTLIGHT_VARIANTS = {
  mythic_beasts: {
    id: 'banner_sovereign',
    name: 'Banner Sovereign',
    section: 'vfx_sfx',
    description: 'banner sovereign flare with ancient beast constellation crown and prestige ember wake',
  },
  abyssal_depths: {
    id: 'trench_herald',
    name: 'Trench Herald',
    section: 'background',
    description: 'trench herald pressure halo with crushing deep-current light pillars',
  },
  fae_sylvan: {
    id: 'court_enchantress',
    name: 'Court Enchantress',
    section: 'vfx_sfx',
    description: 'fae court enchantress sparkle with living pollen crown and moonlit glamour',
  },
  wild_frontier: {
    id: 'frontier_legend',
    name: 'Frontier Legend',
    section: 'additional_elements',
    description: 'frontier legend spirit totems and hunter-star sigils framing the portrait',
  },
  undead_legion: {
    id: 'grave_herald',
    name: 'Grave Herald',
    section: 'vfx_sfx',
    description: 'grave herald soul-flame coronet with tomb-mist procession trails',
  },
  dark_arcane: {
    id: 'pact_herald',
    name: 'Pact Herald',
    section: 'additional_elements',
    description: 'pact herald summoning mandala with rotating curse-script orbit',
  },
  celestial_orders: {
    id: 'choir_herald',
    name: 'Choir Herald',
    section: 'vfx_sfx',
    description: 'choir herald light pillar with stacked feather halos and sanctified bloom',
  },
  elemental_cosmic: {
    id: 'cosmic_herald',
    name: 'Cosmic Herald',
    section: 'background',
    description: 'cosmic herald singularity backdrop with gravitational lens crown',
  },
  eastern_spirits: {
    id: 'spirit_herald',
    name: 'Spirit Herald',
    section: 'vfx_sfx',
    description: 'spirit herald fox-fire coronet with floating talisman nova ring',
  },
  brutish_horde: {
    id: 'war_herald',
    name: 'War Herald',
    section: 'facial_expression',
    description: 'war herald battle-fury glare with ritual war-paint blaze and iron crown heat',
  },
};

/** Tier-3 mythic masterwork overlay merged onto ascended recipes. */
export const CATEGORY_MASTERWORK = {
  mythic_beasts: {
    vfx_sfx: {
      description: 'mythic transcendence flare with ancient scale constellation map across the skin',
    },
    additional_elements: {
      description: 'primordial beast totems orbiting as golden spirit-glyphs',
    },
    facial_expression: {
      description: 'apex legendary transcendence, world-eater calm, divine predator poise',
    },
  },
  abyssal_depths: {
    vfx_sfx: {
      description: 'hadal pressure aura with crushing depth lightning and pearl foam crown',
    },
    additional_elements: {
      description: 'leviathan spine silhouettes circling in the deep-current background',
    },
    facial_expression: {
      description: 'absolute abyssal dominion, trench-lantern eyes, silent oceanic god calm',
    },
  },
  fae_sylvan: {
    vfx_sfx: {
      description: 'fae court coronation sparkle with living vine light filaments',
    },
    additional_elements: {
      description: 'fae court flower mandala blooming behind the head',
    },
    facial_expression: {
      description: 'immortal sylvan majesty, enchanted starlight eyes, timeless regal warmth',
    },
  },
  wild_frontier: {
    vfx_sfx: {
      description: 'primal frontier storm aura with spirit-animal echo trails',
    },
    additional_elements: {
      description: 'circle of ancient standing stones awakening with guardian runes',
    },
    facial_expression: {
      description: 'alpha guardian transcendence, storm-lit eyes, untamed sovereign focus',
    },
  },
  undead_legion: {
    vfx_sfx: {
      description: 'necropolis coronation mist with soul-crown fire and bone halo fragments',
    },
    additional_elements: {
      description: 'grave legion banners dissolving into soul-ash behind the shoulders',
    },
    facial_expression: {
      description: 'eternal lich-king poise, soul inferno eyes, deathless imperial calm',
    },
  },
  dark_arcane: {
    vfx_sfx: {
      description: 'forbidden apex ritual flame with rotating curse mandala geometry',
    },
    additional_elements: {
      description: 'shadow pantheon sigils orbiting in a summoning circle',
    },
    facial_expression: {
      description: 'archwarlock transcendence, void-lit eyes, terrifying controlled ecstasy',
    },
  },
  celestial_orders: {
    vfx_sfx: {
      description: 'seraphic ascension pillar with choir shockwave and feather nova',
    },
    additional_elements: {
      description: 'celestial choir halos stacking into a radiant crown of light',
    },
    facial_expression: {
      description: 'sanctified apotheosis, sun-core eyes, divine judgment serenity',
    },
  },
  elemental_cosmic: {
    vfx_sfx: {
      description: 'elemental singularity swirl with gravitational lens sparks',
    },
    additional_elements: {
      description: 'orbiting spell-planets and cosmic glyph ring behind the head',
    },
    facial_expression: {
      description: 'cosmic archmage transcendence, galaxy-core eyes, infinite calm',
    },
  },
  eastern_spirits: {
    vfx_sfx: {
      description: 'spirit realm ascension with fox-fire crown and floating ofuda nova',
    },
    additional_elements: {
      description: 'spirit procession silhouettes passing through shrine mist',
    },
    facial_expression: {
      description: 'yokai emperor poise, otherworldly lantern eyes, ancient playful menace',
    },
  },
  brutish_horde: {
    vfx_sfx: {
      description: 'warlord ascension embers with iron crown heat-shimmer',
    },
    additional_elements: {
      description: 'clan war banners and shattered coliseum stone rising in the smoke',
    },
    facial_expression: {
      description: 'horde king transcendence, ember-forged eyes, brutal triumphant dominance',
    },
  },
};

/**
 * Distributes 2160 print-run copies across variation tiers.
 * Target mix: UR 2%, SSR 4%, SR 30%, R remainder.
 */
export function printRunForVariation(gachaTier, tierCounts) {
  const urSlots = tierCounts.ur || 0;
  const ssrSlots = tierCounts.ssr || 0;
  const srSlots = tierCounts.sr || 0;
  const rSlots = tierCounts.r || 0;

  switch (gachaTier) {
    case 'ur':
      return urSlots > 0 ? Math.max(1, Math.round((CASE_TOTAL * 0.02) / urSlots)) : 1;
    case 'ssr':
      return ssrSlots > 0 ? Math.max(1, Math.round((CASE_TOTAL * 0.04) / ssrSlots)) : 1;
    case 'sr':
      return srSlots > 0 ? Math.max(1, Math.round((CASE_TOTAL * 0.3) / srSlots)) : 1;
    default:
      return rSlots > 0
        ? Math.max(1, Math.round((CASE_TOTAL * 0.64) / rSlots))
        : 1;
  }
}
