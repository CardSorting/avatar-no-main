import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildGachaArchetypeBasePrompt,
  buildGachaBaseNegativePrompt,
  buildGachaCategoryBasePrompt,
  categoryVariationToneForEdit,
  collectionBaseGenerationParams,
  COLLECTION_BASE_MODEL,
  COLLECTION_EDIT_MODEL,
  COLLECTION_PROMPT_REVISION,
  humanizeRecipeId,
  sentence,
} from './pfp-prompt-shared.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const recipesPath = path.join(rootDir, 'scripts/collection-recipes.json');

export const categoryAssignments = {
  mythic_beasts: [
    'pfp_dragon',
    'pfp_phoenix',
    'pfp_griffin',
    'pfp_chimera',
    'pfp_cyber_dragon',
    'pfp_thunder_roc',
    'pfp_venom_serpent',
    'pfp_frost_phoenix',
    'pfp_inferno_titan',
    'pfp_arcane_beast',
    'pfp_ancient_wyvern',
    'pfp_ember_dragon',
    'pfp_magma_beast',
    'pfp_golden_chimera',
    'pfp_divine_beast',
    'pfp_beast_titan_shifter',
    'pfp_cosmic_saiyan_prince',
    'pfp_storm_dragon_vessel',
    'pfp_eclipse_knight',
    'pfp_cosmic_hunter_prince',
    'pfp_spirit_beast_monarch',
    'pfp_titan_core_survivor',
    'pfp_dragon_fang_vanguard',
    'pfp_celestial_beast_rider',
    'pfp_dragon_vessel_emperor',
    'pfp_frog_suit_meteor_puncher',
    'pfp_sleeping_thunder_coward',
    'pfp_green_lightning_beast_boy',
    'pfp_heavenly_spear_monster_slayer',
    'pfp_shark_toothed_explosive_rival',
    'pfp_broken_drone_falconer',
    'pfp_rooftop_antenna_beast_tamer',
    'pfp_vhs_tracking_error_entity',
    'pfp_screenshot_memory_collector',
    'pfp_dead_pixel_curse_bearer',
    'pfp_car_alarm_banshee',
    'pfp_rooftop_hvac_exorcist',
    'pfp_plastic_halloween_mask_prince',
    'pfp_elevator_camera_watcher',
    'pfp_burned_out_retail_demigod',
    'pfp_torn_sleeve_battle_prodigy',
    'pfp_cherry_blossom_blade_dancer',
    'pfp_midnight_festival_mask_keeper',
    'pfp_mechanical_heart_transfer_hero',
    'pfp_scarlet_ink_curse_artist',
    'pfp_black_tea_demon_butler_prince',
    'pfp_black_umbrella_thunder_vessel',
    'pfp_moonlit_bridge_chain_fighter',
    'pfp_hollow_crown_academy_rebel',
    'pfp_seven_bells_apocalypse_child',
    'pfp_blue_flame_apartment_yokai',
    'pfp_last_eclipse_sword_vessel',
    'pfp_cherry_blossom_ghost_mechanic',
    'pfp_silver_tooth_fate_gambler',
    'pfp_white_rose_gravekeeper_idol',
    'pfp_crimson_static_idol_prince',
    'pfp_broken_mirror_yokai_prince',
    'pfp_black_tea_demon_host',
    'pfp_red_string_apocalypse_child',
    'pfp_phantom_arcade_coin_keeper',
    'pfp_blue_flame_sparrow_vessel',
    'pfp_glass_eyed_shrine_prince',
    'pfp_hollow_crown_flower_medium',
    'pfp_rainveil_ghostblade_emperor',
    'pfp_dusk_prayer_sword_vessel',
    'pfp_neon_koi_dragon_spirit',
    'pfp_scarlet_crane_curse_beast',
    'pfp_scarlet_scale_dragon_vessel',
    'pfp_storm_serpent_eclipse_vessel',
    'pfp_glass_antler_forest_beast',
    'pfp_sleepy_koi_cloud_dragon',
    'pfp_marshmallow_fang_tiger_cub',
    'pfp_pocket_dragon_noodle_beast',
    'pfp_tiny_antler_forest_prince',
    'pfp_mochi_tiger_alley_king',
    'pfp_mossfang_forest_drake',
    'pfp_velvetscale_pocket_dragon',
    'pfp_silvermane_griffon_kit',
    'pfp_ashcloud_baby_chimera',
    'pfp_willowfang_forest_wyrm',
    'pfp_the_static_faced_prince',
    'pfp_prince_of_the_broken_clocktower',
    'pfp_the_black_ribbon_duchess',
    'pfp_portrait_of_a_forgotten_prince',
    'pfp_the_marble_staircase_vampire',
    'pfp_the_fractured_picasso_prince',
    'pfp_portrait_of_a_broken_lichtenstein_hero',
    'pfp_portrait_of_a_brutalist_dream_prince',
    'pfp_the_neo_noir_modigliani_prince',
    'pfp_the_neo_expressionist_fox_spirit',
    'pfp_the_datamosh_cathedral_prince',
    'pfp_the_glitch_graffiti_vampire_prince',
    'pfp_the_cyber_pop_funeral_prince',
    'pfp_boy_with_a_cracked_ui_crown',
    'pfp_portrait_of_a_datastream_samurai',
    'pfp_the_oversaturated_cathedral_prince',
    'pfp_the_glitter_skinned_convenience_store_prince',
    'pfp_the_laser_bloom_vampire_prince',
    'pfp_the_hyperluxury_mourning_prince',
    'pfp_portrait_of_a_maximalist_dream_reaper',
    'pfp_portrait_of_a_chrome_eyed_burnout_prince',
    'pfp_the_burnout_prince_of_infinite_color_noise',
    'pfp_the_last_romantic_in_a_synthetic_world',
    'pfp_the_glitter_stained_child_of_the_end_times',
    'pfp_portrait_of_a_child_lost_in_the_signal',
    'pfp_the_cathedral_prince_of_perpetual_dissociation',
    'pfp_the_last_beautiful_boy_at_the_end_of_the_feed',
    'pfp_the_last_romantic_left_in_the_recommendation_engine',
    'pfp_the_hyperconsumer_prince_of_empty_desire',
    'pfp_portrait_of_a_child_consumed_by_aesthetic_noise',
  ],
  abyssal_depths: [
    'pfp_kraken',
    'pfp_leviathan',
    'pfp_hydra',
    'pfp_mermaid',
    'pfp_siren',
    'pfp_abyssal_serpent',
    'pfp_deep_sea_horror',
    'pfp_ocean_oracle',
    'pfp_sand_wraith',
    'pfp_storm_titan',
    'pfp_abyss_walker',
    'pfp_cosmic_serpent',
    'pfp_abyssal_knight',
    'pfp_coral_leviathan',
    'pfp_rune_serpent',
    'pfp_ice_chain_commander',
    'pfp_one_eyed_owl_hybrid',
    'pfp_hollow_eyed_wanderer',
    'pfp_infernal_devil_hunter',
    'pfp_soul_reaping_captain',
    'pfp_hollow_flame_king',
    'pfp_abyss_rune_monarch',
    'pfp_abyss_watcher_prince',
    'pfp_phantom_rail_traveler',
    'pfp_hollow_star_reaper',
    'pfp_desert_coffin_war_prodigy',
    'pfp_black_sun_pirate_surgeon',
    'pfp_hollow_bone_desert_king',
    'pfp_space_cowboy_jazz_drifter',
    'pfp_deadpan_mob_boss_tutor',
    'pfp_mall_food_court_oracle',
    'pfp_abandoned_forum_archivist',
    'pfp_last_user_online_prophet',
    'pfp_end_of_world_convenience_clerk',
    'pfp_server_rack_temple_guardian',
    'pfp_ice_machine_oracle',
    'pfp_coin_laundry_moon_cultist',
    'pfp_smoke_detector_oracle',
    'pfp_fast_food_napkin_prophet',
    'pfp_cigarette_break_time_wizard',
    'pfp_silent_train_platform_oracle',
    'pfp_black_ocean_school_idol',
    'pfp_rain_soaked_shrine_guardian',
    'pfp_hollow_bell_cathedral_singer',
    'pfp_sleepless_city_spirit_medium',
    'pfp_train_crossing_fate_weaver',
    'pfp_dead_phone_booth_summoner',
    'pfp_empty_aquarium_ocean_prophet',
    'pfp_graveyard_convenience_clerk',
    'pfp_drowning_cathedral_choir_boy',
    'pfp_ocean_hymn_cathedral_oracle',
    'pfp_drowning_city_prayer_maiden',
    'pfp_white_feather_train_medium',
    'pfp_broken_clocktower_exorcist',
    'pfp_snow_petal_curse_singer',
    'pfp_sleepless_aquarium_oracle',
    'pfp_drowning_bell_cathedral_singer',
    'pfp_last_train_spirit_medium',
    'pfp_crimson_tide_shrine_keeper',
    'pfp_hollow_choir_bell_ringer',
    'pfp_moonwater_blade_diviner',
    'pfp_sleepless_crosswalk_oracle',
    'pfp_drowning_starlight_cathedral_mage',
    'pfp_last_wish_umbrella_maiden',
    'pfp_scarlet_ribbon_fate_monk',
    'pfp_white_serpent_rain_oracle',
    'pfp_abyssal_deer_spirit_prince',
    'pfp_drowning_whale_cathedral_beast',
    'pfp_black_tidal_leviathan_child',
    'pfp_deep_sea_koi_emperor',
    'pfp_jellyfish_dream_bunny',
    'pfp_tiny_leviathan_pool_dragon',
    'pfp_umbrella_duck_rain_spirit',
    'pfp_sakura_koala_spirit',
    'pfp_moonpaw_snow_leopard',
    'pfp_tiny_tide_leviathan',
    'pfp_manafin_river_serpent',
    'pfp_softscale_cave_basilisk',
    'pfp_shimmertail_arcane_otter',
    'pfp_dreamcurl_sheep_enchanter',
    'pfp_cathedral_window_dreamer',
    'pfp_the_last_lantern_keeper',
    'pfp_the_alleyway_cathedral_singer',
    'pfp_boy_beneath_the_cathedral_flood',
    'pfp_portrait_of_the_hollow_choir',
    'pfp_bacon_s_screaming_choir_boy',
    'pfp_the_futurist_cathedral_singer',
    'pfp_portrait_of_a_basquiat_cathedral_child',
    'pfp_portrait_of_a_drowning_surrealist',
    'pfp_the_fluorescent_cathedral_oracle',
    'pfp_the_jpeg_fragment_choir_singer',
    'pfp_boy_beneath_the_pixel_rain',
    'pfp_the_static_cathedral_choir_boy',
    'pfp_the_pixel_bloom_cathedral_saint',
    'pfp_the_rgb_ghost_beneath_fluorescent_rain',
    'pfp_girl_drowning_in_candy_colored_light',
    'pfp_the_bubblegum_apocalypse_choir_boy',
    'pfp_the_neon_lace_cathedral_singer',
    'pfp_portrait_of_a_dreamcore_cathedral_child',
    'pfp_the_plastic_jewel_ghost_singer',
    'pfp_girl_crying_in_led_cathedral_light',
    'pfp_the_cathedral_choir_singer_with_a_panic_disorder',
    'pfp_the_glitter_funeral_cathedral_oracle',
    'pfp_portrait_of_a_cathedral_ghost_raised_online',
    'pfp_boy_sitting_alone_beneath_infinite_neon_heaven',
    'pfp_boy_drowning_in_artificial_blue_light_and_nostalgia',
    'pfp_boy_beneath_the_cathedral_of_infinite_notifications',
    'pfp_the_chrome_cathedral_mourner_of_modernity',
    'pfp_the_last_cathedral_singer_of_the_internet_age',
    'pfp_boy_sitting_alone_in_the_glow_of_the_final_screen',
  ],
  fae_sylvan: [
    'pfp_elf',
    'pfp_dark_elf',
    'pfp_fairy',
    'pfp_pixie',
    'pfp_dryad',
    'pfp_ancient_treant',
    'pfp_spirit_deer',
    'pfp_mystic_owl',
    'pfp_wisp_wanderer',
    'pfp_dream_eater',
    'pfp_thorn_beast',
    'pfp_forest_witch',
    'pfp_arcane_raven',
    'pfp_spirit_crow',
    'pfp_dream_sorcerer',
    'pfp_orange_fox_vessel',
    'pfp_spirit_fox_samurai',
    'pfp_demon_fox_shrine_maiden',
    'pfp_divine_tree_sage',
    'pfp_celestial_sailor_guardian',
    'pfp_dream_world_navigator',
    'pfp_white_wolf_clan_heir',
    'pfp_scarlet_moon_empress',
    'pfp_crystal_eyed_oracle',
    'pfp_black_lotus_assassin',
    'pfp_golden_string_puppet_master',
    'pfp_hyperactive_spirit_medium',
    'pfp_melancholy_alien_schoolgirl',
    'pfp_fox_mask_shrine_messenger',
    'pfp_gambling_addict_academy_queen',
    'pfp_flash_animation_trickster',
    'pfp_air_conditioner_spirit_medium',
    'pfp_bootleg_plushie_familiar_keeper',
    'pfp_lava_lamp_oracle',
    'pfp_apartment_complex_cryptid',
    'pfp_hotel_carpet_pattern_entity',
    'pfp_self_checkout_machine_familiar',
    'pfp_dead_mall_fountain_spirit',
    'pfp_apartment_ceiling_stare_entity',
    'pfp_expired_coupon_trickster',
    'pfp_static_eyed_cat_spirit_host',
    'pfp_forgotten_shrine_fox_vessel',
    'pfp_last_summer_firefly_medium',
    'pfp_dream_eating_library_witch',
    'pfp_snowfall_lantern_spirit',
    'pfp_goldfish_festival_dream_witch',
    'pfp_cat_eyed_street_shrine_maiden',
    'pfp_red_ribbon_yokai_princess',
    'pfp_koi_pond_spirit_whisperer',
    'pfp_origami_spirit_contract_mage',
    'pfp_crimson_sparrow_spirit_vessel',
    'pfp_goldfish_dream_festival_oracle',
    'pfp_cat_shrine_moon_archer',
    'pfp_candlelight_spirit_librarian',
    'pfp_black_silk_fox_bride',
    'pfp_gold_thread_fox_vessel',
    'pfp_ash_blossom_ghost_idol',
    'pfp_last_summer_memory_vessel',
    'pfp_cathedral_window_dream_witch',
    'pfp_storm_drain_spirit_listener',
    'pfp_white_camellia_spirit_host',
    'pfp_goldfish_lantern_soul_keeper',
    'pfp_rain_prayer_fox_bride',
    'pfp_firefly_path_gravekeeper_prince',
    'pfp_antique_mirror_fox_spirit',
    'pfp_crimson_antler_forest_yokai',
    'pfp_lantern_moth_dream_eater',
    'pfp_firefly_swarm_spirit_host',
    'pfp_red_moon_deer_yokai',
    'pfp_crimson_moth_curse_witch',
    'pfp_mochi_fox_spirit',
    'pfp_strawberry_horn_forest_deer',
    'pfp_cottonwing_moth_fairy',
    'pfp_dandelion_deer_spirit',
    'pfp_cherry_blossom_otter_witch',
    'pfp_crystal_antler_faunling',
    'pfp_cloverhoof_meadow_satyr',
    'pfp_runeblossom_deer_spirit',
    'pfp_moonpetal_fairy_dragon',
    'pfp_bloomfang_fey_hyena',
    'pfp_child_of_the_last_summer',
    'pfp_girl_watching_the_end_of_summer',
    'pfp_girl_with_moth_wings_and_bruises',
    'pfp_the_silver_eyed_dreamkeeper',
    'pfp_portrait_of_the_moon_listener',
    'pfp_girl_painted_in_rothko_silence',
    'pfp_the_klimt_gold_vein_dreamer',
    'pfp_girl_beneath_a_cy_twombly_sky',
    'pfp_girl_framed_in_brutalist_sunlight',
    'pfp_girl_painted_in_static_and_gold',
    'pfp_girl_rendered_in_vhs_bloom',
    'pfp_girl_beneath_the_infinite_scroll_sky',
    'pfp_girl_holding_a_static_bloom_rose',
    'pfp_girl_rendered_in_television_snow',
    'pfp_girl_beneath_the_last_signal_tower',
    'pfp_girl_with_a_thousand_led_tears',
    'pfp_girl_beneath_the_laser_garden_sky',
    'pfp_the_oversensory_flower_saint',
    'pfp_girl_wrapped_in_infinite_color_noise',
    'pfp_girl_framed_in_infinite_neon_petals',
    'pfp_portrait_of_a_boy_who_forgot_summer',
    'pfp_girl_standing_under_infinite_advertisement_screens',
    'pfp_girl_beneath_the_flickering_pharmacy_lights',
    'pfp_portrait_of_a_boy_frozen_in_digital_summer',
    'pfp_girl_with_a_heart_full_of_television_snow',
    'pfp_girl_rendered_in_artificial_sunsets_and_memory_loss',
    'pfp_girl_frozen_between_memory_and_performance',
    'pfp_portrait_of_a_girl_who_forgot_what_silence_felt_like',
    'pfp_girl_floating_through_an_oversaturated_memory_collapse',
    'pfp_girl_looking_beautiful_at_the_end_of_the_world',
  ],
  wild_frontier: [
    'pfp_forest_guardian',
    'pfp_centaur',
    'pfp_satyr',
    'pfp_harpy',
    'pfp_spirit_wolf',
    'pfp_night_stalker',
    'pfp_moonfang_wolf',
    'pfp_dread_pirate',
    'pfp_shadow_beast',
    'pfp_stormcaller',
    'pfp_dusk_ranger',
    'pfp_phantom_rider',
    'pfp_storm_wolf',
    'pfp_void_hunter',
    'pfp_moonblade_assassin',
    'pfp_straw_hat_dreamer',
    'pfp_pirate_emperor_candidate',
    'pfp_scarlet_sharingan_wanderer',
    'pfp_time_leaping_gang_leader',
    'pfp_blue_lock_striker',
    'pfp_neon_eyed_relic_hunter',
    'pfp_ashen_blade_wanderer',
    'pfp_thunder_fang_mercenary',
    'pfp_arcane_gunner_rebel',
    'pfp_void_signal_hunter',
    'pfp_cigarette_smoking_time_freelancer',
    'pfp_red_helmet_bike_gang_psychic',
    'pfp_red_scarf_apocalypse_survivor',
    'pfp_gunblade_witch_hunter',
    'pfp_half_demon_pearl_wanderer',
    'pfp_infinite_loading_screen_wanderer',
    'pfp_parking_lot_drift_samurai',
    'pfp_burnout_timeline_survivor',
    'pfp_rotten_billboard_prophet',
    'pfp_urban_legend_speedrunner',
    'pfp_fluorescent_hallway_wanderer',
    'pfp_lost_usb_artifact_hunter',
    'pfp_burnout_timeline_archaeologist',
    'pfp_empty_parking_lot_duelist',
    'pfp_doomscrolling_sleepwalker',
    'pfp_crimson_rain_umbrella_duelist',
    'pfp_red_string_fate_assassin',
    'pfp_empty_classroom_spirit_hunter',
    'pfp_silver_fang_bicycle_courier',
    'pfp_sunflower_field_apocalypse_child',
    'pfp_neon_raincoat_spirit_hunter',
    'pfp_white_fox_mask_delinquent',
    'pfp_sleepwalking_blade_prodigy',
    'pfp_sleepless_neon_alley_healer',
    'pfp_sunflower_blade_wanderer',
    'pfp_dusk_alley_chain_exorcist',
    'pfp_lantern_smoke_alley_wanderer',
    'pfp_black_tide_umbrella_duelist',
    'pfp_neon_crosswalk_spirit_tamer',
    'pfp_moonlit_convenience_store_guardian',
    'pfp_black_rain_shrine_drifter',
    'pfp_white_fang_umbrella_duelist',
    'pfp_rainwater_halo_spirit_hunter',
    'pfp_windchime_cemetery_wanderer',
    'pfp_hollow_lantern_alley_guardian',
    'pfp_black_kite_rooftop_wanderer',
    'pfp_torn_scarf_alley_exorcist',
    'pfp_ashen_tattoo_memory_hunter',
    'pfp_black_rose_bicycle_messenger',
    'pfp_broken_halo_signal_wanderer',
    'pfp_moonfang_alley_werewolf',
    'pfp_neon_gecko_spell_thief',
    'pfp_raincloak_raven_wanderer',
    'pfp_black_rabbit_moon_hunter',
    'pfp_abyss_fox_cathedral_wanderer',
    'pfp_moonberry_bunny_yokai',
    'pfp_raincoat_frog_spirit',
    'pfp_frostberry_fox_wanderer',
    'pfp_mint_chocolate_crow_spirit',
    'pfp_cloudtail_wolf_familiar',
    'pfp_hollowtail_dungeon_ferret',
    'pfp_tinyfang_dire_wolf_cub',
    'pfp_thornpaw_briar_lynx',
    'pfp_thornwhisker_alley_kobold',
    'pfp_silverfang_moon_coyote',
    'pfp_the_girl_beneath_neon_rain',
    'pfp_the_umbrella_boy_of_midnight',
    'pfp_girl_beneath_the_signal_tower',
    'pfp_the_neon_chapel_wanderer',
    'pfp_portrait_of_the_moonlit_wanderer',
    'pfp_the_basquiat_crowned_runaway',
    'pfp_portrait_of_a_neon_hopper_drifter',
    'pfp_the_keith_haring_alley_saint',
    'pfp_the_caravaggio_lighting_delinquent',
    'pfp_portrait_of_a_modern_myth_wanderer',
    'pfp_portrait_of_a_holographic_delinquent',
    'pfp_the_pop_art_cathedral_runaway',
    'pfp_the_rgb_split_wanderer',
    'pfp_the_hologram_alley_mourner',
    'pfp_the_internet_relic_wanderer',
    'pfp_the_maximalist_shrine_runaway',
    'pfp_portrait_of_a_prism_eyed_delinquent',
    'pfp_the_plastic_heaven_runaway',
    'pfp_the_iridescent_alley_saint',
    'pfp_the_chromatic_silk_wanderer',
    'pfp_the_last_beautiful_thing_in_a_food_court',
    'pfp_the_dreamcore_prophet_of_empty_malls',
    'pfp_the_crystal_covered_grief_wanderer',
    'pfp_boy_beneath_the_last_operating_streetlight',
    'pfp_the_oversaturated_prophet_of_nostalgia',
    'pfp_the_last_human_expression_beneath_corporate_neon',
    'pfp_boy_smiling_like_a_screenshot_from_2014',
    'pfp_girl_wearing_chrome_wings_in_a_dead_mall',
    'pfp_the_infinite_feed_wanderer_beneath_pink_neon_heaven',
    'pfp_portrait_of_a_boy_framed_by_endless_digital_rain',
  ],
  undead_legion: [
    'pfp_vampire',
    'pfp_werewolf',
    'pfp_lich',
    'pfp_skeleton_king',
    'pfp_reaper',
    'pfp_void_reaper',
    'pfp_bone_dragon',
    'pfp_plague_doctor',
    'pfp_ice_revenant',
    'pfp_hollow_king',
    'pfp_spectral_knight',
    'pfp_soul_harvester',
    'pfp_gravekeeper',
    'pfp_plague_revenant',
    'pfp_bone_collector',
    'pfp_masked_ghoul',
    'pfp_hollow_mask_duelist',
    'pfp_death_notebook_strategist',
    'pfp_rune_eyed_vampire',
    'pfp_cursed_finger_host',
    'pfp_spirit_chain_executioner',
    'pfp_crimson_aura_rival',
    'pfp_soul_resonance_fighter',
    'pfp_frost_crown_tyrant',
    'pfp_moonlight_curse_maiden',
    'pfp_cursed_smile_executioner',
    'pfp_emotionless_doll_letter_writer',
    'pfp_eyepatch_nurse_ghoul',
    'pfp_vampire_pillar_awakener',
    'pfp_thousand_year_sleeping_demon',
    'pfp_forgotten_mmo_raid_ghost',
    'pfp_bios_screen_necromancer',
    'pfp_dead_mmo_economy_merchant',
    'pfp_infinite_scroll_vampire',
    'pfp_midnight_bus_terminal_reaper',
    'pfp_forgotten_password_revenant',
    'pfp_infinite_draft_folder_ghost',
    'pfp_overdue_library_book_vampire',
    'pfp_forgotten_birthday_phantom',
    'pfp_dead_battery_poltergeist',
    'pfp_neon_cemetery_shrine_maiden',
    'pfp_ash_blossom_phantom_girl',
    'pfp_frostbite_violin_reaper',
    'pfp_velvet_coffin_vampire_heiress',
    'pfp_ghost_train_ticket_collector',
    'pfp_lavender_coffin_vampire_idol',
    'pfp_hollow_prayer_bead_wanderer',
    'pfp_antique_camera_ghost_collector',
    'pfp_marble_staircase_vampire_prince',
    'pfp_last_train_home_reaper',
    'pfp_hollow_violin_cathedral_girl',
    'pfp_velvet_coffin_moon_singer',
    'pfp_frostbite_piano_phantom',
    'pfp_glass_eyed_dream_reaper',
    'pfp_hollow_staircase_vampire_noble',
    'pfp_midnight_bicycle_phantom',
    'pfp_sunset_violin_reaper_girl',
    'pfp_velvet_ash_vampire_heiress',
    'pfp_glass_coffin_ice_vampire',
    'pfp_crimson_moon_love_executioner',
    'pfp_hollow_eyed_festival_king',
    'pfp_forgotten_bell_tower_medium',
    'pfp_velvet_mask_yokai_heir',
    'pfp_hollow_prayer_idol_reaper',
    'pfp_moonlit_coffin_violinist',
    'pfp_moonlit_rabbit_reaper',
    'pfp_static_eyed_bat_vampire',
    'pfp_hollow_antler_cemetery_guardian',
    'pfp_hollow_whale_song_medium',
    'pfp_glasswing_butterfly_phantom',
    'pfp_tiny_fang_alley_bat',
    'pfp_blueberry_ghost_cat',
    'pfp_bubblegum_vampire_bat',
    'pfp_cloudy_sheep_dream_eater',
    'pfp_sleepy_bat_shrine_boy',
    'pfp_duskwing_batling_rogue',
    'pfp_hollowhorn_crypt_deer',
    'pfp_rosefang_vampire_bunny',
    'pfp_gloomberry_swamp_cat',
    'pfp_runeclaw_panther_cub',
    'pfp_the_velvet_eyed_mourner',
    'pfp_ghost_girl_in_apartment_404',
    'pfp_the_black_tea_vampire',
    'pfp_the_train_station_reaper',
    'pfp_the_ghost_pianist_of_winter',
    'pfp_the_egon_schiele_ghost_lover',
    'pfp_the_velvet_modigliani_vampire',
    'pfp_the_murakami_flower_eyed_mourner',
    'pfp_the_oil_stained_atelier_ghost',
    'pfp_the_hopper_apartment_vampire',
    'pfp_the_vaporwave_mourner_in_pink_static',
    'pfp_portrait_of_a_melted_lcd_vampire',
    'pfp_portrait_of_a_y2k_cathedral_ghost',
    'pfp_portrait_of_a_hypercolor_vampire',
    'pfp_portrait_of_a_vhs_ghost_in_silk',
    'pfp_the_hypercolor_mourning_angel',
    'pfp_portrait_of_a_mirrorball_vampire',
    'pfp_the_rhinestone_cathedral_ghost',
    'pfp_portrait_of_a_saturated_dream_vampire',
    'pfp_portrait_of_a_hyperlight_mourner',
    'pfp_the_fluorescent_ghost_of_suburban_loneliness',
    'pfp_portrait_of_a_doomscroll_vampire',
    'pfp_the_emotional_support_vampire_of_apartment_404',
    'pfp_portrait_of_a_velvet_eyed_existentialist',
    'pfp_the_hyperpop_mourner_of_endless_nights',
    'pfp_the_oversaturated_ghost_of_a_forgotten_timeline',
    'pfp_the_fluorescent_mourner_beneath_led_heaven',
    'pfp_portrait_of_a_digital_vampire_begging_to_feel_real',
    'pfp_portrait_of_a_boy_dissolving_into_television_snow',
    'pfp_the_velvet_ghost_of_disposable_culture',
  ],
  dark_arcane: [
    'pfp_demon',
    'pfp_necromancer',
    'pfp_warlock',
    'pfp_witch',
    'pfp_shadow_assassin',
    'pfp_blood_knight',
    'pfp_rune_mage',
    'pfp_arcane_scholar',
    'pfp_chaos_sorcerer',
    'pfp_cursed_puppet',
    'pfp_frost_witch',
    'pfp_blood_alchemist',
    'pfp_doom_prophet',
    'pfp_chaos_knight',
    'pfp_hollow_mage',
    'pfp_blindfolded_void_sorcerer',
    'pfp_black_winged_anti_mage',
    'pfp_alchemy_prodigy',
    'pfp_crimson_curse_king',
    'pfp_phantom_troupe_trickster',
    'pfp_black_coat_esper',
    'pfp_demon_blood_vanguard',
    'pfp_shadow_curse_vessel',
    'pfp_blood_pact_sorcerer',
    'pfp_chaos_seal_guardian',
    'pfp_artificial_human_with_god_complex',
    'pfp_void_cloaked_school_gambler',
    'pfp_flame_eyed_tsundere_mage',
    'pfp_smile_hiding_curse_vessel',
    'pfp_blue_flame_mafia_heir',
    'pfp_cyber_relic_pawnshop_wizard',
    'pfp_energy_drink_blood_mage',
    'pfp_office_cubicle_cult_leader',
    'pfp_spam_email_warlock',
    'pfp_napkin_sketch_inventor_mage',
    'pfp_captcha_failure_homunculus',
    'pfp_public_access_channel_sorcerer',
    'pfp_browser_history_executioner',
    'pfp_tax_return_chaos_mage',
    'pfp_haunted_group_chat_moderator',
    'pfp_white_lily_curse_bearer',
    'pfp_black_card_debt_exorcist',
    'pfp_clocktower_grimoire_witch',
    'pfp_golden_thread_curse_weaver',
    'pfp_crimson_envelope_love_curse',
    'pfp_vinyl_record_memory_sorcerer',
    'pfp_crimson_chalkboard_curse_girl',
    'pfp_apartment_404_curse_keeper',
    'pfp_scarlet_thread_fate_sniper',
    'pfp_storm_window_curse_medium',
    'pfp_black_snowfall_curse_prince',
    'pfp_paper_crane_curse_heir',
    'pfp_burned_photograph_love_curse',
    'pfp_firework_ash_curse_child',
    'pfp_antique_doll_blood_alchemist',
    'pfp_glass_petal_curse_maiden',
    'pfp_empty_classroom_curse_host',
    'pfp_firefly_tattoo_curse_bearer',
    'pfp_seven_lives_curse_cat',
    'pfp_hollow_smile_festival_witch',
    'pfp_static_bloom_curse_princess',
    'pfp_crimson_thread_dream_eater',
    'pfp_black_petal_curse_swordswoman',
    'pfp_neon_fog_curse_composer',
    'pfp_seven_petal_curse_child',
    'pfp_black_feather_crow_demon',
    'pfp_ashfang_cat_demon',
    'pfp_ashen_wolf_curse_bearer',
    'pfp_blue_crow_memory_eater',
    'pfp_neon_hyena_trickster_demon',
    'pfp_pudding_cat_curse_mage',
    'pfp_bubble_tea_axolotl_witch',
    'pfp_firefly_cat_witch',
    'pfp_jellybean_snake_yokai',
    'pfp_tiny_oni_cat_familiar',
    'pfp_candlepaw_mimic_cat',
    'pfp_duskmire_frog_warlock',
    'pfp_cinderpaw_hellhound_pup',
    'pfp_spellbrew_raccoon_alchemist',
    'pfp_sugar_rune_slime',
    'pfp_portrait_of_a_flooded_memory',
    'pfp_portrait_of_the_ash_blossom_witch',
    'pfp_girl_with_a_violet_curse',
    'pfp_portrait_of_the_dream_eating_idol',
    'pfp_the_flower_eyed_exorcist',
    'pfp_portrait_of_a_deconstructed_idol',
    'pfp_portrait_of_a_postmodern_shrine_witch',
    'pfp_portrait_of_a_glitch_expressionist',
    'pfp_portrait_of_a_warped_pop_idol',
    'pfp_the_gallery_district_dream_eater',
    'pfp_the_soft_error_dreamwalker',
    'pfp_the_hyperpop_exorcist_in_chrome_blue',
    'pfp_the_chrome_lipped_signal_witch',
    'pfp_portrait_of_a_corrupted_fashion_idol',
    'pfp_portrait_of_a_saturated_dream_entity',
    'pfp_portrait_of_a_velvet_hyperpop_witch',
    'pfp_the_swarovski_halo_exorcist',
    'pfp_the_glitter_vein_dreamwalker',
    'pfp_portrait_of_a_velvet_static_idol',
    'pfp_the_crystal_glitter_shrine_witch',
    'pfp_portrait_of_a_saint_raised_by_algorithms',
    'pfp_portrait_of_a_boy_drowning_in_notifications',
    'pfp_portrait_of_a_girl_who_dreams_in_advertisements',
    'pfp_the_chrome_lipped_mourner_of_late_capitalism',
    'pfp_portrait_of_a_hyperreal_loneliness_idol',
    'pfp_portrait_of_a_boy_raised_by_autoplay_algorithms',
    'pfp_portrait_of_a_saint_addicted_to_doomscrolling',
    'pfp_portrait_of_a_girl_who_speaks_in_advertisements',
    'pfp_the_oversensory_idol_of_infinite_consumption',
    'pfp_portrait_of_a_burnout_idol_smiling_in_4k',
  ],
  celestial_orders: [
    'pfp_angel',
    'pfp_fallen_angel',
    'pfp_seraphim',
    'pfp_paladin',
    'pfp_celestial_knight',
    'pfp_sun_priest',
    'pfp_iron_valkyrie',
    'pfp_astral_knight',
    'pfp_rune_guardian',
    'pfp_divine_sentinel',
    'pfp_crystal_seraph',
    'pfp_silver_valkyrie',
    'pfp_celestial_lion',
    'pfp_eternal_guardian',
    'pfp_cosmic_warden',
    'pfp_moonlit_hashira',
    'pfp_heavenly_restriction_fighter',
    'pfp_black_cloak_exorcist',
    'pfp_sun_breathing_warrior',
    'pfp_flame_alchemist_general',
    'pfp_solar_fist_champion',
    'pfp_divine_card_summoner',
    'pfp_starfall_blade_saint',
    'pfp_golden_halo_berserker',
    'pfp_sunfire_exorcist',
    'pfp_cosmic_spear_hero_king',
    'pfp_twin_tailed_lightning_idol',
    'pfp_demon_mask_festival_prince',
    'pfp_crowned_ice_tyrant_emperor',
    'pfp_broken_sword_hero_replica',
    'pfp_sleep_deprived_vending_machine_saint',
    'pfp_static_choir_cathedral_monk',
    'pfp_wifi_signal_exorcist',
    'pfp_low_battery_angel',
    'pfp_three_a_m_gas_station_knight',
    'pfp_microwave_halo_prophet',
    'pfp_half_alive_call_center_saint',
    'pfp_dollar_store_archangel',
    'pfp_anti_social_club_paladin',
    'pfp_broken_shopping_cart_knight',
    'pfp_broken_halo_transfer_student',
    'pfp_glass_wing_rooftop_angel',
    'pfp_storm_signal_katana_saint',
    'pfp_divine_karaoke_room_idol',
    'pfp_eclipse_eyed_school_guardian',
    'pfp_midnight_shrine_bell_exorcist',
    'pfp_broken_wing_honor_student',
    'pfp_rain_prayer_sword_saint',
    'pfp_white_noise_dream_idol',
    'pfp_broken_cassette_memory_angel',
    'pfp_sleepless_station_platform_saint',
    'pfp_broken_halo_night_cyclist',
    'pfp_midnight_choir_bell_keeper',
    'pfp_neon_fog_alley_saint',
    'pfp_last_summer_shrine_guardian',
    'pfp_frost_lantern_graveyard_saint',
    'pfp_white_rose_blade_saint',
    'pfp_broken_halo_transfer_hero',
    'pfp_dusk_signal_sword_emperor',
    'pfp_thunder_kissed_shrine_boy',
    'pfp_neon_halo_delinquent_saint',
    'pfp_broken_wing_shrine_guardian',
    'pfp_last_candle_dream_saint',
    'pfp_blue_moon_alley_singer',
    'pfp_crimson_cathedral_bell_keeper',
    'pfp_cathedral_snake_exorcist',
    'pfp_shadow_pelt_tiger_saint',
    'pfp_silverfang_shrine_guardian',
    'pfp_white_spider_silk_oracle',
    'pfp_snow_leopard_spirit_monk',
    'pfp_cherry_bell_fox_prince',
    'pfp_soft_fang_shark_idol',
    'pfp_peach_soda_axolotl_saint',
    'pfp_mooncake_rabbit_oracle',
    'pfp_galaxy_bunny_moon_saint',
    'pfp_bloomshell_turtle_druid',
    'pfp_mothwing_candle_oracle',
    'pfp_starfall_jackalope_sorcerer',
    'pfp_golden_acorn_hedge_mage',
    'pfp_glowmane_unicorn_cub',
    'pfp_boy_with_a_cracked_halo',
    'pfp_cigarette_angel_in_blue_light',
    'pfp_portrait_of_a_sleepless_saint',
    'pfp_boy_with_glass_wings',
    'pfp_portrait_of_a_burned_angel',
    'pfp_the_warhol_neon_saint',
    'pfp_the_surrealist_convenience_store_angel',
    'pfp_the_basquiat_halo_boxer',
    'pfp_portrait_of_a_digital_fresco_saint',
    'pfp_portrait_of_an_urban_byzantine_angel',
    'pfp_girl_with_a_corrupted_neon_halo',
    'pfp_portrait_of_a_glitched_idol_saint',
    'pfp_the_pixel_smeared_convenience_store_angel',
    'pfp_the_buffering_saint_of_midnight',
    'pfp_portrait_of_a_broken_render_angel',
    'pfp_portrait_of_a_chrome_eyed_pop_saint',
    'pfp_the_candy_plastic_halo_saint',
    'pfp_the_chrome_cherub_of_midnight',
    'pfp_girl_wearing_a_broken_disco_halo',
    'pfp_the_opalescent_fever_angel',
    'pfp_the_dissociating_angel_beneath_neon_ads',
    'pfp_the_oversaturated_saint_of_emotional_exhaustion',
    'pfp_the_convenience_store_angel_at_3_a_m',
    'pfp_the_neon_saint_of_emotional_buffering',
    'pfp_the_oversensory_angel_of_modern_isolation',
    'pfp_the_angel_of_infinite_open_tabs',
    'pfp_the_glitter_drenched_saint_of_emotional_lag',
    'pfp_the_mirrorball_angel_of_late_night_isolation',
    'pfp_the_glitter_stained_angel_of_hyperreality',
    'pfp_the_doomscroll_angel_beneath_infinite_screens',
  ],
  elemental_cosmic: [
    'pfp_ice_mage',
    'pfp_fire_mage',
    'pfp_void_walker',
    'pfp_moon_priestess',
    'pfp_cosmic_entity',
    'pfp_frost_giant',
    'pfp_starborn_traveler',
    'pfp_flame_spirit',
    'pfp_time_weaver',
    'pfp_ether_drake',
    'pfp_star_weaver',
    'pfp_frost_drake',
    'pfp_astral_phantom',
    'pfp_ether_spirit',
    'pfp_skybreaker_titan',
    'pfp_dragon_ball_wanderer',
    'pfp_gravity_manipulator',
    'pfp_infinity_eyed_mystic',
    'pfp_mecha_synchron_pilot',
    'pfp_lightning_guild_mage',
    'pfp_gravity_warp_raider',
    'pfp_cosmic_mecha_ace',
    'pfp_eclipse_flame_warrior',
    'pfp_night_pulse_sorcerer',
    'pfp_astral_blade_wanderer',
    'pfp_candy_loving_gravity_esper',
    'pfp_guitar_wielding_space_detective',
    'pfp_white_hair_limitless_menace',
    'pfp_gravity_defying_witch_courier',
    'pfp_orbital_laser_academy_princess',
    'pfp_error_message_dreamwalker',
    'pfp_unpatched_reality_hacker',
    'pfp_browser_tab_dimension_hopper',
    'pfp_thunderstorm_internet_pilgrim',
    'pfp_cracked_smartphone_diviner',
    'pfp_night_shift_data_priest',
    'pfp_plastic_bag_storm_summoner',
    'pfp_air_fryer_fire_summoner',
    'pfp_weather_alert_siren_witch',
    'pfp_24_hour_pharmacy_time_traveler',
    'pfp_thunderstorm_alley_esper',
    'pfp_seven_day_coma_dreamwalker',
    'pfp_dead_star_astronomy_club_mage',
    'pfp_neon_prayer_room_hacker',
    'pfp_last_wish_meteor_summoner',
    'pfp_fire_escape_moon_oracle',
    'pfp_rooftop_astronomy_club_esper',
    'pfp_blue_hour_time_freeze_witch',
    'pfp_forgotten_summer_fire_mage',
    'pfp_glass_coffin_ice_empress',
    'pfp_static_prayer_room_esper',
    'pfp_rooftop_cigarette_rain_mage',
    'pfp_empty_poolside_time_traveler',
    'pfp_sunset_rooftop_signal_witch',
    'pfp_rainwater_reflection_sorcerer',
    'pfp_paper_moon_fate_weaver',
    'pfp_blue_hour_chain_fighter',
    'pfp_apartment_rooftop_star_mage',
    'pfp_snowfall_prayer_oracle',
    'pfp_cherry_smoke_dreamwalker',
    'pfp_empty_observatory_time_witch',
    'pfp_crimson_snowfall_spirit_archer',
    'pfp_white_noise_love_prophet',
    'pfp_thunderstorm_window_spellblade',
    'pfp_snowbound_lantern_witch',
    'pfp_frostbite_foxfire_beast',
    'pfp_frostfang_snow_owl_mage',
    'pfp_moon_jellyfish_dream_oracle',
    'pfp_thunderfin_shark_ronin',
    'pfp_storm_crow_apocalypse_herald',
    'pfp_starry_eyed_owl_familiar',
    'pfp_honey_bee_spellcaster',
    'pfp_lantern_bunny_dreamwalker',
    'pfp_vanilla_cream_alpaca_mage',
    'pfp_starlight_hamster_mage',
    'pfp_starlight_toad_mage',
    'pfp_mistveil_owl_familiar',
    'pfp_honeyfire_salamander_sprite',
    'pfp_frostbell_arctic_nekomancer',
    'pfp_rainbell_slime_familiar',
    'pfp_girl_holding_a_dead_star',
    'pfp_portrait_of_a_silent_apocalypse',
    'pfp_boy_carrying_a_drowning_sun',
    'pfp_saint_of_the_empty_train',
    'pfp_portrait_of_a_rain_drenched_saint',
    'pfp_portrait_of_a_pollock_insomniac',
    'pfp_the_joan_mitchell_storm_child',
    'pfp_girl_holding_a_richter_blur',
    'pfp_girl_with_a_kandinsky_mindstorm',
    'pfp_the_chrome_rothko_pilgrim',
    'pfp_portrait_of_a_compression_artifact_dreamer',
    'pfp_the_chrome_popstar_apocalypse_child',
    'pfp_the_fluorescent_doomscroll_saint',
    'pfp_the_neon_saint_of_oversaturation',
    'pfp_girl_with_a_buffer_wheel_halo',
    'pfp_the_fluorescent_fever_dreamer',
    'pfp_boy_wrapped_in_neon_confetti_static',
    'pfp_boy_holding_a_melting_disco_sun',
    'pfp_boy_beneath_the_oversaturated_moon',
    'pfp_portrait_of_a_strobe_light_saint',
    'pfp_girl_wearing_headphones_during_the_apocalypse',
    'pfp_the_glitter_halo_insomniac',
    'pfp_boy_carrying_artificial_sunlight_in_his_chest',
    'pfp_the_neon_angel_of_perpetual_overstimulation',
    'pfp_the_corecore_saint_of_endless_memory',
    'pfp_portrait_of_a_child_watching_the_world_buffer_forever',
    'pfp_the_corecore_saint_of_emotional_fragmentation',
    'pfp_boy_wearing_luxury_fashion_during_the_apocalypse',
    'pfp_the_strobe_light_saint_of_psychological_overload',
    'pfp_the_artificial_angel_of_emotional_overstimulation',
  ],
  eastern_spirits: [
    'pfp_kitsune',
    'pfp_oni',
    'pfp_yokai',
    'pfp_djinn',
    'pfp_banshee',
    'pfp_ghost_samurai',
    'pfp_celestial_fox',
    'pfp_lunar_beast',
    'pfp_ember_witch',
    'pfp_black_knight',
    'pfp_runebound_monk',
    'pfp_shadow_monk',
    'pfp_spirit_samurai',
    'pfp_shadow_fox',
    'pfp_crimson_oni',
    'pfp_crimson_flame_swordsman',
    'pfp_thunder_breathing_slayer',
    'pfp_shadow_hokage',
    'pfp_demon_marked_ronin',
    'pfp_puppet_thread_assassin',
    'pfp_phantom_blade_butler',
    'pfp_frostfang_duelist',
    'pfp_spirit_blade_ronin',
    'pfp_storm_rune_samurai',
    'pfp_crimson_thread_puppeteer',
    'pfp_silent_rain_katana_drifter',
    'pfp_immortal_highway_swordsman',
    'pfp_shadow_possession_strategist',
    'pfp_mechanical_samurai_oil_ronin',
    'pfp_blind_musician_swordmaster',
    'pfp_y2k_apocalypse_shrine_kid',
    'pfp_cassette_futurism_ronin',
    'pfp_noise_canceling_headphone_monk',
    'pfp_microwave_ramen_alchemist',
    'pfp_pdf_grimoire_summoner',
    'pfp_broken_escalator_samurai',
    'pfp_food_delivery_app_ronin',
    'pfp_cracked_sidewalk_monk',
    'pfp_flickering_bathroom_light_yokai',
    'pfp_midnight_microwave_pilgrim',
    'pfp_moonlit_vending_machine_swordsman',
    'pfp_convenience_store_nightblade',
    'pfp_drowning_moon_ronin',
    'pfp_lantern_district_yokai_prince',
    'pfp_paper_charm_street_monk',
    'pfp_cigarette_smoke_curse_swordsman',
    'pfp_rusted_katana_apartment_ronin',
    'pfp_thunder_alley_bicycle_samurai',
    'pfp_snowstorm_lantern_shrine_boy',
    'pfp_neon_temple_graffiti_monk',
    'pfp_moonflower_funeral_swordswoman',
    'pfp_storm_lantern_fox_ronin',
    'pfp_thunder_window_blade_monk',
    'pfp_red_moon_bicycle_samurai',
    'pfp_seven_winters_ice_ronin',
    'pfp_moonveil_cigarette_swordsman',
    'pfp_neon_crow_alley_ronin',
    'pfp_silver_rain_fox_ronin',
    'pfp_neon_temple_shadow_monk',
    'pfp_cat_mask_rooftop_exorcist',
    'pfp_rain_soaked_paper_charm_duelist',
    'pfp_midnight_shrine_fox_whisperer',
    'pfp_stormglass_academy_ronin',
    'pfp_silver_fang_moon_samurai',
    'pfp_white_ash_festival_ronin',
    'pfp_hollow_eyed_tiger_oni',
    'pfp_stormclaw_shrine_wolf',
    'pfp_blue_flame_kitsune_monk',
    'pfp_bone_mask_panther_yokai',
    'pfp_white_fang_fox_samurai',
    'pfp_lantern_tail_kitsune_pup',
    'pfp_snowpaw_wolf_cub_monk',
    'pfp_peach_blossom_tanuki',
    'pfp_koi_pond_foxgirl',
    'pfp_pocky_red_panda_ronin',
    'pfp_moonwhisker_spellfox',
    'pfp_glowtail_cave_kitsune',
    'pfp_mosscloak_badger_monk',
    'pfp_candletail_shrine_dragon',
    'pfp_pebblehorn_goat_familiar',
    'pfp_the_fox_masked_drifter',
    'pfp_the_red_string_oracle',
    'pfp_the_moonwater_swordsman',
    'pfp_the_fox_spirit_in_silk_gloves',
    'pfp_the_crimson_prayer_boy',
    'pfp_boy_with_a_matisse_window_heart',
    'pfp_the_kusama_infinity_pilgrim',
    'pfp_the_dali_sleepwalker_in_silk',
    'pfp_boy_painted_like_a_lucian_freud_winter',
    'pfp_boy_with_a_velvet_cubist_heart',
    'pfp_the_crt_shrine_oracle',
    'pfp_the_databent_fox_spirit',
    'pfp_boy_with_a_cassette_tape_heart',
    'pfp_the_fluorescent_masked_oracle',
    'pfp_the_datamosh_shrine_guardian',
    'pfp_the_glitter_flood_oracle',
    'pfp_the_candy_glass_oracle',
    'pfp_boy_rendered_in_mirror_chrome_tears',
    'pfp_girl_with_a_digital_prism_heart',
    'pfp_the_neon_candy_oracle_of_winter',
    'pfp_girl_holding_a_dead_iphone_like_a_relic',
    'pfp_the_hyperconsumerism_shrine_oracle',
    'pfp_portrait_of_a_boy_raised_by_the_internet',
    'pfp_the_plastic_halo_dreamwalker',
    'pfp_boy_with_a_thousand_tabs_open_in_his_mind',
    'pfp_the_hyperpop_oracle_of_nervous_system_collapse',
    'pfp_portrait_of_a_dreamer_raised_entirely_online',
    'pfp_girl_holding_a_dying_smartphone_like_a_prayer_candle',
    'pfp_the_crystal_eyed_oracle_of_emotional_compression',
    'pfp_portrait_of_a_saint_trapped_in_an_endless_summer_edit',
  ],
  brutish_horde: [
    'pfp_orc',
    'pfp_goblin',
    'pfp_troll',
    'pfp_minotaur',
    'pfp_gargoyle',
    'pfp_crystal_golem',
    'pfp_obsidian_golem',
    'pfp_infernal_hound',
    'pfp_sun_eater',
    'pfp_primordial_chaos',
    'pfp_titan_forger',
    'pfp_ashen_warrior',
    'pfp_infernal_emperor',
    'pfp_iron_revenant',
    'pfp_night_oracle',
    'pfp_titan_blooded_warrior',
    'pfp_chainsaw_berserker',
    'pfp_dark_tournament_champion',
    'pfp_spirit_gun_detective',
    'pfp_galaxy_patrol_fighter',
    'pfp_infernal_shrine_guardian',
    'pfp_neon_mask_trickster',
    'pfp_iron_demon_commander',
    'pfp_rune_circuit_hacker',
    'pfp_flame_crest_outcast',
    'pfp_bloodthirsty_battle_maniac',
    'pfp_mechanical_arm_revenge_child',
    'pfp_underground_drill_revolutionary',
    'pfp_dragon_tattoo_delinquent_leader',
    'pfp_chaos_scientist_cola_cyborg',
    'pfp_burned_out_mecha_intern',
    'pfp_plastic_lawn_chair_emperor',
    'pfp_corporate_mascot_demon',
    'pfp_social_battery_zero_berserker',
    'pfp_elevator_music_cultivator',
    'pfp_unpaid_parking_ticket_demon',
    'pfp_windows_xp_shrine_guardian',
    'pfp_burned_pop_tart_necromancer',
    'pfp_ice_cold_french_fry_alchemist',
    'pfp_crooked_halo_delinquent',
    'pfp_blue_flame_delinquent_prince',
    'pfp_hollow_eyed_festival_drummer',
    'pfp_graffiti_seal_spellcaster',
    'pfp_phantom_arcade_coin_master',
    'pfp_blue_rose_duel_academy_knight',
    'pfp_crimson_moon_host_club_king',
    'pfp_broken_halo_transfer_delinquent',
    'pfp_paper_seal_tattoo_exorcist',
    'pfp_cherry_smoke_phantom_duelist',
    'pfp_windchime_cemetery_medium',
    'pfp_ashen_kimono_memory_witch',
    'pfp_torn_uniform_battle_medium',
    'pfp_crimson_temple_delinquent_king',
    'pfp_static_faced_transfer_student',
    'pfp_scarlet_ink_spirit_painter',
    'pfp_black_snow_academy_rebel',
    'pfp_torn_sleeve_fate_assassin',
    'pfp_static_eyed_convenience_clerk',
    'pfp_moonlit_graffiti_spellcaster',
    'pfp_scarlet_prayer_bead_monk',
    'pfp_apartment_ghost_tea_master',
    'pfp_sunset_static_transfer_student',
    'pfp_cherry_ink_spirit_painter',
    'pfp_cat_spirit_karaoke_oracle',
    'pfp_midnight_lotus_exorcist',
    'pfp_thunderjaw_oni_hound',
    'pfp_crimson_mane_lion_ronin',
    'pfp_lantern_eyed_alley_hound',
    'pfp_broken_horn_demon_prince',
    'pfp_duskfang_alley_beast_king',
    'pfp_cinnamon_roll_sheep_demon',
    'pfp_milk_tea_panda_yokai',
    'pfp_spark_fang_puppy_demon',
    'pfp_snowflake_ferret_exorcist',
    'pfp_sleep_spell_raccoon_monk',
    'pfp_emberhorn_bunny_beast',
    'pfp_lanternfang_kobold_pup',
    'pfp_marshmallow_mimic_hopper',
    'pfp_emberwhistle_tavern_imp',
    'pfp_velvet_rune_owlbear_cub',
    'pfp_the_rooftop_cigarette_prophet',
    'pfp_portrait_of_the_last_oracle',
    'pfp_the_graffiti_halo_saint',
    'pfp_the_snowfall_violinist',
    'pfp_girl_holding_a_neon_halo',
    'pfp_portrait_of_a_haring_street_prophet',
    'pfp_the_de_chirico_train_station_boy',
    'pfp_the_schiele_hands_of_winter',
    'pfp_the_concrete_gallery_runaway',
    'pfp_girl_with_a_velvet_francis_bacon_smile',
    'pfp_boy_with_a_broken_webcam_soul',
    'pfp_boy_painted_in_signal_decay',
    'pfp_portrait_of_a_neon_interface_prophet',
    'pfp_boy_painted_like_a_broken_billboard',
    'pfp_the_neon_noise_dream_prophet',
    'pfp_portrait_of_a_holographic_dream_idol',
    'pfp_boy_painted_in_liquid_neon',
    'pfp_the_fluorescent_silk_prophet',
    'pfp_portrait_of_a_pop_art_cathedral_angel',
    'pfp_boy_painted_in_synthetic_sunlight',
    'pfp_the_glitter_covered_doomscroll_prophet',
    'pfp_boy_smiling_through_digital_static_decay',
    'pfp_the_mirrorball_saint_of_dissociation',
    'pfp_girl_watching_her_reflection_glitch_in_real_time',
    'pfp_girl_smiling_through_a_nervous_breakdown_in_hd',
    'pfp_girl_crying_quietly_in_a_luxury_streetwear_campaign',
    'pfp_the_plastic_halo_prophet_of_emotional_burnout',
    'pfp_the_fluorescent_child_of_manufactured_dreams',
    'pfp_boy_crying_softly_inside_a_pop_music_video',
    'pfp_the_neon_prophet_of_synthetic_longing',
  ],
};

