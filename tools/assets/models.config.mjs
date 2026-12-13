// Which third-party models go into the game and how they are processed. See build_models.mjs.
//   src   Poly Haven asset id          pick  regex on node names (one variant of a set)
//   as    asset name in the game       kind  material family: tex-rock | tex-leaf | tex-solid
//   fit   scale so the larger horizontal extent equals this many metres (scale: plain factor)
//   lods  triangle budget per LOD      sink  fraction of the height buried below the pivot
//   tex   texture size (default 1024)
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
};
