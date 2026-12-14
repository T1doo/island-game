// Which third-party models go into the game and how they are processed. See build_models.mjs.
//   src   Poly Haven asset id          pick  regex on node names (one variant of a set)
//   as    asset name in the game       kind  material family: tex-rock | tex-leaf | tex-solid
//   fit   scale so the larger horizontal extent equals this many metres (scale: plain factor)
//   lods  triangle budget per LOD      sink  fraction of the height buried below the pivot
//   tex   texture size (default 1024)   pivot [x, y, z] in the source model that becomes the origin (default: centre of the footprint)
export const GROUPS = {
  rocks: [
    { src: 'rock_moss_set_01', pick: 'rock01$', as: 'rockS1', kind: 'tex-rock', fit: 1.0, lods: [260, 70], sink: 0.28 },
    { src: 'rock_moss_set_01', pick: 'rock03$', as: 'rockS2', kind: 'tex-rock', fit: 1.0, lods: [260, 70], sink: 0.28 },
    { src: 'rock_moss_set_01', pick: 'rock06$', as: 'rockS3', kind: 'tex-rock', fit: 1.0, lods: [260, 70], sink: 0.28 },
    { src: 'rock_moss_set_01', pick: 'rock02$', as: 'rockM1', kind: 'tex-rock', fit: 2.6, lods: [900, 180], sink: 0.25 },
    { src: 'rock_moss_set_01', pick: 'rock04$', as: 'rockM2', kind: 'tex-rock', fit: 2.6, lods: [900, 180], sink: 0.25 },
    { src: 'rock_moss_set_02', pick: 'rock07$', as: 'rockM3', kind: 'tex-rock', fit: 2.6, lods: [900, 180], sink: 0.25 },
    { src: 'rock_moss_set_02', pick: 'rock10$', as: 'rockM4', kind: 'tex-rock', fit: 2.6, lods: [900, 180], sink: 0.25 },
    { src: 'rock_moss_set_01', pick: 'rock05$', as: 'rockL1', kind: 'tex-rock', fit: 6.5, lods: [2600, 500], sink: 0.22 },
    { src: 'rock_moss_set_02', pick: 'rock12$', as: 'rockL2', kind: 'tex-rock', fit: 6.5, lods: [2600, 500], sink: 0.22 },
    { src: 'boulder_01', as: 'rockL3', kind: 'tex-rock', fit: 6.0, lods: [3000, 600], sink: 0.12 },
    { src: 'rock_face_01', as: 'cliffA', kind: 'tex-rock', fit: 9.0, lods: [3200, 700], sink: 0.0 },
    { src: 'rock_face_02', as: 'cliffB', kind: 'tex-rock', fit: 8.0, lods: [3200, 700], sink: 0.0 },
    { src: 'namaqualand_cliff_01', as: 'cliffC', kind: 'tex-rock', fit: 12.0, lods: [4200, 900], sink: 0.0 },
    { src: 'mountainside', as: 'cliffD', kind: 'tex-rock', fit: 11.0, lods: [4200, 900], sink: 0.0 },
  ],
  flora: [
    { src: 'fern_02', pick: 'fern_02_a$', as: 'fernA', fit: 1.5, lods: [800, 160], tex: 1024, texN: 512, arm: false, rough: 0.6 },
    { src: 'fern_02', pick: 'fern_02_b$', as: 'fernB', fit: 1.9, lods: [1100, 200], tex: 1024, texN: 512, arm: false, rough: 0.6 },
    { src: 'fern_02', pick: 'fern_02_c$', as: 'fernC', fit: 1.8, lods: [1100, 200], tex: 1024, texN: 512, arm: false, rough: 0.6 },
    { src: 'fern_02', pick: 'fern_02_d$', as: 'fernD', fit: 1.3, lods: [800, 160], tex: 1024, texN: 512, arm: false, rough: 0.6 },
    { src: 'calathea_orbifolia_01', pick: '_a$', as: 'calatheaA', fit: 1.25, lods: [1400, 300], texN: 512, arm: false, rough: 0.5 },
    { src: 'calathea_orbifolia_01', pick: '_b$', as: 'calatheaB', fit: 1.0, lods: [1200, 260], texN: 512, arm: false, rough: 0.5 },
    { src: 'calathea_orbifolia_01', pick: '_c$', as: 'calatheaC', fit: 1.0, lods: [1200, 260], texN: 512, arm: false, rough: 0.5 },
    { src: 'anthurium_botany_01', pick: '01_a$', as: 'anthuriumA', fit: 1.3, lods: [1600, 320], texN: 512, arm: false, rough: 0.45 },
    { src: 'anthurium_botany_01', pick: '01_c$', as: 'anthuriumB', fit: 1.1, lods: [1400, 300], texN: 512, arm: false, rough: 0.45 },
    { src: 'anthurium_botany_01', pick: '05_e$', as: 'anthuriumC', fit: 1.0, lods: [1400, 300], texN: 512, arm: false, rough: 0.45 },
    { src: 'shrub_02', pick: '_a$', as: 'shrubA', fit: 2.2, lods: [1800, 380], texN: 512, arm: false, rough: 0.6 },
    { src: 'shrub_02', pick: '_c$', as: 'shrubB', fit: 2.4, lods: [1800, 380], texN: 512, arm: false, rough: 0.6 },
    { src: 'shrub_02', pick: '_d$', as: 'shrubC', fit: 1.8, lods: [1500, 320], texN: 512, arm: false, rough: 0.6 },
    { src: 'pachira_aquatica_01', pick: '_c$', as: 'saplingA', fit: 2.4, lods: [3200, 600], texN: 512, arm: false, rough: 0.55 },
    { src: 'pachira_aquatica_01', pick: '_d$', as: 'saplingB', fit: 2.8, lods: [3600, 700], texN: 512, arm: false, rough: 0.55 },
    { src: 'flower_gazania', kind: 'tex-leaf', pick: '_h_LOD0$', as: 'flowerA', fit: 0.8, lods: [900, 200], tex: 512, texN: 256, arm: false, rough: 0.6 },
    { src: 'flower_gazania', kind: 'tex-leaf', pick: '_g_LOD0$', as: 'flowerB', fit: 0.8, lods: [900, 200], tex: 512, texN: 256, arm: false, rough: 0.6 },
    { src: 'flower_gazania', kind: 'tex-leaf', pick: '_e_LOD0$', as: 'flowerC', fit: 0.7, lods: [800, 200], tex: 512, texN: 256, arm: false, rough: 0.6 },
    { src: 'dandelion_01', pick: '_c_LOD0$', as: 'flowerD', fit: 0.6, lods: [900, 200], tex: 512, texN: 256, arm: false, rough: 0.6 },
    { src: 'dandelion_01', pick: '_d_LOD0$', as: 'flowerE', fit: 0.6, lods: [900, 200], tex: 512, texN: 256, arm: false, rough: 0.6 },
    { src: 'weed_plant_02', pick: '_a_LOD0$', as: 'weedA', fit: 0.7, lods: [700, 160], tex: 512, texN: 256, arm: false, rough: 0.6 },
    { src: 'weed_plant_02', pick: '_c_LOD0$', as: 'weedB', fit: 0.6, lods: [600, 160], tex: 512, texN: 256, arm: false, rough: 0.6 },
    { src: 'tree_stump_01', as: 'stumpA', kind: 'tex-solid', fit: 1.9, lods: [1500, 300], sink: 0.2 },
    { src: 'dead_tree_trunk_02', as: 'logA', kind: 'tex-solid', fit: 5.5, lods: [1800, 350], sink: 0.25 },
    { src: 'dry_branches_medium_01', pick: '_a$', as: 'branchA', kind: 'tex-solid', fit: 1.6, lods: [500, 120], tex: 512, sink: 0.05 },
    { src: 'lambis_shell', as: 'conch', kind: 'tex-solid', fit: 0.3, lods: [500, 120], tex: 512, sink: 0.1 },
  ],
  props2: [
    { src: 'wooden_barrels_01', pick: 'barrel01$', as: 'barrel', kind: 'tex-solid', lods: [900, 240], tex: 512 },
    { src: 'wooden_crate_02', as: 'crate', kind: 'tex-solid', lods: [700, 200], tex: 512 },
    { src: 'treasure_chest', as: 'chest', kind: 'tex-solid', lods: [3000, 700], tex: 1024 },
    { src: 'wooden_bucket_01', as: 'bucket', kind: 'tex-solid', lods: [700, 200], tex: 512 },
    { src: 'wooden_lantern_01', mat: '^wooden_lantern_01$', as: 'lantern', kind: 'tex-solid', lods: [1000, 250], tex: 512 },
    { src: 'stone_fire_pit', as: 'firepit', kind: 'tex-rock', lods: [1600, 400], tex: 1024 },
    { src: 'cannon_01', as: 'cannon', kind: 'tex-solid', lods: [3600, 900], tex: 1024 },
  ],
  // things the player uses: the treasure chest is split so the lid can swing open on its hinge
  items: [
    { src: 'treasure_chest', pick: 'bottom$|handle', as: 'tchest', kind: 'tex-solid', lods: [2600, 600], tex: 1024, pivot: [0, -0.0017, 0] },
    { src: 'treasure_chest', pick: 'lid$|lock$', as: 'tchestLid', kind: 'tex-solid', lods: [2400, 500], tex: 1024, pivot: [0, 0.4205, -0.2571] },
  ],
};