export const categoryMeta = {
  mythic_beasts: {
    name: 'Mythic Beasts',
    description: 'Legendary creatures of flame, sky, and primal myth.',
    basePrompt:
      'A close-up portrait of a mythic beast-touched character, epic cinematic lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description:
          'mythic aura surge with particle embers, radiant scale glints, and heat-shimmer prestige glow',
      },
      additional_elements: {
        description: 'floating rune sigils and legendary beast spirit echoes framing the portrait',
      },
      facial_expression: {
        description: 'apex mythic sovereignty, intensified eyes, commanding legendary presence',
      },
    },
  },
  abyssal_depths: {
    name: 'Abyssal Depths',
    description: 'Sea monsters, sirens, and creatures from the crushing deep.',
    basePrompt:
      'A close-up portrait of an abyssal sea-touched character, deep aquatic lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description:
          'bioluminescent depth glow with pressure mist, bubble trails, and tidal light caustics',
      },
      additional_elements: {
        description: 'ancient abyssal currents and deep-sea leviathan shadows in the background',
      },
      facial_expression: {
        description: 'primordial oceanic power, luminous deep-sea eyes, haunting abyssal calm',
      },
    },
  },
  fae_sylvan: {
    name: 'Fae & Sylvan',
    description: 'Elves, fairies, and enchanted forest folk.',
    basePrompt:
      'A close-up portrait of a fae sylvan character, enchanted forest lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'enchanted pollen sparkle, fairy dust trails, and soft woodland magic bloom',
      },
      additional_elements: {
        description: 'blooming spirit flowers and arcane leaf spirals orbiting the temples',
      },
      facial_expression: {
        description: 'timeless fae grace, luminous enchanted eyes, serene magical warmth',
      },
    },
  },
  wild_frontier: {
    name: 'Wild Frontier',
    description: 'Guardians, centaurs, and untamed wilderness spirits.',
    basePrompt:
      'A close-up portrait of a wild frontier character, golden-hour wilderness lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'wind-swept frontier dust, spirit-light motes, and wild aura streaks',
      },
      additional_elements: {
        description: 'ancient standing stones and guardian spirit silhouettes in the mist',
      },
      facial_expression: {
        description: 'untamed guardian resolve, fierce natural eyes, proud wilderness strength',
      },
    },
  },
  undead_legion: {
    name: 'Undead Legion',
    description: 'Vampires, liches, and rulers of the grave.',
    basePrompt:
      'A close-up portrait of an undead legion character, moonlit graveyard lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'soul-fire wisps, necrotic mist, and pale moonlit prestige glow',
      },
      additional_elements: {
        description: 'grave mist spirits and bone crown fragments floating in the dark',
      },
      facial_expression: {
        description: 'eternal undead dominion, soul-lit eyes, cold immortal authority',
      },
    },
  },
  dark_arcane: {
    name: 'Dark Arcane',
    description: 'Demons, warlocks, and shadow magic wielders.',
    basePrompt:
      'A close-up portrait of a dark arcane character, occult rim lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'arcane shadow flames, ritual sigil pulses, and void-energy crackle',
      },
      additional_elements: {
        description: 'floating curse runes and pact-circle geometry behind the shoulders',
      },
      facial_expression: {
        description: 'forbidden arcane mastery, glowing pact eyes, dangerous controlled power',
      },
    },
  },
  celestial_orders: {
    name: 'Celestial Orders',
    description: 'Angels, paladins, and divine knights of light.',
    basePrompt:
      'A close-up portrait of a celestial order character, divine golden lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'holy radiance bloom, feather-light particles, and consecrated light beams',
      },
      additional_elements: {
        description: 'halo fragments and choir-light pillars ascending behind the head',
      },
      facial_expression: {
        description: 'divine consecrated resolve, radiant sanctified eyes, noble holy calm',
      },
    },
  },
  elemental_cosmic: {
    name: 'Elemental & Cosmic',
    description: 'Mages, void walkers, and cosmic entities.',
    basePrompt:
      'A close-up portrait of an elemental cosmic character, prismatic astral lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'elemental storm fusion, gravitational lens shimmer, and starburst particles',
      },
      additional_elements: {
        description: 'orbiting micro-planets, spell-glyphs, and nebula halo rings',
      },
      facial_expression: {
        description: 'cosmic elemental transcendence, galaxy-filled eyes, infinite calm power',
      },
    },
  },
  eastern_spirits: {
    name: 'Eastern Spirits',
    description: 'Kitsune, oni, yokai, and desert djinn.',
    basePrompt:
      'A close-up portrait of an eastern spirit character, lantern-lit twilight, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'spirit flame trails, paper-talisman sparks, and supernatural mist swirl',
      },
      additional_elements: {
        description: 'torii silhouettes, floating ofuda, and spirit mask echoes in the fog',
      },
      facial_expression: {
        description: 'otherworldly spirit charisma, supernatural glowing eyes, enigmatic poise',
      },
    },
  },
  brutish_horde: {
    name: 'Brutish Horde',
    description: 'Orcs, goblins, trolls, and stone gargoyles.',
    basePrompt:
      'A close-up portrait of a brutish horde character, harsh battle lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'battle dust bursts, war paint glow, and iron-forged ember sparks',
      },
      additional_elements: {
        description: 'cracked stone ruins and war-banner shadows in the background haze',
      },
      facial_expression: {
        description: 'brutal warlord intensity, battle-hardened eyes, savage triumphant glare',
      },
    },
  },
};

export function section(label, value) {
  if (!value) return null;
  if (typeof value.description === 'string') return `${label}: ${value.description}`;
  const parts = Object.values(value).flatMap((entry) => {
    if (typeof entry === 'string') return [entry];
    if (entry && typeof entry.description === 'string') return [entry.description];
    return [];
  });
  return parts.length ? `${label}: ${parts.join(', ')}` : null;
}

function stableAccentIndex(seed, modulo) {
  let hash = 0;
  const text = String(seed || 'accent');
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return modulo > 0 ? hash % modulo : 0;
}

/** Curated gacha-style prestige accents injected per variation tier. */
export const PRESTIGE_ACCENTS = {
  ascended: {
    accessories: [
      'gilded script filigree glowing at temples and ear rims',
      'crown jewel forehead gem with refracted prestige light fans',
      'floating ember crown motes and sigil accents at the hairline',
      'verdant crest leaf filigree with living vine prestige accents',
      'holographic foil sheen rippling across cheekbone-mounted accessories',
    ],
    vfx_sfx: [
      'prismatic light fracture halo refracting rainbow edges along the silhouette',
      'aurora ribbon light trails weaving through hair highlights only',
      'radiant particle bloom with prestige shine across shoulders',
      'lunar foil shimmer with cool silver prestige scanlines on hair edges',
    ],
    background: [
      'deeper nocturnal contrast with moody rim shadows in the backdrop',
      'sakura petal storm bokeh with soft pink backlight diffusion',
      'sunspire aura pillar with golden god-rays behind the shoulders only',
    ],
  },
  mythic: {
    accessories: [
      'orbital particle halo around temple accessories with prismatic refraction',
      'transcendent crown jewel with spectral afterimage gleam at the forehead',
      'mythic sigil filigree tattoos glowing at temples with prestige jewel cores',
      'spirit-forged ear cuffs with levitating gem motes at the jawline',
      'masterwork hairpin constellation with star-mote accents in the hair mass',
    ],
    vfx_sfx: [
      'transcendent dual-tone aura with prismatic rim and orbital spirit particles',
      'frostfire veil particles alternating icy blue and ember-orange along hair edges only',
      'void lattice filaments forming prestige hex geometry behind the shoulders',
      'holy radiance bloom with feather-light particles at frame edges',
    ],
    background: [
      'eclipse corona framing the portrait with prestige ring geometry behind the head',
      'cathedral stained-glass color shards refracting across the backdrop',
      'nebula halo rings and choir-light pillars ascending behind the shoulders',
    ],
  },
};

export function pickPrestigeAccent(seed, variation, section) {
  if (variation !== 'ascended' && variation !== 'mythic') return null;
  const pool = PRESTIGE_ACCENTS[variation]?.[section];
  if (!pool?.length) return null;
  return pool[stableAccentIndex(`${seed}:${section}`, pool.length)];
}

function inferMaterialRenderHints(materialText) {
  const text = String(materialText || '').toLowerCase();
  if (!text) return null;
  const hints = [];
  if (/gold|bronze|silver|metal|steel|iron|obsidian|scale/.test(text)) {
    hints.push('metallic surfaces: crisp specular highlights and clean edge reflections readable at icon size');
  }
  if (/gem|jewel|crystal|glass|prism/.test(text)) {
    hints.push('gem and crystal: internal refraction and pinpoint catchlights without bloom over the eyes');
  }
  if (/leather|fur|feather|scale|vine|leaf|organic/.test(text)) {
    hints.push('organic materials: tactile texture with subtle subsurface warmth, not photoreal noise');
  }
  if (/neon|hologram|synth|plasma|void/.test(text)) {
    hints.push('energy materials: controlled glow confined to accessory edges, face skin remains natural');
  }
  return hints.length ? `Material rendering: ${hints.join('; ')}` : null;
}

function inferAccessoryBalance(primaryText, secondaryText) {
  const primary = String(primaryText || '').toLowerCase();
  const secondary = String(secondaryText || '').toLowerCase();
  const left = /left|port side/.test(primary) || /left|port/.test(secondary);
  const right = /right|starboard/.test(primary) || /right|starboard/.test(secondary);
  if (left && !right) {
    return 'Accessory balance: primary weight on viewer-left — keep viewer-right cheek and ear clean for silhouette readability';
  }
  if (right && !left) {
    return 'Accessory balance: primary weight on viewer-right — keep viewer-left cheek and ear clean for silhouette readability';
  }
  if (/temple|crown|forehead/.test(primary) && /ear|cuff|cheek/.test(secondary)) {
    return 'Accessory balance: vertical stack from temple crown piece down to ear accent — balanced bilateral weight';
  }
  return 'Accessory balance: distribute focal weight symmetrically left and right of the nose bridge';
}

export function formatVfxForPfp(vfx, { variation = 'base', seed = '' } = {}) {
  const desc = vfx?.description ?? (typeof vfx === 'string' ? vfx : null);
  if (!desc) return null;

  const caps = {
    base: 'minimal VFX at jawline and hair edges only',
    ascended: 'moderate prestige particles, face stays sharpest',
    mythic: 'max aura behind silhouette, eyes unobstructed',
  };

  const accent = pickPrestigeAccent(seed, variation, 'vfx_sfx');
  const lines = [`VFX: ${desc} (${caps[variation] || caps.base})`];
  if (accent && variation !== 'base') lines.push(`Prestige VFX: ${accent}`);
  return lines.join('. ');
}

export function formatBackgroundForPfp(background, { variation = 'base', seed = '' } = {}) {
  const desc = background?.description ?? (typeof background === 'string' ? background : null);
  if (!desc) return null;

  const caps = {
    base: 'soft bokeh, lower contrast than face',
    ascended: 'two-layer depth, motifs behind shoulders',
    mythic: 'cinematic haze at frame edges only',
  };

  const accent = pickPrestigeAccent(seed, variation, 'background');
  const lines = [`Background: ${desc} (${caps[variation] || caps.base})`];
  if (accent && variation !== 'base') lines.push(`Prestige backdrop: ${accent}`);
  return lines.join('. ');
}

/** Recipe expression eye overrides that must not replace Danbooru character eye color. */
const RECIPE_EYE_OVERRIDES =
  /\b(slit[- ]?pupil|golden eyes|amber eyes|luminous amber eyes|sharp golden eyes|galaxy[- ]filled eyes|glowing pact eyes|soul[- ]lit eyes|radiant sanctified eyes|luminous deep[- ]sea eyes|luminous enchanted eyes|supernatural glowing eyes|prophetic gold iris)\b/gi;

function stripRecipeEyeOverrides(desc) {
  return String(desc || '')
    .replace(RECIPE_EYE_OVERRIDES, '')
    .replace(/,\s*,/g, ',')
    .replace(/,\s*and\s*,/gi, ',')
    .replace(/^,\s*|\s*,$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatExpressionForPfp(expression, { variation = 'base', identityLocks = null } = {}) {
  let desc = expression?.description ?? (typeof expression === 'string' ? expression : null);
  if (!desc) return null;

  if (identityLocks?.eyes) {
    desc = stripRecipeEyeOverrides(desc);
  }

  const tierHints = {
    base: 'clear emotive read at thumbnail scale',
    ascended: 'intensified expression, prestige calm',
    mythic: 'transcendent commanding presence',
  };

  const preserve = [];
  if (identityLocks?.eyes) preserve.push(`keep character eyes: ${identityLocks.eyes}`);
  if (identityLocks?.hairstyle) preserve.push(`keep hairstyle: ${identityLocks.hairstyle}`);
  if (identityLocks?.hairColor) preserve.push(`keep hair color: ${identityLocks.hairColor}`);

  const tail = [tierHints[variation] || tierHints.base, ...preserve].filter(Boolean).join(', ');
  return `Facial expression: ${desc} (${tail})`;
}

/** Structured accessory lines with PFP placement, wear order, and costume harmony. */
export function formatAccessories(accessories, { variation = 'base', costumeText = '', seed = '', coreTags = '' } = {}) {
  if (!accessories) return null;
  if (typeof accessories.description === 'string') {
    return `Accessories: ${accessories.description}. Keep accessories thumbnail-readable and never covering the eyes.`;
  }

  const slotMeta = {
    primary: { label: 'Primary', zone: 'temple or crown', order: 1 },
    secondary: { label: 'Secondary', zone: 'ear or cheek', order: 2 },
    micro_details: { label: 'Micro', zone: 'cheekbone or brow', order: 3 },
    material_notes: { label: 'Materials', zone: 'accessory surfaces', order: 4 },
  };

  const slots = [];
  for (const [key, meta] of Object.entries(slotMeta)) {
    const raw = accessories[key];
    if (!raw) continue;
    const text = typeof raw === 'string' ? raw : raw.description;
    if (text) {
      slots.push({
        order: meta.order,
        line: `${meta.label} (${meta.zone}): ${text}`,
      });
    }
  }

  if (!slots.length) return section('Accessories', accessories);

  slots.sort((a, b) => a.order - b.order);
  const parts = slots.map((s) => s.line);
  const slotCount = slots.length;

  const primaryText = accessories.primary
    ? typeof accessories.primary === 'string'
      ? accessories.primary
      : accessories.primary.description
    : '';
  const secondaryText = accessories.secondary
    ? typeof accessories.secondary === 'string'
      ? accessories.secondary
      : accessories.secondary.description
    : '';
  const materialText = accessories.material_notes
    ? typeof accessories.material_notes === 'string'
      ? accessories.material_notes
      : accessories.material_notes.description
    : '';

  const rules = [
    'Wear order: primary→secondary→micro, max two bold pieces, never over eyes or mouth, within bust crop',
    inferAccessoryBalance(primaryText, secondaryText),
  ].filter(Boolean);

  if (costumeText) {
    rules.push(`Harmonize materials with costume: ${costumeText.slice(0, 100)}`);
  }

  if (slotCount >= 3) {
    rules.push('Keep micro details subtle — face dominates at 64px');
  }

  if (variation === 'ascended') {
    rules.push('Ascended: luminous edge-light and jewel gleam on accessories');
  } else if (variation === 'mythic') {
    rules.push('Mythic: orbital particle halo and prismatic gleam — face fully visible');
  }

  const materialHints = inferMaterialRenderHints(materialText);
  if (materialHints) rules.push(materialHints.replace('Material rendering: ', 'Materials: '));

  const prestigeAccent = pickPrestigeAccent(seed, variation, 'accessories');
  if (prestigeAccent && variation !== 'base') {
    rules.push(`Prestige accent: ${prestigeAccent}`);
  }

  const tags = String(coreTags || '').toLowerCase();
  if (/hair ornament|hairclip|twintails|long hair/.test(tags)) {
    rules.push('Nest temple pieces into existing hairstyle volume');
  }

  return [...parts, ...rules].join('. ');
}

/** PFP-optimized section order: face → costume → accessories → effects → backdrop. */
export function recipePromptSections(
  recipe,
  { variation = 'base', seed = '', coreTags = '', identityLocks = null } = {},
) {
  if (!recipe) return [];

  const costumeText =
    typeof recipe.costume_visible_region_only?.description === 'string'
      ? recipe.costume_visible_region_only.description
      : '';

  const expression = formatExpressionForPfp(recipe.facial_expression, { variation, identityLocks });
  const costumeRaw = section('Costume (neckline and shoulders only)', recipe.costume_visible_region_only);
  const costume = costumeRaw
    ? costumeRaw.replace(
        /^Costume \(neckline and shoulders only\):/,
        'Costume overlay (neckline and shoulders only, keep character face and hair):',
      )
    : null;
  const accessories = formatAccessories(recipe.accessories, { variation, costumeText, seed, coreTags });

  const expressionAccessoryHarmony = expression && accessories
    ? 'Expression and accessories feel cohesive, face remains focal'
    : null;

  const ordered = [
    expression,
    costume,
    accessories,
    expressionAccessoryHarmony,
    formatVfxForPfp(recipe.vfx_sfx, { variation, seed }),
    section('Additional elements', recipe.additional_elements),
    formatBackgroundForPfp(recipe.background, { variation, seed }),
  ];

  return ordered.filter(Boolean);
}

export const RECIPE_SECTION_KEYS = [
  ['Background', 'background'],
  ['Costume (neckline and shoulders only)', 'costume_visible_region_only'],
  ['VFX', 'vfx_sfx'],
  ['Additional elements', 'additional_elements'],
  ['Facial expression', 'facial_expression'],
];
export function mergeRecipeLayers(base, overlay) {
  if (!overlay) return { ...base };
  const out = { ...base };
  for (const [key, value] of Object.entries(overlay)) {
    if (!value) continue;
    if (
      out[key] &&
      typeof out[key] === 'object' &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      out[key] = { ...out[key], ...value };
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** Category ascended (tier 2) and mythic (tier 3) recipe overlays. */
export function listCategoryVariationLayers(category) {
  const tiers = category.collectionTiers || [];
  const ascended = tiers.find((t) => t.tier === 2)?.styleEdits?.[0]?.recipe ?? null;
  const mythic = tiers.find((t) => t.tier === 3)?.styleEdits?.[0]?.recipe ?? null;
  return { ascended, mythic };
}

export const COLLECTION_BASE_PREFIX = 'A close-up portrait of a';

export {
  buildGachaArchetypeBasePrompt,
  buildGachaBaseNegativePrompt,
  buildGachaCategoryBasePrompt,
  collectionBaseGenerationParams,
  COLLECTION_BASE_MODEL,
  COLLECTION_EDIT_MODEL,
  COLLECTION_PROMPT_REVISION,
  humanizeRecipeId,
};

const VARIATION_FRAMING = {
  base: 'Standard collectible PFP tier, clean face-forward presentation, restrained VFX, accessories clearly readable, single focal accessory emphasis.',
  ascended:
    'Ascended prestige PFP tier, elevated rim lighting on hair and shoulders, injected prestige accessory and VFX accents, richer costume embroidery and jewel gleam, still unobstructed face.',
  mythic:
    'Mythic masterwork PFP tier, transcendent aura halo, prestige accessory constellation, signature spirit motifs orbiting the temples, intensified eyes and prismatic highlights, maximum prestige — face remains centered and fully visible.',
};

/** Stage 2 — apply gacha recipe costume, accessories, VFX, and background via image edit. */
export function buildGachaRecipeEditPrompt({
  recipeId,
  recipe,
  categoryId = '',
  variation = 'base',
  seed = '',
  characterName = null,
}) {
  const subject = characterName || humanizeRecipeId(recipeId);
  const tone = categoryVariationToneForEdit(categoryId, variation);

  const parts = [
    `Transform this portrait into ${recipeId} gacha collectible PFP style.`,
    `Preserve ${subject}'s exact face, bone structure, hairstyle, eye color, and pose from the reference image.`,
    sentence(VARIATION_FRAMING[variation] || VARIATION_FRAMING.base),
    tone ? sentence(`${tone} tier treatment`) : null,
    ...recipePromptSections(recipe, { variation, seed }).map((line) => sentence(line)),
    sentence(
      'Edit scope: apply recipe costume, accessories, VFX, and background only — do not replace or genericize the character',
    ),
  ];

  return parts.filter(Boolean).join(' ');
}

/** Legacy single-shot T2I prompt (forge mystery fallback). Prefer base-edit pipeline for generation. */
export function collectionBasePrompt(recipeId, recipe) {
  return buildGachaArchetypeBasePrompt({ categoryId: '', recipeId });
}

export function recipeToPrompt(id, recipe, { mode = 'transform', categoryId = '', variation = 'base', seed = '' } = {}) {
  if (mode === 'base' || mode === 'archetype_base') {
    return buildGachaArchetypeBasePrompt({ categoryId, recipeId: id, seed: seed || id });
  }

  return buildGachaRecipeEditPrompt({
    recipeId: id,
    recipe,
    categoryId,
    variation,
    seed: seed || id,
  });
}

export function loadRecipes(filePath = recipesPath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

/** Tier-1 style edits that carry a declarative recipe object (PFP fields). */
export function listTierOneRecipeEdits(category) {
  const tierOne = (category.collectionTiers || []).find((tier) => tier.tier === 1);
  return (tierOne?.styleEdits || category.styleEdits || []).filter((edit) => edit.recipe);
}

/** Gacha categories with tier-1 recipes and variation overlays for AnimaDex mixing. */
export function loadGachaRecipeCategories(recipes = loadRecipes()) {
  return (recipes.categories || [])
    .map((category) => ({
      id: category.id,
      name: category.name,
      description: category.description,
      basePrompt: buildGachaCategoryBasePrompt(category.id),
      variationLayers: listCategoryVariationLayers(category),
      recipes: listTierOneRecipeEdits(category).map((edit) => ({
        id: edit.id,
        recipe: edit.recipe,
      })),
    }))
    .filter((category) => category.recipes.length > 0);
}

export function flattenStyleEdits(recipes) {
  if (Array.isArray(recipes.categories)) {
    return recipes.categories.flatMap((category) => category.styleEdits || []);
  }
  return recipes.styleEdits || [];
}

export function listCategories(recipes) {
  if (!Array.isArray(recipes.categories)) return [];
  return recipes.categories.map((category) => {
    const tierOne = (category.collectionTiers || []).find((tier) => tier.tier === 1);
    return {
      id: category.id,
      name: category.name,
      description: category.description,
      styleEditCount: (category.styleEdits || tierOne?.styleEdits || []).length,
      tierCount: (category.collectionTiers || []).length,
    };
  });
}

function tierVariation(tier) {
  if (tier === 2) return 'ascended';
  if (tier === 3) return 'mythic';
  return 'base';
}

function resolveStyleEdit(edit, tier = 1, categoryId = '') {
  if (edit.prompt) return edit;
  if (edit.recipe) {
    const variation = tierVariation(tier);
    return {
      id: edit.id,
      prompt: buildGachaRecipeEditPrompt({
        recipeId: edit.id,
        recipe: edit.recipe,
        categoryId,
        variation,
        seed: edit.id,
      }),
      recipe: edit.recipe,
    };
  }
  return edit;
}

export function enrichRecipesForBaseEdit(recipes) {
  return {
    ...recipes,
    promptStrategy: 'base_edit_character_then_recipe',
    promptRevision: COLLECTION_PROMPT_REVISION,
    baseModel: COLLECTION_BASE_MODEL,
    editModel: COLLECTION_EDIT_MODEL,
    baseNegativePrompt: buildGachaBaseNegativePrompt(),
    categories: (recipes.categories || []).map((category) => ({
      ...category,
      basePrompt: buildGachaCategoryBasePrompt(category.id),
      collectionTiers: (category.collectionTiers || []).map((tier) => ({
        ...tier,
        styleEdits: (tier.styleEdits || []).map((edit) =>
          resolveStyleEdit(edit, tier.tier, category.id),
        ),
      })),
    })),
  };
}

export function buildCategorySpec(recipes, categoryId) {
  const category = (recipes.categories || []).find((entry) => entry.id === categoryId);
  if (!category) {
    throw new Error(`Unknown collection category: ${categoryId}`);
  }

  const spec = {
    prompt:
      process.env.COLLECTION_BASE_PROMPT || buildGachaCategoryBasePrompt(category.id),
    baseNegativePrompt: buildGachaBaseNegativePrompt(),
    baseModel: COLLECTION_BASE_MODEL,
    editModel: COLLECTION_EDIT_MODEL,
    promptStrategy: 'base_edit_character_then_recipe',
    promptRevision: COLLECTION_PROMPT_REVISION,
    model: process.env.BATCH_MODEL || recipes.editModel || COLLECTION_EDIT_MODEL,
    category: category.id,
    categoryName: category.name,
  };

  if (Array.isArray(category.collectionTiers) && category.collectionTiers.length > 0) {
    spec.collectionTiers = category.collectionTiers.map((tier) => ({
      ...tier,
      styleEdits: (tier.styleEdits || []).map((edit) =>
        resolveStyleEdit(edit, tier.tier, category.id),
      ),
    }));
    return spec;
  }

  spec.styleEdits = (category.styleEdits || []).map((edit) =>
    resolveStyleEdit(edit, 1, category.id),
  );
  return spec;
}

export function buildSpecs(recipes, { categoryId } = {}) {
  const selected =
    categoryId && categoryId !== 'all'
      ? [categoryId]
      : (recipes.categories || []).map((category) => category.id);

  if (selected.length === 0) {
    const legacyEdits = (recipes.styleEdits || []).map((edit) => resolveStyleEdit(edit, 1));
    if (legacyEdits.length === 0) return [];
    return [
      {
        prompt:
          process.env.COLLECTION_BASE_PROMPT ||
          buildGachaCategoryBasePrompt('mythic_beasts'),
        baseNegativePrompt: buildGachaBaseNegativePrompt(),
        baseModel: COLLECTION_BASE_MODEL,
        editModel: COLLECTION_EDIT_MODEL,
        promptStrategy: 'base_edit_character_then_recipe',
        promptRevision: COLLECTION_PROMPT_REVISION,
        model: process.env.BATCH_MODEL || recipes.editModel || COLLECTION_EDIT_MODEL,
        styleEdits: legacyEdits,
      },
    ];
  }

  return selected.map((id) => buildCategorySpec(recipes, id));
}

/**
 * Estimates total jobs for a collection program spec (base + tiered edits).
 * Tier 2/3 edits fan out from every parent in the previous tier.
 */
export function estimateCollectionBatchJobs(spec) {
  const tiers = spec.collectionTiers || [];
  if (tiers.length === 0) {
    return 1 + (spec.styleEdits?.length || 0);
  }

  const sorted = [...tiers].sort((a, b) => a.tier - b.tier);
  let parents = 1;
  let total = 1;

  for (const tier of sorted) {
    const editsPerParent = tier.styleEdits?.length || 0;
    const tierJobs = parents * editsPerParent;
    total += tierJobs;
    parents = tierJobs;
  }

  return total;
}

export function maxEditsInAnyTier(spec) {
  const tiers = spec.collectionTiers || [];
  if (tiers.length === 0) return spec.styleEdits?.length || 0;
  return Math.max(...tiers.map((tier) => tier.styleEdits?.length || 0));
}
