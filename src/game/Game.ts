import { DRUMS_CAVE } from './play/drumSpots';
import * as THREE from 'three';
import { POIS } from '../world/plan';
import { Emotes } from './Emotes';
import { EmoteWheel } from '../ui/EmoteWheel';
import { Moods, type Surroundings } from '../player/Moods';
import { AudioSystem, type Emitter, type ShotName } from '../audio';
import type { GameAssets } from '../core/Assets';
import { Input } from '../core/Input';
import { Settings, type SettingsData } from '../core/Settings';
import { CameraRig } from '../player/CameraRig';
import { FirstPerson } from '../player/FirstPerson';
import { LIGHTHOUSE } from './play/Lighthouse';
import { Player } from '../player/Player';
import { G, lookFrom } from '../render/globals';
import { NEW_YEAR } from './festival';
import { takeLampLight } from '../render/lamps';
import { Post } from '../render/Post';
import { watchContext, whenRestored } from '../render/lost';
import { pass, restWhenHidden, watchFrom } from '../render/passes';
import { Roofs } from '../render/roofs';
import { forgetCoarser } from '../render/melt';
import { joinMoving } from '../render/MovingBatch';
import { drawInSteps, settled } from '../render/prewarm';
import { ShadowCull } from '../render/shadowCull';
import { warmObject } from '../render/warm';
import { Atlas } from '../ui/atlas/Atlas';
import { Hud } from '../ui/Hud';
import { Menu } from '../ui/Menu';
import { SoundPage } from '../ui/SoundPage';
import { TouchControls } from '../ui/Touch';
import { Grass } from '../world/Grass';
import { Ocean } from '../world/Ocean';
import { Props } from '../world/Props';
import { Scenery } from '../world/Scenery';
import { Sky } from '../world/Sky';
import { guard, guardAll, trouble } from '../core/guard';
import { Pace } from '../render/pace';
import { Glory } from '../world/sky/Glory';
import { SkyLights } from '../world/sky/Lights';
import { Rain } from '../world/sky/Rain';
import { WEATHER_NAMES, Weather, type WeatherKind } from '../world/Weather';
import { Terrain } from '../world/Terrain';
import { Dressing } from '../world/Dressing';
import { Route } from '../world/Route';
import { Sites } from '../world/Sites';
import { TOWER_DECK } from '../world/Tower';
import { registerVegetationSolids } from '../world/Solids';
import { TYPES as VEG_TYPES, Vegetation } from '../world/Vegetation';
import { Waterworks } from '../world/Waterworks';
import { RANGE_FLOORS } from '../world/Range';
import { doorGarden } from './play/SmallDoor';
import { World } from '../world/World';
import { Campfire } from './Campfire';
import { tagFruit } from './Fruit';
import { settleLagoonHouse } from '../villa/lagoon';
import { applyVillaPads, clearVillaPads, pavedGround } from '../villa/pads';
import { Cave } from '../cave/Cave';
import { Echo } from '../cave/Echo';
import { Villas } from '../villa/Villas';
import { applyYards, clearYards } from '../fauna/yards';
import { applyWest } from '../world/West';
import { applyStreams } from '../world/Streams';
import { HotSprings } from '../world/springs/HotSprings';
import { applySprings } from '../world/springs/ground';
import { applySeaFall } from '../world/seafall/ground';
import { SeaFall } from '../world/seafall/SeaFall';
import { applyTerraces } from '../world/Terraces';
import { applyTents } from '../world/tents';
import { applySeabed } from '../sea/seabed';
import { applyTrail } from '../world/trailGround';
import { applyWays } from '../world/waysGround';
import { Coast } from '../world/coast/Coast';
import { applyCoast, BALCONY, local } from '../world/coast/plan';
import { ForestWays } from '../world/ForestWays';
import { applyTeaHill, refineTeaHill } from '../world/teaGround';
import { TeaHill } from '../world/TeaHill';
import { applyPottery } from '../world/pottery/ground';
import { applyVillage } from '../world/village/ground';
import { VillageGround } from '../world/village/VillageGround';
import { Pottery } from '../world/pottery/Pottery';
import { Bay } from '../world/Bay';
import { applyIsles } from '../world/isles/ground';
import { Isles } from '../world/isles/Isles';
import { onTop, TOP } from '../world/isles/top';
import { BayGarden } from '../world/BayGarden';
import { Dolphins } from '../sea/Dolphins';
import { Arrival } from './Arrival';
import { Swash } from '../world/Swash';
import { BaySigns } from '../world/BaySigns';
import { applySummit, SUMMIT_DECK } from '../world/summitGround';
import { Sea } from '../sea/Sea';
import { holds, learn, openFacts } from './npc/facts';
import { Fauna } from '../fauna/Fauna';
import type { Carrier } from '../fauna/seats';
import { Interact } from './Interact';
import { lightHeld } from './held';
import { Dining } from './dining/Dining';
import { Glow } from './stories/Glow';
import { Lagoon } from './stories/Lagoon';
import { Ring } from './stories/Ring';
import { Latte } from './stories/Latte';
import { Print } from './stories/Print';
import { Tunnel } from './stories/Tunnel';
import { Song } from './stories/Song';
import { Scene } from './stories/Scene';
import { Stories } from './stories/Stories';
import { TableCamera } from './dining/TableCamera';
import { Tv } from './tv/Tv';
import { Pantry } from './Pantry';
import { Roast } from './Roast';
import { Snacks } from './Snacks';
import { PickCard } from '../ui/PickCard';
import { SELLER, STALL, STALL_LAMP, stallLamps, Trader } from './trade/Trader';
import { Places } from './Places';
import { BeachBall, StoneStacks } from './Toys';
import { Football } from './football/Football';
import { Baths } from './bath/Baths';
import { Parlour } from './parlour/Parlour';
import { Throwing } from './pottery/Throwing';
import { stools } from './parlour/rival';
import { Islanders } from './npc/Islanders';
import { LATTE } from './npc/latte';
import { Spots } from './npc/Spots';
import { Talk } from './npc/Talk';
import { Play } from './play/Play';
import { Models } from './play/kit';
import { Surf } from './surf/Surf';
import { Train } from './rail/Train';
import { Cable } from './cable/Cable';
import { jettyLamps, Sail } from './sail/Sail';
import { SHIP_WATER } from './sail/ship.gen';
import { Build, PLOT } from './build/Build';
import { Slumber } from './play/Slumber';
import { Towels } from './play/Towels';
import { Crowns } from './build/Crowns';
import { GIFT_KINDS, type TradeKind } from './build/catalog';
import { keepSavedHouses } from './build/Save';
import { Home } from './home/Home';
import { Landmarks } from '../world/Landmarks';
import { Beaches } from '../world/Beaches';
import { Strand } from '../world/Strand';
import { WindLookout } from '../world/WindLookout';
import { applyBasalt } from '../world/basalt';
import { BasaltCoast } from '../world/BasaltCoast';
import { Harbor } from '../world/Harbor';
import { HaulBeach } from '../world/HaulBeach';
import { Heliport } from '../world/Heliport';
import { BikeStands } from '../world/BikeStands';
import { SandPages } from '../world/SandPages';
import { applyRailway } from '../world/rail/ground';
import { applyCable, cableFloors } from '../world/cable/ground';
import { Railway } from '../world/rail/Railway';
import { Cableway } from '../world/cable/Cableway';
import { applyMangrove, refineMangrove } from '../world/mangrove/ground';
import { Mangrove } from '../world/mangrove/Mangrove';
import { applyPhoenix } from '../world/phoenix/ground';
import { Valley } from '../world/phoenix/Valley';
import { applyTurtles } from '../world/turtles/ground';
import { TurtleBeach } from '../world/turtles/TurtleBeach';
import { applyMirror, applyMirrorWay } from '../world/mirror/ground';
import { MirrorBeach } from '../world/mirror/MirrorBeach';
import { Mirror } from '../world/mirror/Mirror';
import { Garden, gardenFloors } from '../world/garden/Garden';
import { applyGarden } from '../world/garden/ground';
import { applyRanch, ranchFloors } from '../world/ranch/ground';
import { Ranch } from '../world/ranch/Ranch';
import { CanopyWalk } from '../world/canopy/CanopyWalk';
import { applyCanopy } from '../world/canopy/ground';
import { LOOKOUT } from '../world/canopy/plan';
import { applyPark, parkFloors } from '../world/park/ground';
import { Park } from '../world/park/Park';
import { Signposts } from '../world/Signposts';
import { NorthFace } from '../world/NorthFace';
import { LampGlow } from '../world/LampGlow';
import { Mushrooms } from '../world/Mushrooms';
import { Chests } from './items/Chests';
import { Gear } from './items/Gear';
import { Lantern } from './items/Lantern';
import { Umbrella } from './items/Umbrella';
import { KEEPSAKES } from './items/defs';
import { Inventory } from './items/Inventory';
import { ItemsUi } from '../ui/ItemsUi';
import { Trees } from './Trees';
import { Canopy } from './vehicles/canopy';
import { Horses } from './horse/Horses';
import { Vehicles } from './vehicles/Vehicles';
import { Bikes } from './bike/Bikes';
import { Album } from './photo/Album';
import { Journal } from '../ui/journal/Journal';
import { addSections } from '../ui/journal/sections';
import { Guests } from './photo/Guests';
import { PhotoMode, type Subject } from './photo/PhotoMode';
import { lens as faunaLens } from '../fauna/motion';

/** Places worth stopping at to breathe the sea air. */
const VIEWS = POIS.filter((p) => p.kind === 'viewpoint' || p.kind === 'summit');
/** Actions done standing: the camera stays at chest height instead of sinking as it does for sitting and lying. */
const UPRIGHT = /^(wave|cheer|dance|n_|e_(?!hug|meditate|belly|pushup))/;

/** Every visit starts here; `look` is the way the camera looks. */
const START = { x: -17, z: 211, look: Math.PI + 0.12, pitch: 0.12 };

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly world: World;
  readonly sky: Sky;
  /** sun, rain, mist and the special nights: decided here, only read everywhere else */
  readonly weather: Weather;
  readonly skyLights: SkyLights;
  readonly glory: Glory;
  readonly rain: Rain;
  readonly roofs: Roofs;
  readonly terrain: Terrain;
  readonly ocean: Ocean;
  /** the film of water on 镜海滩 that mirrors the sky at low tide */
  readonly mirror: Mirror;
  readonly vegetation: Vegetation;
  readonly route: Route;
  private ways: ForestWays;
  readonly tea: TeaHill;
  readonly sites: Sites;
  readonly dressing: Dressing;
  private readonly shadowCull: ShadowCull;
  readonly grass: Grass;
  private detail = 1;
  readonly water: Waterworks;
  /** what comes back in the cave, and what answers */
  private echo!: Echo;
  readonly props: Props;
  readonly player: Player;
  /** The view through the character's own eyes, in place of the rig's while it is on. */
  readonly first: FirstPerson;
  readonly rig: CameraRig;
  readonly input: Input;
  readonly hud: Hud;
  /** The big map (M). It also paints the minimap. */
  readonly atlas: Atlas;
  /** the flight in from the sea at the start of a visit */
  private readonly arrival = new Arrival();
  private dolphins: Dolphins;
  private signs: BaySigns;
  readonly post: Post;
  readonly settings = new Settings();
  readonly menu: Menu;
  readonly trees: Trees;
  readonly interact: Interact;
  readonly snacks: Snacks;
  /** fruit and fish the player carries */
  readonly pantry: Pantry;
  readonly pick: PickCard;
  readonly trade: Trader;
  roast!: Roast;
  readonly places: Places;
  /** benches, lamps and the spots of everything that can be played with */
  readonly landmarks: Landmarks;
  /** the climbing cliff on the north coast */
  readonly north: NorthFace;
  /** what is laid out on the sand of the beaches */
  readonly beaches: Beaches;
  readonly basalt: BasaltCoast;
  readonly strand: Strand;
  readonly isles: Isles;
  /** the arms at the junctions of the paths */
  readonly signposts: Signposts;
  readonly springs: HotSprings;
  readonly seaFall: SeaFall;
  readonly lampGlow: LampGlow;
  readonly mushrooms: Mushrooms;
  /** swings, boats, fishing, the bell, fireworks, the balloon… */
  readonly play: Play;
  /** the ball, the goalkeeper and the games in the football hall on the beach */
  readonly football: Football;
  /** billiards, table football and darts inside the buildings */
  readonly baths: Baths;
  readonly parlour: Parlour;
  /** the people of the island */
  readonly npcs: Islanders;
  /** what some of them wish for, and how it comes true */
  readonly stories: Stories;
  readonly talk: Talk;
  /** the surf break off the east beach, and riding it */
  readonly surf: Surf;
  /** the little steam train that runs over the tea hill */
  readonly train: Train;
  /** the two cabins of the cable car */
  readonly cable: Cable;
  /** the three-master, the small sailing boats, their jetty and the race */
  readonly sail: Sail;
  /** the little steam train from the hamlet to the surf beach */
  readonly railway: Railway;
  /** stations, towers and ropes of the cable car from the palms by the sea up to the shelf below the watchtower */
  readonly cableway: Cableway; readonly valley: Valley;
  /** the player's own houses */
  readonly slumber: Slumber;
  readonly towels: Towels;
  readonly build: Build;
  /** the house the player lives in: pictures, letters, guests */
  readonly home: Home;
  readonly ball: BeachBall;
  private balls: BeachBall[];
  readonly stacks: StoneStacks;
  readonly campfire: Campfire;
  readonly inventory: Inventory;
  readonly chests: Chests;
  readonly gear: Gear;
  readonly lantern: Lantern;
  readonly umbrella: Umbrella;
  readonly itemsUi: ItemsUi;
  readonly villas: Villas;
  readonly cave: Cave;
  private caveAir!: Emitter;
  readonly dining: Dining;
  private tableCam = new TableCamera();
  private tableEye = new THREE.Vector3();
  readonly tv: Tv;
  /** Off-road cars, helicopters and speedboats. */
  readonly vehicles: Vehicles;
  readonly horses: Horses;
  /** Two bicycles at every stand. */
  readonly bikes: Bikes;
  /** life under the sea, and diving */
  readonly sea: Sea;
  /** animals on land and in the air */
  readonly fauna: Fauna;
  /** the player's camera, and the photos taken with it */
  readonly photo: PhotoMode; readonly album: Album; private guests!: Guests;
  /** the travel journal in the handbook; other systems add a chapter with `journal.add` */
  readonly journal: Journal;
  /** what the player hears while they compose a picture: nothing, so that the keys move the camera and not them */
  private readonly idle = new Input();
  private portrait = false;
  /** How far the picture is pushed left (px) so the open handbook does not cover the character. */
  private viewShift = 0;
  private aimShift = 0;
  /** where the camera is being swung round to (a game that needs aiming has begun), until it is there or the player looks around */
  private faceTo: number | null = null; private facePitch: number | null = null;
  /** Swing the camera round behind someone who faces `yaw`, or `beside` them (radians). */
  private faceAt = (yaw: number, pitch?: number, beside = 0): void => { this.faceTo = yaw + (this.first.on ? 0 : beside) + Math.PI; this.facePitch = pitch ?? null; };
  private focus = new THREE.Vector3();
  private adaptive = true;
  private baseTimeScale = 1;
  private frozenTime = false;
  readonly audio: AudioSystem;
  /** On-screen controls for phones. Other systems add their own buttons with `touch.addButton`. */
  readonly touch: TouchControls;
  running = false;
  /** Tests switch drawing off to advance the simulation quickly. */
  renderEnabled = true;
  /** The warm-up pass (`prewarm`) is still to come. */
  private unwarmed = false;
  /** free camera override for screenshots: [x, y, z, targetX, targetY, targetZ] */
  debugCam: number[] | null = null;
  time = 0;
  frame = 0;
  readonly emotes: Emotes; readonly wheel: EmoteWheel; readonly moods: Moods;
  private around: Surroundings = { hour: 12, water: 0, fire: false, view: false, inside: false };
  private last = 0;
  private pixelRatio = 1;
  private maxPixelRatio: number;
  /** What "auto" quality has settled on: an index into `ladder` (0 = best). */
  private level = 0;
  private ladder: QualityStep[] = [];
  private shadowEvery = 1;
  private readonly pace = new Pace();

  constructor(readonly canvas: HTMLCanvasElement, assets: GameAssets, private params: URLSearchParams) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearAlpha(1);          // solid, but for the glass of a television with a live picture (Post.hole)
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    watchContext(canvas);
    lightHeld(this.renderer);
    this.maxPixelRatio = Math.min(window.devicePixelRatio || 1, Number(params.get('dpr')) || 1.5);
    this.pixelRatio = this.maxPixelRatio;

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.2, 9000);
    this.wrapShadowMap();
    whenRestored(() => this.wrapShadowMap());       // three.js makes a new one when the graphics card comes back
    applySeabed(assets);         // the sea floor gets its reefs, drop-off and trench (only below 4 m of water)
    applyIsles(assets);          // the islands off Crescent Bay rise out of it
    applyYards(assets);          // worn ground where hens, pigs and rabbits live
    applyVillaPads(assets);      // level the ground under the villas before anything reads the heights
    applyWest(assets);           // the western rainforest: glades, paths, flowering trees
    applyBasalt(assets);         // the shore of lava columns below the windy cliffs, and the way down to it
    applySummit(assets);         // thin needles of rock are worn off the mountain
    applyStreams(assets);        // the beds of the mountain stream and the river, their spring and their way into the sea
    applyTerraces(assets);       // nothing of the slope stands out of the stone terraces
    applyTents(assets);          // level ground under the tents
    applyTrail(assets);          // the bed of the stone path up the mountain
    applySprings(assets);        // the ground under the hot springs, their brook and the path to them
    applySeaFall(assets);        // the cliff behind the great fall into the sea, and the two paths to it
    applyCable(assets);          // level ground for the two stations of the cable car, and the paths to them
    applyMangrove(assets);       // the channels between the mangroves on the north-east shore
    applyPhoenix(assets);        // the flame trees and golden trees under the cable car, the path through them
    applyMirror(assets);         // the wide flat of sand on the west coast that the tide lays bare
    applyCoast(assets);          // where the two paths along the west and the north coast run
    applyWays(assets);           // the beds of the paths through the western rainforest
    applyRailway(assets);        // the cutting and the embankments of the little railway
    applyVillage(assets);        // the yards, the square and the lanes of the residents' village
    applyPottery(assets);        // the slope under the dragon kiln, the way over the river to it
    applyTeaHill(assets);        // the terraces of the tea hill and the beds of its two paths
    applyMirrorWay(assets);      // and the path that leads there from 花海环线
    applyTurtles(assets);        // the path over the railway to the turtle beach, level sand for the hatchery
    applyPark(assets);           // level ground for the rides of the amusement park, and the paths between them
    applyGarden(assets);         // the two terraces of the kitchen garden and the orchard, and the path down to them
    applyRanch(assets);          // the yard, meadow and course of the riding stable, the path to it and the one down to the beach
    applyCanopy(assets);         // where the basket of the canopy walk comes down, and the path to it
    refineTeaHill(assets);       // the same ground finer: after everything else that digs near it
    refineMangrove(assets);      // the banks of the channels finer
    this.world = new World(assets);
    clearYards(this.world);
    clearVillaPads(this.world);  // and no baked plants or rocks on them
    G.uHeightTex.value = this.world.heightTex;
    G.uSplatTex.value = this.world.splatTex;
    G.uAuxTex.value = this.world.auxTex;
    G.uNoiseTex.value = assets.tex.noise;
    G.uWorldSize.value = this.world.size;
    G.uHeightN.value = this.world.n;

    this.sky = new Sky(this.scene, assets.tex.noise);
    this.weather = new Weather(!params.has('fresh'));
    this.shadowCull = new ShadowCull(this.sky.sun);
    this.terrain = new Terrain(this.world, assets);
    this.cave = new Cave(this.world, assets, this.terrain);   // before the plants: nothing grows in the mouths
    this.ocean = new Ocean(assets);
    this.isles = new Isles(this.world, assets, this.terrain.material);
    this.route = new Route(this.world);                       // before the plants: the trail keeps them off itself
    this.isles.lay(this.route.trail);                        // its paths in the same stone
    this.ways = new ForestWays(this.world);                   // the stone paths and the boardwalk of the rainforest
    const coast = new Coast(this.world, this.route.trail.side);      // what stands along the two paths by the sea
    this.sites = new Sites(this.world, this.route);
    this.landmarks = new Landmarks(this.world, this.route, this.sites.lanterns, this.sites.tower, this.sites.lighthouse);
    coast.furnish(this.sites, this.landmarks);
    this.springs = new HotSprings(this.world, assets);
    this.seaFall = new SeaFall(this.world, assets);
    this.north = new NorthFace(this.world, this.route);
    this.beaches = new Beaches(this.world);
    const bay = new Bay(this.world, this.beaches, this.landmarks);
    const garden = new BayGarden(this.world, this.beaches, this.route);
    this.signs = new BaySigns(this.world, this.route, this.landmarks, params.has('touch') || matchMedia('(pointer: coarse)').matches);   // the trail gate, the map board, fingerposts
    this.signposts = new Signposts(this.world, this.route);
    this.landmarks.spots.boats.push(...this.isles.boats); this.landmarks.spots.fishing.push(...this.isles.fishing); this.landmarks.spots.tea = this.isles.house.spot;
    for (const s of this.isles.signs) this.signposts.add(s.id, s.x, s.z, s.arms, s.y);
    const wind = new WindLookout(this.world, this.sites, this.landmarks);
    this.basalt = new BasaltCoast(this.world, this.sites);                // the columns, solid, with nothing growing between them
    const harbor = new Harbor(this.world, this.route, this.sites, this.landmarks), haulBeach = new HaulBeach(this.world);
    const heliport = new Heliport(this.world, this.sites, this.landmarks);
    this.railway = new Railway(this.world, this.sites, this.landmarks);                   // the little train's track, trestle and stations
    this.tea = new TeaHill(this.world, this.route, this.landmarks);
    this.cableway = new Cableway(this.world, this.sites, this.landmarks);                 // the cable car's stations, and a lane for it through the trees
    const mangrove = new Mangrove(this.world, this.sites, this.landmarks, this.beaches);        // the landing, bridge and hide in the mangroves, and the canoes
    const mirrorBeach = new MirrorBeach(this.world, this.sites, this.landmarks);          // the boards out over the flat, the tide clock, the hut
    const turtles = new TurtleBeach(this.world, this.sites, this.landmarks);               // the hut, the hatchery and the tub on the turtle beach
    new VillageGround(this.world, this.landmarks);                                        // the lamps along the lanes of the residents' village
    this.valley = new Valley(this.world, this.sites, this.landmarks);                      // the swing, the bench and the petals of 凤凰花谷
    const park = new Park(this.world, this.sites, this.landmarks);                         // what stands still in 鲸歌游乐园, and the steel of its coaster
    const orchard = new Garden(this.world, this.sites, this.landmarks);                     // the wall, beds, fruit trees and huts of 半亩园
    const ranch = new Ranch(this.world, this.sites, this.landmarks);                       // the riding stable 云坡牧场
    const canopy = new CanopyWalk(this.world, this.sites, this.landmarks);                    // the bridges and decks from the tree house to the look-out above the leaves
    const pottery = new Pottery(this.world, this.landmarks);                              // the arch over the river and the way to 溪山窑
    if (!params.has('fresh')) keepSavedHouses(this.world);
    this.world.keepClear(...PLOT);                            // an open piece of ground to build a house on
    const spots = new Spots(this.world, this.route, this.landmarks, this.sites);      // tents, an easel, a stool: the islanders' own
    spots.named.set('trail:sign', this.signposts.keeper('fork'));
    const bikeStands = new BikeStands(this.world);
    const sandPages = new SandPages(this.world);
    Vehicles.reserve(this.world);                            // before the plants: parking places and landing pads stay clear
    const picks = tagFruit(assets);                          // before the plants: their materials hide picked fruit
    this.vegetation = new Vegetation(this.world, assets);
    registerVegetationSolids(this.world, assets, VEG_TYPES, this.vegetation.instances, this.vegetation.tilts);
    this.grass = new Grass();
    this.water = new Waterworks(this.world, assets, this.cave.field);
    this.props = new Props(this.world, assets);
    const scenery = new Scenery(this.world, assets);          // buildings and scanned set pieces
    this.scene.add(scenery.group);
    this.dressing = new Dressing(this.world, assets);
    this.route.build(assets, this.dressing);
    this.ways.build(assets, this.dressing);
    this.cave.attach(this.route, assets);                     // after the trail's own ladders, which Route draws itself
    this.sites.build(assets, this.dressing);
    if (this.sites.shrine) this.landmarks.spots.shrines.push(this.sites.shrine);
    { const s = this.sites, l = this.landmarks.spots; l.statues = s.statues; l.ring = s.stones; l.dolmen = s.dolmen; l.tents = s.tents; l.tables = [...s.tables, ...this.landmarks.peak.tables]; }
    this.landmarks.peak.build(assets, this.dressing);
    this.isles.house.build(assets, this.dressing);
    this.landmarks.lamps.push(...this.sites.lamps);
    this.cave.dress(this.dressing);
    this.landmarks.build(assets, this.dressing);
    this.springs.build(this.dressing);
    this.seaFall.build(this.dressing, this.beaches.spots.rests);
    this.scene.add(this.springs.group);
    this.scene.add(this.seaFall.group);
    this.north.build(assets, this.dressing);
    this.beaches.build(this.dressing);
    this.strand = new Strand(this.world, assets, this.dressing); this.scene.add(this.strand.group);
    bay.build(this.dressing);
    garden.build(this.dressing);
    canopy.build(this.dressing);
    this.signs.build(this.dressing);
    this.scene.add(this.signs.group);
    this.dolphins = new Dolphins(assets);
    this.dolphins.onSplash = (x, z, power) => this.audio.playAt('splash_small', x, 0, z, 0.5 * power, 12, 90, 0.75);
    this.scene.add(this.dolphins.group);
    this.scene.add(new Swash(this.world, assets).mesh);       // waves running up the sand of the bay
    this.signposts.build(this.dressing);
    harbor.build(this.dressing); haulBeach.build(this.dressing);
    heliport.build(this.dressing);
    bikeStands.build(this.dressing);
    sandPages.build(this.dressing);
    this.railway.build(assets, this.dressing);
    this.cableway.build(assets, this.dressing);
    mangrove.build(this.dressing);
    turtles.build(this.dressing); mirrorBeach.build(this.dressing);
    this.valley.build(this.dressing, this.vegetation.instances); this.scene.add(this.valley.group);
    orchard.build(assets, this.dressing);
    ranch.build(this.dressing);
    park.build(assets, this.dressing);
    wind.build(this.dressing);
    coast.build(this.dressing);
    this.tea.build(assets, this.dressing);
    pottery.build(assets, this.dressing);
    this.basalt.build(assets, this.dressing);
    this.route.fitLadders();
    spots.build(this.dressing);
    this.mushrooms = new Mushrooms(this.world, assets, this.vegetation.instances, this.landmarks.lamps);      // after everything that stands in the forest
    this.grass.pave([...this.sites.floors, ...bikeStands.floors, ...pavedGround(), ...RANGE_FLOORS, doorGarden(this.mushrooms.giants), ...cableFloors(), ...gardenFloors(), ...parkFloors(), ...ranchFloors()]);
    this.scene.add(this.mushrooms.group);
    this.lampGlow = new LampGlow(this.world, [...this.mushrooms.lamps, ...this.landmarks.lamps, ...this.north.lamps, ...this.springs.lamps, ...this.beaches.lamps, ...jettyLamps(), ...stallLamps(this.world)]);
    this.scene.add(this.lampGlow.group);
    this.dressing.build();
    this.scene.add(this.dressing.group);
    this.scene.add(this.isles.group);
    this.scene.add(this.terrain.group, this.ocean.mesh, this.vegetation.group, this.grass.mesh, this.water.group, this.props.group);
    // these stand at the origin for good: without this three.js works out every piece of ground anew each frame
    for (const o of [this.scene, this.terrain.group, this.vegetation.group, this.vegetation.casters, this.grass.mesh, this.dressing.group]) o.matrixAutoUpdate = false;
    restWhenHidden(this.cave.group);

    this.player = new Player(this.world);
    this.sea = new Sea(this.world, assets, this.player);
    settleLagoonHouse(this.sea, this.ocean);
    this.scene.add(this.sea.group);
    const sp = this.world.meta.landmarks.spawn;
    this.scene.add(this.player.character.root, this.cave.group);
    this.cave.keep.add(this.player.character.root).add(this.sky.dome);

    this.rig = new CameraRig(this.camera, this.world);
    this.toStart();
    this.input = new Input(canvas);
    this.hud = new Hud(assets);
    this.touch = new TouchControls(this.input, canvas, params);
    this.hud.hintFilter = this.touch.rewrite;
    const mobile = this.touch.mobile;
    if (mobile) {
      // phones: start soft and let the frame rate earn the sharpness back; a smaller shadow map saves memory
      this.pixelRatio = Math.min(this.maxPixelRatio, 1);
      this.sky.sun.shadow.mapSize.set(2048, 2048);
    }
    this.post = new Post(this.renderer, this.scene, this.camera, mobile ? 2 : 4);
    this.mirror = new Mirror({
      scene: this.scene, renderer: this.renderer, camera: this.camera, mobile,
      things: () => [this.sky.dome, this.skyLights.group, this.player.character.root, this.terrain.group, this.vegetation.group, this.dressing.group, this.play.group, this.gear.group, this.lantern.group, this.fauna.group, this.npcs.group, this.vehicles.group],
      whole: () => { const c = this.player.character, headless = c.headless, shown = c.root.visible; c.headless = false; c.root.visible = !this.places.scoping; this.vegetation.plainer(true); return () => { c.headless = headless; c.root.visible = shown; this.vegetation.plainer(false); }; },
    }, assets);
    this.scene.add(this.mirror.mesh);
    this.trees = new Trees(this.world, assets, VEG_TYPES, this.vegetation.instances);
    this.trees.picks = picks;
    this.trees.onFruit = (type, index, share) => this.vegetation.setFruit(type, index, share);
    this.interact = new Interact(this.player, this.world, this.trees, this.pantry = new Pantry(!params.has('fresh')));
    this.pick = new PickCard();
    this.snacks = new Snacks(this.player, this.world, this.scene);
    this.interact.snacks = this.snacks;
    this.emotes = new Emotes({
      player: this.player, dance: (clip) => this.interact.dance(clip),
      neighbour: () => { const p = this.player.pos; let best: THREE.Vector3 | null = null, d = 3.5; for (const n of this.npcs?.all ?? []) { const q = n.pos.distanceTo(p); if (q < d) { d = q; best = n.pos; } } return best; },
      toCamera: () => (this.first.on ? null : Math.atan2(this.camera.position.x - this.player.pos.x, this.camera.position.z - this.player.pos.z)),
    });
    this.interact.emotes = this.emotes;
    this.wheel = new EmoteWheel((clip) => this.emotes.do(clip), () => this.emotes.ready && !this.play.ride);
    this.touch.setWheel(this.wheel);
    this.moods = new Moods(this.player);
    this.interact.onNotice = (text) => this.hud.notify(text);
    this.campfire = new Campfire(this.props.campfire, 0.4);
    this.scene.add(this.campfire.group);
    this.interact.providers.push((pl) => this.roast.offer(pl));
    this.interact.providers.push((pl, time) => this.campfire.offer(pl, time));
    this.places = new Places(this.world, assets.props);
    this.scene.add(this.places.group);
    mangrove.look(this.places);
    this.places.telescope(LOOKOUT.x + 1.95, LOOKOUT.z - 0.3, Math.atan2(436 - LOOKOUT.x, 262 - LOOKOUT.z), Math.atan2(LOOKOUT.y - 2, 237), '树冠观景台', LOOKOUT.y);
    this.places.telescope(wind.scope.x, wind.scope.z, wind.scope.yaw, 0.02, '风之崖', wind.scope.y);
    { const t = this.sites.tower, s = this.world.meta.landmarks.surf, x = t.x + 2.25, z = t.z + 1.7, y = t.y + TOWER_DECK, dx = s.x - x, dz = s.z - z;      // over the trees to the breakers of 长浪滩
      this.places.telescope(x, z, Math.atan2(dx, dz) + 0.07, Math.atan2(y, Math.hypot(dx, dz)), '瞭望塔', y); }
    { const p = local(BALCONY, 0, 3.25); this.places.telescope(p.x, p.z, BALCONY.yaw, 0.01, '望帆台', BALCONY.y); }
    { const t = this.sites.lighthouse, a = t.yaw + LIGHTHOUSE.scope * Math.PI / 180; this.places.telescope(t.x + Math.sin(a) * 3.08, t.z + Math.cos(a) * 3.08, a, 0.02, '灯塔', t.y + LIGHTHOUSE.gallery); }
    { const { x, z } = onTop(-2.7, 4.45), sp = this.world.meta.landmarks.spawn, dx = sp.x - x, dz = sp.z - z;      // from the island at sea back to where one set out
      this.places.telescope(x, z, Math.atan2(dx, dz), Math.atan2(TOP.y - 1.5, Math.hypot(dx, dz)), '石门岛', TOP.y); }
    {   // on the summit: upstairs in the pavilion one trained on the bay where the journey began, one at the western rail of the terrace
      const d = SUMMIT_DECK, x = d.x + 5 - 2.98, z = d.z - 1 + 2.98, y = d.y + 4.4, bay = this.world.meta.landmarks.spawn;
      this.places.telescope(x, z, Math.atan2(bay.x - x, bay.z - z), Math.atan2(y + 1.44 - 2, Math.hypot(bay.x - x, bay.z - z)), '望海阁', y);
      this.places.telescope(d.x - 5.4, d.z - 2.75, -Math.PI * 0.62, 0.2, '望海峰', d.y);
    }
    this.interact.providers.push((pl) => this.places.offer(pl));
    // things to play with: the beach ball by the volleyball net, stone towers to add to at a few quiet spots
    this.ball = new BeachBall(this.world, 57.5, 207.2);
    this.balls = [this.ball, new BeachBall(this.world, -76.4, 209.8)];          // the second one belongs to the family on the picnic blanket
    for (const ball of this.balls) {
      this.scene.add(ball.mesh);
      ball.store = { get: (k) => this.play.store.get(k), set: (k, v) => this.play.store.set(k, v) };
      ball.onSay = (text) => this.hud.notify(text);
      this.interact.providers.push((pl) => ball.offer(pl));
    }
    { const lm = this.world.meta.landmarks;
      this.stacks = new StoneStacks(this.world, new Models(assets), [[lm.spawn.x + 9, lm.spawn.z - 5], [lm.pool.x + 5, lm.pool.z + 6], [lm.clearing.x + 6, lm.clearing.z - 6], [lm.cliffs.x - 6, lm.cliffs.z + 5]]); }
    this.scene.add(this.stacks.group);
    this.interact.providers.push((pl) => this.stacks.offer(pl));
    this.interact.poseHint = (pl) => this.places.hint() ?? this.villas.hint(pl.pos) ?? (this.campfire.warms(pl) ? '烤火中，暖洋洋的 · 按移动键起身' : null);
    this.interact.providers.push((pl) => this.sites.offer(pl));
    this.interact.providers.push((pl) => this.landmarks.offer(pl));
    this.interact.providers.push((pl) => this.signs.offer(pl.pos));
    this.interact.providers.push((pl) => this.north.offer(pl));
    const ladders = (pl: Player) => {
      const near = this.route.ladderNear(pl);
      return near && { text: near.top ? '爬下梯子' : '爬梯子', at: null, act: () => this.route.grab(pl, near.ladder, near.top) };
    };
    this.interact.providers.push(ladders);
    this.interact.deep.push(ladders);
    this.interact.overlays.push((offer) => {                  // out of the water: a ladder that reaches below the surface
      const near = this.player.state === 'swim' ? this.route.ladderNear(this.player) : null;
      if (near && !near.top) offer('爬上梯子', () => this.route.grab(this.player, near.ladder));
    });
    this.interact.overlays.push((offer) => { if (!this.player.frozen) this.echo?.offer(offer); });

    // treasure chests and what is in them
    this.inventory = new Inventory(!params.has('fresh'));
    this.chests = new Chests(this.world, assets, this.inventory, this.vegetation.instances, this.cave.field);
    for (const c of this.chests.list) if (c.y < -3) this.sea.flora.keepBare(c.x, c.z, 1.2);
    this.gear = new Gear(this.player, this.world, this.trees, this.chests, this.inventory);
    this.lantern = new Lantern(this.player, this.world, !params.has('fresh'));
    this.scene.add(this.chests.group, this.gear.group, this.lantern.group);
    this.cave.keep.add(this.lantern.group);
    this.interact.providers.push(() => this.gear.chestOffer());
    this.interact.deep.push(() => this.gear.chestOffer());
    this.interact.overlays.push((offer, hint) => this.gear.offers(offer, hint));
    this.interact.overlays.push((offer, hint) => {
      if (this.player.state === 'swim' && !this.player.towed) { const c = this.gear.chestOffer(); if (c) offer(c.text, c.act, c.at ?? undefined); }
      this.sea.offers(offer, hint, this.time);
    });
    this.sea.bag = this.interact.bag;
    this.sea.ruins.onPearl = () => { this.inventory.add('seaPearl', 1); this.itemsUi.found('seaPearl', 1); };
    this.touch.addButton({ id: 'surface', label: '上浮', code: 'Space', mode: 'hold', show: () => this.player.state === 'swim' && this.player.dive > 0.5 });
    this.touch.addButton({ id: 'smooth', label: '抹平', code: 'KeyR', show: () => this.play.sand.busy });
    this.touch.addButton({ id: 'undo', label: '悔棋', code: 'KeyR', show: () => this.play.gomoku.busy });
    this.touch.addButton({ id: 'feed', label: '喂鱼', code: 'Digit2', show: () => this.sea.canFeed });
    this.itemsUi = new ItemsUi(this.inventory, {
      chests: () => this.chests.list.map((c) => ({ place: c.def.place, opened: c.opened })),
      reset: () => { this.inventory.reset(); this.trade.reset(); this.gear.reset(); this.sea.ruins.reset(); },
      sea: () => this.sea.dive.save,
      touch: () => this.touch.active,
      eat: (what) => { this.menu.close(); if (typeof what === 'string') this.interact.eat(what); else this.interact.eatFish(what); },
      along: (id) => (id === 'parrot' ? this.inventory.isWorn('parrot') : this.fauna.along(id)),
      setAlong: (id, on) => { if (id === 'parrot') this.inventory.wear('parrot', on); else this.fauna.setAlong(id, on); },
    }, this.pantry);
    {
      // the same tools on a phone: each button presses the key the keyboard uses
      const inv = this.inventory, pl = this.player, t = this.touch;
      t.addButton({ id: 'use', label: '使用', code: 'KeyF', show: () => !this.build.active && !!inv.hand && (inv.hand === 'ropegun' ? this.gear.crosshair.show : pl.state === 'wall'), accent: () => inv.hand === 'piton' || this.gear.crosshair.ok });
      t.addButton({ id: 'rope', label: () => (inv.hand === 'ropegun' ? '收起' : '绳枪'), code: 'Digit3', show: () => !this.build.active && inv.known('ropegun') && pl.state !== 'fly' && pl.state !== 'swim' && pl.state !== 'ride' && pl.state !== 'pose' && !this.touch.ctx.ride });
      t.addButton({ id: 'piton', label: () => `岩钉${inv.count('piton')}`, code: 'Digit4', show: () => inv.known('piton') && pl.state === 'wall' });
      t.addButton({ id: 'glide', label: () => (pl.gliding ? '收伞' : '滑翔'), code: 'KeyG', show: () => inv.has('glider') && pl.state === 'air', accent: () => !pl.gliding });
      t.addButton({ id: 'jet', label: () => (pl.state === 'fly' ? '降落' : '飞行'), code: 'KeyJ', show: () => !this.build.active && inv.has('jetpack') && pl.state !== 'zip' && pl.state !== 'ride' && pl.state !== 'pose' && !this.touch.ctx.ride });
      t.addButton({ id: 'lantern', label: () => (this.lantern.on ? '收灯' : '提灯'), code: 'KeyL', show: () => !this.build.active && pl.state !== 'ride' && (this.lantern.on || this.dark > 0.3), accent: () => !this.lantern.on && this.dark > 0.3 });
      t.addButton({ id: 'umbrella', label: () => (this.umbrella.on ? '收伞' : '撑伞'), code: 'KeyU', show: () => !this.build.active && (pl.state !== 'ride' || !!this.bikes.riding) && pl.state !== 'swim' && !this.play.ride && (this.umbrella.on || this.weather.air.rain > 0.1), accent: () => !this.umbrella.on });
      t.addButton({ id: 'descend', label: '下降', code: 'KeyC', mode: 'hold', show: () => pl.state === 'fly' });
      t.addButton({ id: 'letgo', label: '松手', code: 'KeyC', show: () => pl.state === 'wall' || pl.state === 'tree' });
      t.addButton({ id: 'unpin', label: '收钉', code: 'KeyR', show: () => this.gear.resting });
    }
    this.lantern.onSwitch = (on) => {
      this.audio.play(on ? 'match' : 'click', { volume: on ? 0.4 : 0.35, rate: on ? 1.25 : 0.8 });
      setTimeout(() => this.audio.play('ting', { volume: 0.12, rate: 0.7 }), on ? 160 : 60);
    };
    this.gear.onNotice = (text) => this.hud.notify(text);
    this.gear.onFound = (id, n) => this.itemsUi.found(id, n);
    if (params.has('give')) for (const id of ['ropegun', 'glider', 'jetpack', 'gloves', 'map', 'hatPirate', 'crown', 'lei', 'necklace', 'shades', 'eyepatch', 'flower', 'hatExplorer', 'featherBand', 'goggles', 'toothNecklace', 'fins', ...KEEPSAKES] as const) { this.inventory.add(id, 1); if (id === 'ropegun') this.inventory.add('piton', 8); }
    this.villas = new Villas(this.world, { waterNormal: assets.tex.water_n, caustics: assets.tex.caustics }, this.renderer);
    this.scene.add(this.villas.group);
    this.rig.clip = (o, d, max) => (this.cave.under.active ? max : this.cable.clip(o, d, this.train.clip(o, d, this.sail.clip(o, d, this.build.clipCamera(o, d, this.isles.house.clip(o, d, this.villas.clipCamera(o, d, max)))))));
    this.rig.sight = (o, d, max) => this.world.sight(o, d, max, false);
    this.first = new FirstPerson(this.player, this.rig, this.camera, {
      waterAt: (x, z, t, y) => this.world.waterAt(x, z, t, y), climbAt: (x, z) => this.world.climbAt(x, z),
      clip: (o, d, max) => Math.min(this.world.sight(o, d, max), this.cave.under.active ? this.cave.under.free(o, d, max) : this.rig.clip!(o, d, max)),
    });
    this.player.touch.level = (x, z) => Math.abs(this.world.groundAt(x, z, this.player.pos.y) - this.player.pos.y) < 0.35;
    this.player.touch.feel = (o, d, max) => Math.min(this.world.sight(o, d, max), this.cave.under.active ? this.cave.under.free(o, d, max) : this.rig.clip!(o, d, max));
    this.first.onToggle = (on) => this.settings.set('view', on ? 'first' : 'third');
    this.touch.onView = () => this.input.tap('KeyP');
    this.villas.attach(this.interact, this.player);
    this.unwarmed = !params.has('nowarm');
    this.villas.warmer = (o, more) => this.warm(o, more);
    // ordering and eating at the tables of the restaurant, the café and the bars
    this.dining = new Dining(this.player, this.villas, this.scene);
    this.dining.warmer = (o) => this.warm(o);
    this.dining.attach(this.interact);
    this.dining.blocked = () => this.menu.isOpen || this.atlas.isOpen;

    this.menu = new Menu(this.settings, {
      resume: () => { this.menu.close(); if (!this.touch.active) canvas.requestPointerLock?.()?.catch?.(() => {}); },
      respawn: () => this.toStart(),
      setHour: (h) => { this.sky.time = h; },
      weather: { now: () => WEATHER_NAMES[this.weather.kind], next: () => WEATHER_NAMES[this.weather.next()] },
      fullscreen: this.touch.canFullscreen ? { isOn: () => this.touch.isFullscreen, toggle: () => this.touch.toggleFullscreen() } : undefined,
    });
    this.menu.touch = mobile;
    this.menu.onOpen = () => { this.player.frozen = true; if (document.pointerLockElement) document.exitPointerLock(); this.audio.play('page', { volume: 0.45 }); };
    this.menu.onClose = () => { this.player.frozen = false; this.setPortraitMode(false); };
    this.hud.onGear = () => this.menu.open();
    this.atlas = new Atlas(this.world, assets, { mobile, notify: (text) => this.hud.notify(text) });
    this.atlas.setRoute(this.route.plan);
    this.atlas.setCave(this.cave.plan.paths);
    this.atlas.addWays([...assets.isles.ways.map((w) => w.stations.filter((_, i) => i % 3 === 0 || i === w.stations.length - 1).map((q) => [q.x, q.y, q.z])), ...this.north.ways]);
    this.signs.attach(this.atlas);
    // chests: opened ones always, the others once the treasure map has been found
    this.atlas.chestSource = () => {
      const all = this.inventory.has('map');
      return this.chests.list.map((c) => ({ id: c.def.id, place: c.def.place, x: c.x, z: c.z, opened: c.opened, hidden: !all && !c.opened }));
    };
    this.hud.drawMini = (g, size, x, z, yaw) => this.atlas.drawMini(g, size, x, z, yaw);
    this.hud.onMap = () => { if (!this.menu.isOpen) this.atlas.open(); };
    {
      let hadMouse = false;
      this.atlas.onOpen = () => { hadMouse = !!document.pointerLockElement; this.player.frozen = true; if (hadMouse) document.exitPointerLock(); this.audio.play('paper', { volume: 0.5 }); };
      this.atlas.onClose = () => {
        if (this.menu.isOpen) return;
        this.player.frozen = false;
        if (hadMouse && !this.touch.active) canvas.requestPointerLock?.()?.catch?.(() => {});
      };
    }
    {
      let hadMouse = false;
      this.tv = new Tv({
        villas: this.villas, camera: this.camera, notify: (text) => this.hud.notify(text),
        onOpen: () => { hadMouse = !!document.pointerLockElement; this.player.frozen = true; if (hadMouse) document.exitPointerLock(); },
        onClose: () => { this.player.frozen = false; if (hadMouse && !this.touch.active) canvas.requestPointerLock?.()?.catch?.(() => {}); },
        volume: () => { const s = this.audio.settings; return s.muted ? 0 : s.master; },
        duck: (level) => this.audio.engine.setDuck(level),
        mobile: () => this.touch.mobile,
        hole: this.post.hole,
      });
    }
    // Esc releases the mouse; treat that as "pause" and show the menu
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.running && !this.menu.isOpen && !this.atlas.isOpen && !this.talk.isOpen && !this.tv.isOpen && !this.photo.isOpen && !this.journal.viewer.isOpen && !this.play.reading && !this.play.sand.busy && !this.trade.ui.isOpen && !this.home.isOpen) this.menu.open();
    });
    window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.menu.isOpen && !document.pointerLockElement) this.menu.close(); });
    // F11 goes through the page's own full screen, which lets the game take the keyboard (see Input)
    window.addEventListener('keydown', (e) => { if (e.code === 'F11' && this.touch.canFullscreen) { e.preventDefault(); this.touch.toggleFullscreen(); } });
    this.frozenTime = params.has('freeze');
    this.settings.onChange((d) => this.applySettings(d));
    this.applySettings(this.settings.data);
    this.audio = new AudioSystem(this.world, assets, { plants: this.vegetation.instances });
    {
      const page = new SoundPage(this.audio, () => this.touch.active);
      this.menu.addTab('sound', '声音', (c) => page.build(c), { before: 'keys' });
    }
    {      // 回声洞: its hollow air goes with the player, the fall into the lake is heard from where it is
      const w = this.cave.fallAt;
      this.caveAir = this.audio.addEmitter('cave', w.x, w.y, w.z, { ref: 8, max: 60, volume: 0.75, deep: true });
      this.audio.addEmitter('waterfall', w.x, w.y, w.z, { ref: 5, max: 46, volume: 0.55, muffle: true, deep: true });
    }
    {
      const f = this.props.campfire, crackle = this.audio.addEmitter('fire', f.x, f.y + 0.4, f.z, { ref: 2.5, max: 30 });
      crackle.active = false;
      this.campfire.onChange = (lit) => {
        crackle.active = lit;
        // it also lights itself at dusk: heard from where it is, and only worth a word when the player is there
        const from = (name: ShotName, volume: number, rate: number) => this.audio.playAt(name, f.x, f.y + 0.4, f.z, volume, 4, 35, rate);
        if (lit) { from('match', 0.7, 1); setTimeout(() => from('whoosh', 0.4, 1.1), 450); } else from('whoosh', 0.45, 0.6);
        if (Math.hypot(this.player.pos.x - f.x, this.player.pos.z - f.z) < 20) this.hud.notify(lit ? '火生起来了' : '火熄了');
      };
    }
    this.gear.onSound = (name) => {
      const a = this.audio;
      if (name === 'fire') { a.play('shot', { volume: 0.8 }); a.play('whoosh', { volume: 0.35, rate: 1.7 }); }
      else if (name === 'hit') { a.play('ting', { volume: 0.55, rate: 0.8 }); a.play('knock', { volume: 0.5, rate: 0.8 }); }
      else if (name === 'piton') { a.play('ting', { volume: 0.7, rate: 1.0 }); setTimeout(() => a.play('ting', { volume: 0.75, rate: 1.12 }), 170); }
      else if (name === 'glider') { a.play('canvas', { volume: 0.75 }); a.play('whoosh', { volume: 0.3, rate: 0.8 }); }
      else if (name === 'jet') { a.play('match', { volume: 0.5, rate: 1.3 }); a.play('whoosh', { volume: 0.6, rate: 0.55 }); }
      else if (name === 'open') { a.play('chest_open', { volume: 0.8 }); }
      else if (name === 'loot') { a.play('treasure', { volume: 0.6 }); a.play('bag', { volume: 0.45 }); }
    };
    {
      // everything that can be played with (see src/game/play)
      this.play = new Play({
        world: this.world, player: this.player, input: this.input, audio: this.audio, assets, camera: this.camera,
        notify: (text) => this.hud.notify(this.touch.rewrite(text)), hour: () => this.sky.time, hurry: (h) => { this.sky.time = (this.sky.time + h) % 24; }, camYaw: () => this.rig.yaw, face: this.faceAt,
        viewHeight: () => this.viewHeight, day: () => this.weather.day, persist: !params.has('fresh'),
        pick: this.pick, lamp: (id, on) => this.lampGlow.light(id, on),
        freeMouse: this.freeMouse, takeMouse: this.takeMouse, touch: mobile || this.touch.active, mushrooms: this.mushrooms, basalt: this.basalt, valley: this.valley, sand: sandPages, first: () => !!this.first?.on,
        postcard: () => { void this.kept.then(() => { const p = this.album.list[0]; const v = this.journal.viewer; if (!p) { this.takeMouse(); return; } v.onClose = () => { v.onClose = () => {}; this.takeMouse(); }; v.show(p, true); }); },
        earTaken: () => this.player.character.look.flower || !!this.inventory.wornIn('ear'),
        whisper: (who, line, at) => { this.npcs?.voices.say(who, line, at, 0.8, 0.5); },
        mirror: { film: this.mirror, puffs: () => this.sail.puffs, paws: () => this.fauna?.pals.list.filter((q) => q.a.following && q.mode === 'land').map((q) => q.a) ?? [] },
        tea: { hill: this.tea, card: this.pick, puffs: () => this.sail.puffs },
        pottery: { puffs: () => this.sail.puffs, persist: !params.has('fresh') },
        village: { puffs: () => this.sail.puffs, people: () => this.npcs, sound: (name) => this.villas.onSound(name) },
      }, this.landmarks.spots, this.north, this.beaches.spots, this.strand);
      this.scene.add(this.play.group);
      this.lantern.boat = () => this.play.boats.ridden;
      this.play.turtles.light = () => this.lantern.on;
      this.play.fishing.pantry = this.play.bigNet.pantry = this.pantry;
      this.play.beach.gull.meal = () => ({ eating: this.snacks.tempting, share: this.snacks.share() });
      this.play.beach.easels.keep = (picture) => { void this.photo.keep(picture); };
      this.roast = new Roast({
        player: this.player, world: this.world, fire: this.campfire, pantry: this.pantry, card: this.pick, synth: this.play.synth, puffs: () => this.sail.puffs,
        sound: (name, volume, rate) => this.audio.play(name as ShotName, { volume, rate }), notify: (text) => this.hud.notify(this.touch.rewrite(text)),
        count: (what) => this.play.store.add(what), eat: (f) => { this.snacks.eatFish(f); },
      });
      this.interact.overlays.push((offer, hint) => this.roast.overlay(offer, hint));
      this.touch.addButton({ id: 'second', label: () => (this.roast.busy ? '取下来' : this.play.tea.canTake ? '起锅' : '放生'), code: 'KeyR', show: () => this.roast.canTake || this.play.tea.canTake || (this.play.fishing.canChoose && !this.pantry.full) });
      this.echo = new Echo(this.cave, this.player, this.play.synth, { get: (k) => this.play.store.get(k), add: (k) => { this.play.store.add(k); }, hush: (depth, hold) => this.audio.engine.duck(depth, hold) });
      this.play.piano.attach(this.villas, this.interact);
      this.villas.dressers.push(async (v) => { this.play.tea.furnish(v); }, (v) => this.play.pottery.furnish(v), (v) => this.play.village.furnish(v));
      this.villas.knock = (v, d, pl) => this.play.village.knock(v, d, pl);
      this.villas.elsewhere.add('坐到拉坯机前');
      this.play.guqin.attach(this.villas, this.interact);
      this.play.music.warmer = (o) => this.warm(o);
      this.villas.beside = (pl) => this.play.music.near(pl);
      this.touch.addAction('乐器', 'KeyI');
      this.touch.addButton({ id: 'tune', label: () => this.play.music.swap || '换乐器', code: 'KeyI', show: () => !!this.play.music.swap });
      this.play.study.attach(this.villas, this.interact);
      this.play.observatory.attach(this.villas);
      this.play.observatory.onKeep = (picture) => { void this.photo.keep(picture).then(() => this.hud.notify('这片星空存进相册了')); };
      this.play.study.onKeep = (picture) => { void this.photo.keep(picture).then(() => this.hud.notify('这幅字存进相册了')); };
      this.touch.addButton({ id: 'keys', label: () => (this.play.music.idle ? this.play.music.alone : '自己弹'), code: 'KeyR', show: () => this.play.piano.idle || this.play.guqin.idle || this.play.music.idle });
      this.play.huts.onMirror = () => this.menu.open('character');
      this.play.sundries.onDrink = () => this.snacks.eat('juice');
      this.play.beach.coolers.onDrink = () => this.snacks.eat('juice');
      this.snacks.spawn = (name) => this.play.models.spawn(name);
      this.play.fair.onFood = (what) => this.snacks.eat(what);
      this.play.sundries.onSkewer = () => { this.snacks.eat('skewer'); };
      this.play.sundries.onFruit = (what, n) => { this.interact.bag[what] += n; };
      this.interact.providers.push((pl, time) => this.play.offer(pl, time));
      this.campfire.beside = (pl) => { const m = this.play.music.near(pl); return m && m.d < 0.95 ? m.offer : null; };
      const drums = this.play.instruments;
      this.interact.deep.push((pl) => drums.offerDrums(pl, true));
      this.scene.add(drums.below); this.cave.keep.add(drums.below);
      // one post for each drum, set a little forward: the drummer stands half a metre behind and must not be lifted onto them
      for (const d of DRUMS_CAVE) for (const side of [-0.48, 0, 0.52]) {
        const x = d.x + Math.cos(d.yaw) * side + Math.sin(d.yaw) * 0.2, z = d.z - Math.sin(d.yaw) * side + Math.cos(d.yaw) * 0.2;
        this.cave.field.addSolid({ kind: 'rod', x, y: d.y! + 0.15, z, r: 0.2, h: 0, to: [x, d.y! + 0.8, z] });
      }
      this.interact.overlays.push((offer, hint) => { if (!this.cave.under.active || this.play.ride) this.play.overlay(offer, hint); });
      spots.resolve(this.campfire); this.play.week.spots(spots.named);
      this.npcs = new Islanders({
        world: this.world, player: this.player, models: this.play.models, audio: this.audio, camera: this.camera, spots, campfire: this.campfire,
        mobile, persist: !params.has('fresh'), likeness: this.likeness, happened: (what) => { this.play.store.add(what); },
        weather: this.weather, hour: () => this.sky.time, camYaw: () => this.rig.yaw, teaRows: () => this.tea.bushes, workplaces: (id) => (id === 'boat' ? [{ role: 'trader', at: SELLER, yaw: STALL.yaw }] : id === 'train' ? [{ role: 'driver', at: this.train.driver.pos, yaw: this.train.driver.yaw }] : this.villas.staff(id)), boards: (id) => this.villas.items(id, 'xiangqi_table')?.map((t) => stools(t.at, t.yaw)) ?? null, lampLight: (id, at, out) => this.villas.lampLight(id, at, out),
        ring: (at, who, holds) => this.play.instruments.ringBy(at, who, holds),
        newYear: NEW_YEAR.on, week: (day) => this.play.week.kindFor(day),
      });
      this.dining.onOrder = (at, building, dishes) => this.npcs.ordered(at, building, dishes);
      this.dining.foam.host = { store: this.play.store, sitter: () => this.fauna.pals.nearest(this.player.pos), proud: () => this.npcs.callOver(LATTE.who, LATTE.line, 16) };
      this.scene.add(this.npcs.group);
      this.play.week.npcs = this.npcs;
      if (this.play.show) { this.play.show.npcs = this.npcs; this.play.show.hourLength = () => (this.sky.timeScale > 0 ? this.sky.dayLength / 24 / this.sky.timeScale : 0); }
      this.play.pool.onEntry = (how) => this.npcs.judge(how);
      this.play.study.finger = () => this.npcs.byId('laozhong')?.character.bone('index_03_r') ?? null;
      this.play.piano.onOwn = (notes) => this.npcs.recital.heard(notes);
      this.villas.dressers.push(async (v) => { if (v.site.id === 'cafe') this.npcs.sitting.furnish(v); });
      this.play.bigNet.crew = this.npcs;
      this.interact.providers.unshift((pl) => this.play.bigNet.first(pl), (pl) => this.npcs.offer(pl));
      this.talk = new Talk({
        world: this.world, player: this.player, npcs: this.npcs, touch: mobile || this.touch.active, persist: !params.has('fresh'),
        hour: () => this.sky.time, bag: this.pantry, happened: (what) => this.play.store.get(what), count: (what) => this.play.store.add(what), extra: (n) => [...(n.def.id === 'huolang' && this.trade.isHere ? [{ kind: 'do' as const, text: '看看你的货', act: () => { this.talk.end(true); this.trade.openShop(); } }] : []), ...this.stories.chips(n), ...this.home.chips(n)], sizzle: (n) => this.play.synth.sizzle(n.pos.x, n.pos.y + 1, n.pos.z, 1), service: () => this.play.sundries.offer(this.player, this.time),
        setGoal: (goal) => this.atlas.setGoal(goal), notify: (text) => this.hud.notify(text),
        release: this.freeMouse, capture: this.takeMouse,
      });
      this.stories = this.tales(mobile, !params.has('fresh'));
      this.interact.providers.unshift((pl) => this.stories.offer(pl));
      this.interact.overlays.unshift((offer, hint) => this.stories.overlay(offer, hint));          // ahead of the next sip
      this.landmarks.taken = this.sites.taken = this.campfire.taken = this.play.music.taken = this.npcs.seated;
      let looked = -10;         // the camera follows a surfer only while nobody is turning it by hand
      this.surf = new Surf({
        world: this.world, player: this.player, audio: this.audio, synth: this.play.synth, models: this.play.models, store: this.play.store, tex: assets.tex, camera: this.camera,
        notify: (text) => this.hud.notify(this.touch.rewrite(text)), viewHeight: () => this.viewHeight,
        sign: (text, x, y, z, yaw, w, h) => this.dressing.label(text, x, y, z, yaw, w, h, { color: '#fff6e2' }),
        swingCam: (yaw, rate, dt) => {
          if (this.input.lookX || this.input.lookY) looked = this.time;
          if (this.time - looked < 1.6) return;
          this.rig.yaw += Math.atan2(Math.sin(yaw - this.rig.yaw), Math.cos(yaw - this.rig.yaw)) * (1 - Math.exp(-dt * rate));
        },
      });
      this.scene.add(this.surf.group);
      this.interact.providers.push((pl) => this.surf.offer(pl));
      this.interact.overlays.push((offer, hint) => { if (!this.cave.under.active) this.surf.overlay(offer, hint); });
      this.sail = new Sail({
        world: this.world, player: this.player, rig: this.rig, audio: this.audio, synth: this.play.synth, props: assets.props, store: this.play.store,
        notify: (text) => this.hud.notify(this.touch.rewrite(text)), hour: () => this.sky.time, openMap: () => this.atlas.open(),
        face: this.faceAt,
      });
      this.scene.add(this.sail.group);
      this.ocean.shipShape(SHIP_WATER);
      this.interact.providers.unshift((pl) => this.sail.offer(pl));
      this.interact.overlays.push((offer, hint) => this.sail.overlay(offer, hint));
      this.play.offShip = (p, r) => this.sail.offShip(p, r);
      this.villas.outsideLamp = (at, out) => this.sail.ship.lampAt(at, out);
      this.train = new Train({
        world: this.world, player: this.player, rig: this.rig, audio: this.audio, synth: this.play.synth, models: this.play.models, store: this.play.store, first: () => this.first.on,
        notify: (text) => this.hud.notify(this.touch.rewrite(text)), hour: () => this.sky.time,
        others: (each) => {
          for (const n of this.npcs.all) if (!n.hidden && !n.away && !n.carried) each(n.pos.x, n.pos.y, n.pos.z, 0.3);
          for (const v of this.vehicles.sites()) if (v.kind === 'car') each(v.x, this.world.groundAt(v.x, v.z, 60), v.z, 1.5);
          for (const b of this.bikes.list) if (b.parked && !b.in) each(b.sim.x, b.sim.y, b.sim.z, 0.8);
          for (const a of this.fauna.animals) if (a.placed) each(a.x, a.y, a.z, 0.4);
        },
      });
      { const n = this.npcs.byId('qinjie'); if (n) n.carried = this.train.driver; this.train.driver.act = (clip) => { if (n && n.cue?.clip !== clip) n.cue = clip ? { clip } : null; }; }
      this.scene.add(this.train.group);
      this.cable = new Cable({ world: this.world, player: this.player, rig: this.rig, audio: this.audio, synth: this.play.synth, models: this.play.models, store: this.play.store, notify: (t) => this.hud.notify(t) });
      this.scene.add(this.cable.group);
      this.interact.providers.unshift((pl) => this.cable.offer(pl));
      this.interact.providers.unshift((pl) => this.train.offer(pl));
      this.interact.overlays.push((offer, hint) => this.train.overlay(offer, hint));
      this.touch.addButton({ id: 'whistle', label: '汽笛', code: 'KeyQ', mode: 'hold', show: () => this.train.inCab });
      this.touch.addButton({ id: 'reverse', label: () => (this.train.lever > 0 ? '后退' : '前进'), code: 'KeyR', show: () => this.train.driving });
      this.trade = new Trader({
        world: this.world, player: this.player, rig: this.rig, audio: this.audio, synth: this.play.synth, mats: this.sail.mats, puffs: this.sail.puffs,
        inventory: this.inventory, store: this.play.store, group: this.sail.group, notify: (text) => this.hud.notify(this.touch.rewrite(text)), hour: () => this.sky.time, flowing: () => this.sky.timeScale > 0, rough: () => this.weather.pouring,
        merchant: () => this.npcs.byId('huolang'), warm: (o) => this.warm(o), release: this.freeMouse, capture: this.takeMouse, persist: !params.has('fresh'), lantern: (on) => this.lampGlow.light(STALL_LAMP, on),
      });
      { const n = this.npcs.byId('huolang'); if (n) n.away = true; }
      this.interact.providers.unshift((pl) => this.trade.offer(pl));
      openFacts(!params.has('fresh'));
      this.sea.lookOut({
        hour: () => this.sky.time, camera: this.camera, known: () => holds('whale'), seen: () => learn('whale'),
        watching: () => !this.menu.isOpen && !this.atlas.isOpen && !this.talk.isOpen && !this.play.reading && !this.tv.covers && !this.cave.under.active,
        lookout: () => {
          const p = this.player.pos, ship = this.sail.ship, lh = this.sites.lighthouse, self = this.first.on || Math.hypot(this.camera.position.x - p.x, this.camera.position.z - p.z) < 1.2 ? [] : [{ x: p.x, z: p.z, r: 0.5 }];
          if (ship.playerAboard) return { posts: self, near: 120, far: 230, size: 1.5, vx: Math.sin(ship.yaw) * ship.speed, vz: Math.cos(ship.yaw) * ship.speed };
          if (p.y > SUMMIT_DECK.y - 8 && Math.hypot(p.x - SUMMIT_DECK.x, p.z - SUMMIT_DECK.z) < 45) return { posts: self, near: 280, far: 640, size: 2.2, farSize: 3 };
          if (Math.hypot(p.x - lh.x, p.z - lh.z) < 9 && p.y > lh.y + LIGHTHOUSE.gallery - 2) return { near: 120, far: 250, size: 1.6, posts: [{ x: lh.x, z: lh.z, r: 1.15 }, ...self] };
          return null;
        },
        sound: (what, x, y, z) => this.play.synth[what](x, y, z),
      });
      this.sea.company({
        camera: this.camera, known: () => holds('bowMet'), seen: () => learn('bowMet'),
        boat: () => {
          const v = this.vehicles.riding, sail = this.sail.boats.on, ship = this.sail.ship;
          if (v?.kind === 'boat') return { x: v.sim.x, z: v.sim.z, yaw: v.sim.yaw, speed: v.sim.forward, stem: 3.3, beam: 1.15, go: 12, many: 5, high: 2, wide: 3.1, lead: 2.8, flank: [-6, 6.2], size: 1.2 };
          if (sail) return { x: sail.x, z: sail.z, yaw: sail.yaw, speed: sail.speed, stem: 2.2, beam: 0.85, go: 4.6, many: 5, high: 1.5, wide: 2.5, lead: 2.2, flank: [-3.5, 5], size: 1.1 };
          if (ship.playerAboard) return { x: ship.pos.x, z: ship.pos.z, yaw: ship.yaw, speed: ship.speed, stem: 17, beam: 3, go: 5.5, many: 5, high: 2.9, wide: 1.8, lead: 3.6, flank: [-15, 14], size: 1.3 };
          return null;
        },
        sound: (what, x, y, z, k) => {
          if (what === 'splash') this.audio.playAt(k > 0.8 ? 'splash_mid' : 'splash_small', x, y, z, 0.5 * Math.min(1, k), 5, 70);
          else this.play.synth[what === 'breath' ? 'puff' : 'chirp'](x, y, z, k);
        },
      });
      this.sea.remember({
        camera: this.camera, known: () => this.play.store.get('turtle.met') > 0, seen: (who) => { this.play.store.set('turtle.met', who); },
        who: () => this.play.turtles.guest.friend(!this.play.store.get('turtle.met')),
        free: () => !this.menu.isOpen && !this.atlas.isOpen && !this.talk.isOpen && !this.play.reading && !this.tv.covers && !this.cave.under.active,
        sound: (what, x, y, z, k) => { if (what === 'bubbles') this.audio.playAt('bubbles', x, y, z, 0.4 * k, 3, 30, 1.25); else { this.audio.playAt('bubbles', x, y, z, 0.3, 3, 20, 1.5); this.audio.playAt('chime', x, y, z, 0.16, 3, 20, 0.75); } },
      });
      this.slumber = new Slumber({ player: this.player, hour: () => this.sky.time, sleepTill: (h) => { if (h <= this.sky.time) this.weather.tomorrowNow(); this.sky.time = h; }, notify: (text) => this.hud.notify(this.touch.rewrite(text)) });
      this.towels = new Towels({ player: this.player, camera: this.camera, store: this.play.store, villas: this.villas });
      this.slumber.onDark = (night, own) => { if (own) this.home.asleep(night); if (night) { this.fauna.dawn(); this.towels.dawn(); } };
      this.slumber.words = (night) => this.home.morning(night);
      this.villas.onBed = () => this.slumber.lie('躺在床上');
      this.build = new Build({
        world: this.world, player: this.player, audio: this.audio, models: this.play.models, camera: this.camera, persist: !params.has('fresh'),
        notify: (text) => this.hud.notify(this.touch.rewrite(text)), camYaw: () => this.rig.yaw, hour: () => this.sky.time,
        onMirror: () => this.menu.open('character'), onDrink: () => this.snacks.eat('juice'), onBed: (post) => { this.play.beach.hats.peg = post; this.slumber.lie('躺在自己的床上', true); }, synth: this.play.synth, taken: this.npcs.seated,
        owned: (k) => ((GIFT_KINDS as string[]).includes(k) ? this.home.owns(k) : this.trade.has(k as TradeKind)),
        clear: (floors, plants) => { this.grass.setBare(floors); this.vegetation.clearUnder(plants); this.fauna?.makeRoom(plants); this.npcs.rebuilt(plants); },
        hud: document.getElementById('hud')!, barred: () => (this.cave.under.active ? '洞里盖不了房子，到外面的草地上去吧' : this.sail.ship.playerAboard ? '船上盖不了房子，上岸再盖吧' : ''),
        crowns: new Crowns(this.vegetation.instances, assets.props), parked: (x, z, r) => this.vehicles.list.some((v) => v.kind !== 'boat' && Math.hypot(v.sim.x - x, v.sim.z - z) < r) || this.bikes.list.some((b) => Math.hypot(b.sim.x - x, b.sim.z - z) < r),
        kept: () => [[sp.x, sp.z, 5], [START.x, START.z, 5], ...this.chests.list.filter((c) => c.y > this.world.surfaceTerrainAt(c.x, c.z) - 2).map((c): [number, number, number] => [c.x, c.z, 1.6])],
      });
      this.play.butterflies.meet(this.vegetation.instances);
      this.play.butterflies.perch = () => (this.gear.rig.shoulder.visible || this.fauna?.parrots.riding ? null : this.gear.rig.shoulder);
      this.scene.add(this.build.group);
      this.interact.providers.unshift((pl) => this.build.offer(pl));
      this.interact.overlays.push((offer, hint) => this.slumber.overlay(offer, hint));
      const b = this.build, t = this.touch;
      t.addAction('盖房子', 'KeyK');
      t.addButton({ id: 'place', label: () => (b.isPulling ? '拆掉' : '放置'), code: 'KeyF', show: () => b.active, accent: () => b.ready }, 'b');
      t.addButton({ id: 'turn', label: '旋转', code: 'KeyR', show: () => b.active && b.canTurn });
      t.addButton({ id: 'paint', label: '换色', code: 'KeyT', show: () => b.active && b.canPaint });
      t.addButton({ id: 'pull', label: () => (b.isPulling ? '返回' : '拆除'), code: 'KeyX', show: () => b.active });
      t.addButton({ id: 'undo', label: '撤销', code: 'KeyZ', show: () => b.active && b.canUndo });
      t.addButton({ id: 'built', label: '完成', code: 'KeyK', show: () => b.active });
    }
    {
      const pl = this.player, inv = this.inventory;
      this.football = new Football({
        world: this.world, player: pl, audio: this.audio, camera: this.camera, villas: this.villas, store: this.play.store,
        hour: () => this.sky.time, clock: () => this.sky.clock, camYaw: () => this.rig.yaw, look: (yaw, pitch) => { this.rig.yaw = yaw; this.rig.pitch = pitch; this.rig.snap(); },
        putAway: () => { if (inv.hand) inv.setHand(null); }, touch: () => this.touch.active,
      });
      this.interact.providers.unshift(() => this.football.offer());
      this.interact.overlays.push((_offer, hint) => this.football.overlay(hint));
      this.parlour = new Parlour({
        player: pl, camera: this.camera, audio: this.audio, villas: this.villas, store: this.play.store, rivals: this.npcs.boards, notify: (text) => this.hud.notify(this.touch.rewrite(text)),
        first: () => this.first.on, fov: () => this.fov, camYaw: () => this.rig.yaw, look: (yaw, pitch) => { this.rig.yaw = yaw; this.rig.pitch = pitch; this.rig.snap(); },
        wheel: (c, v, item) => new Throwing(c, v, item, this.play.pottery),
      });
      this.baths = new Baths({
        player: pl, villas: this.villas, world: this.world, audio: this.audio, camera: this.camera, first: () => this.first.on, camYaw: () => this.rig.yaw, notify: (text) => this.hud.notify(text),
        view: (yaw, pitch) => { this.faceTo = yaw; this.facePitch = pitch; },
      });
      this.scene.add(this.baths.group);
      this.interact.providers.unshift((who) => this.baths.offer(who));
      this.interact.overlays.unshift((offer, hint) => this.baths.overlay(offer, hint));
      this.interact.providers.unshift(() => this.parlour.offer());
      this.interact.overlays.unshift((offer, hint) => this.parlour.overlay(offer, hint));
      this.touch.addButton({ id: 'cuetip', label: () => this.parlour.tip, code: 'KeyR', show: () => !!this.parlour.tip });
      this.touch.addButton({ id: 'shoot', label: () => (this.football.charging ? '松开' : '射门'), code: 'KeyF', mode: 'hold', drag: true, show: () => this.football.playing && !inv.hand && !this.build.active, accent: () => this.football.inReach });
    }
    {
      // picking something up makes a little pop and shakes the leaves
      const notice = this.interact.onNotice;
      this.interact.onNotice = (text) => { notice(text); this.audio.play('pop', { volume: 0.6 }); this.audio.play('rustle', { volume: 0.3, variant: 1 }); };
      this.interact.onSay = notice;
      this.sea.dive.onNotice = notice;
      this.sea.rides.onNotice = notice;
      this.sea.dive.onSound = this.sea.rides.onSound = (name, volume, rate) => this.audio.play(name as ShotName, { volume, rate });
      this.snacks.onSay = notice;
      this.stacks.onSay = notice;
      this.interact.onSound = (name, volume, rate) => this.audio.play(name as ShotName, { volume, rate });
      this.villas.onSound = (name) => {
        const a = this.audio;
        if (name === 'splash') a.play('splash_small', { volume: 0.55, rate: 0.9 });
        else if (name === 'switch' || name === 'tv') a.play('switch', { volume: 0.6, rate: name === 'tv' ? 0.85 : 1 });
        else if (name === 'slide') a.play('door_slide', { volume: 0.45 });
        else if (name === 'shut') a.play('door_shut', { volume: 0.4 });
        else if (name === 'door') a.play('door_open', { volume: 0.4 });
        else a.play('knock', { volume: 0.3, rate: 0.85 });
      };
      this.snacks.onSound = this.interact.onSound;
      this.dining.onSay = notice;
      this.dining.onSound = this.interact.onSound;
      this.stacks.onSound = this.interact.onSound;
      for (const ball of this.balls) ball.onSound = (name, x, y, z, volume) => this.audio.playAt(name as ShotName, x, y, z, volume);
    }

    // things to drive: cars, helicopters, speedboats
    this.vehicles = new Vehicles(this.world, this.player, this.audio.engine);
    this.vehicles.setCanopy(new Canopy(assets, VEG_TYPES, this.vegetation.instances));
    this.scene.add(this.vehicles.group);
    this.vehicles.attach(this.interact);
    this.vehicles.addTouch(this.touch);
    this.vehicles.setShips((p, r) => this.sail?.offShip(p, r) ?? false);
    this.vehicles.onNotice = (text) => this.hud.notify(text);
    this.bikes = new Bikes(this.world, this.player, this.audio.engine, bikeStands, this.vehicles);
    this.scene.add(this.bikes.group);
    this.bikes.attach(this.interact);
    this.bikes.addTouch(this.touch);
    this.bikes.onNotice = (text) => this.hud.notify(text);
    this.bikes.ground = (at) => this.audio.surfaceAt(at, this.time);
    this.atlas.vehicleSource = () => [...this.vehicles.sites(), ...this.bikes.sites(), ...this.horses.sites(), ...this.play.sand.sites(), this.train.site(), ...this.home.site()];

    this.umbrella = new Umbrella(this.player, this.audio.engine, !params.has('fresh'));
    this.umbrella.onDrop = (x, y, z) => this.vehicles.puffs.emit(x, y, z, 0, -0.6, 0, 0.022, 0, 0.75, 0.75, 0.82, 0.97, 0.75, 0.1, 8);
    this.scene.add(this.umbrella.group);
    this.cave.keep.add(this.umbrella.group);

    // the horses of the ranch
    this.horses = new Horses(this.play.ctx, () => this.weather.day);
    this.scene.add(this.horses.group);
    this.horses.attach(this.interact);
    this.touch.addAction('吹哨叫马', 'KeyY');
    void this.horses.load();

    // animals on land and in the air; their prompts come last
    this.fauna = new Fauna({
      world: this.world, player: this.player, trees: this.trees, plants: this.vegetation.instances, bag: this.pantry, count: (what) => this.play.store.add(what), persist: !params.has('fresh'),
      notify: (text) => this.hud.notify(this.touch.rewrite(text)),
      sound: (name, x, y, z, volume) => this.audio.playAt(name as ShotName, x, y, z, volume, 5, 70),
      shoulder: this.gear.rig.shoulder, wearing: () => this.gear.rig.shoulder.visible, aside: () => !!this.parlour?.filming && this.player.character.headless,
      told: (what) => this.play.store.get(what), shell: () => this.sea.dive.gift(), carrier: () => this.carrier(),
      climbing: () => !!this.surf.riding || ['zip', 'rappel', 'basket'].includes(this.play.ride),
    });
    this.scene.add(this.fauna.group);
    this.cave.keep.add(this.fauna.group);          // parrot, dog and cat come along underground
    this.interact.providers.unshift((pl) => this.fauna.gift(pl));
    this.interact.providers.push((pl) => this.fauna.offer(pl));
    void this.fauna.load();
    this.interact.providers.push(() => this.play.beach.kites.late(), (pl, time) => this.play.week.last.offer!(pl, time));        // last: a kite in the air can be wound in wherever nothing else is on offer

    this.album = new Album(!params.has('fresh'));
    this.photo = this.camcorder(canvas, mobile);
    this.home = new Home({
      build: this.build, world: this.world, player: this.player, camera: this.camera, npcs: this.npcs, talk: this.talk, album: this.album, bag: this.pantry, synth: this.play.synth, audio: this.audio,
      weather: this.weather, models: this.play.models, hour: () => this.sky.time, notify: (text) => this.hud.notify(this.touch.rewrite(text)), words: (text) => this.touch.rewrite(text),
      photo: () => { if (this.handy) this.photo.open(); }, release: this.freeMouse, capture: this.takeMouse, mobile, persist: !params.has('fresh'),
    });
    this.journal = new Journal({
      album: this.album, persist: !params.has('fresh'),
      photo: () => { this.menu.close(); if (this.handy) this.photo.open(); else this.hud.notify('现在腾不出手拍照'); },
      mark: (goal) => this.atlas.setGoal(goal), notify: (text) => this.hud.notify(text),
      sound: (name) => this.audio.play(name, { volume: name === 'page' ? 0.4 : 0.25, rate: name === 'page' ? 1.1 : 1.5 }),
    });
    this.stories.add(new Lagoon(this.stories.ctx, this.stories, this.album, !params.has('fresh'), () => {}));
    addSections(this.journal, this);
    // rain, lightning, rainbow, shooting stars
    this.rain = new Rain(mobile);
    this.skyLights = new SkyLights(this.world);
    this.roofs = new Roofs(this.renderer, () => [scenery.group, this.dressing.group, this.villas.group, this.places.group, this.props.group, this.sail.group, this.build.group, this.vehicles.group, this.train.group, this.cable.group]);
    this.glory = new Glory(this.world);
    this.scene.add(this.rain.group, this.skyLights.group, this.glory.mesh);
    this.weather.onNight.push((what) => {
      if (what && this.renderEnabled && this.weather.mode === 'auto') this.hud.notify(what === 'meteors' ? '今晚有流星雨，抬头看看' : '今晚的海浪在发光，去水边走走');
    });
    this.skyLights.onThunder = (far, at) => { this.audio.thunder(far, at); this.npcs?.thunder(Math.min(8, far / 343)); };

    // optional URL overrides (used for screenshots and debugging)
    if (params.has('weather')) this.weather.ask(params.get('weather') as WeatherKind, 1e9);
    if (params.has('t')) this.sky.time = Number(params.get('t'));
    if (params.has('pos')) { const [x, z] = params.get('pos')!.split(',').map(Number); this.player.teleport(x, z); this.rig.yaw = this.player.yaw = 0; this.rig.pitch = 0.2; }
    if (params.has('yaw')) this.rig.yaw = Number(params.get('yaw'));
    if (params.has('pitch')) this.rig.pitch = Number(params.get('pitch'));
    if (params.has('dist')) this.rig.dist = Number(params.get('dist'));
    if (this.frozenTime) this.sky.timeScale = 0;
    if (params.has('nohud')) this.hud.setVisible(false);
    if (params.has('face')) this.player.yaw = Number(params.get('face'));
    if (params.has('cam')) this.debugCam = params.get('cam')!.split(',').map(Number);

    window.addEventListener('resize', () => this.resize());
    this.resize();

    // (the balloon's basket is drawn by itself for its shadow on the clouds, see castGlory)
    joinMoving(this.scene, this.play.group, [this.play.balloon?.basket]); joinMoving(this.scene, this.chests.group); joinMoving(this.scene, this.stacks.group);

    // an error in one of these must not stop the others
    guardAll(this, '', ['renderer', 'input', 'idle', 'world', 'settings', 'post']);
    for (const [name, group] of Object.entries({ play: this.play, sea: this.sea, sail: this.sail, train: this.train, cable: this.cable, cave: this.cave })) guardAll(group, `${name}.`, ['world', 'player', 'host', 'audio']);
    guard('player.touch', this.player.touch);
  }

  /** 居民的心愿 (src/game/stories). */
  private song!: Song;
  private tales(mobile: boolean, persist: boolean): Stories {
    const { play, npcs, talk } = this;
    const stories = new Stories({
      ...play.ctx, weather: this.weather, npcs, scene: new Scene(npcs, this.player), print: new Print(), touch: mobile || this.touch.active,
      tell: (said, line, only, typed) => talk.tell(said, line, only, typed), leave: () => talk.end(true), talk: (who) => { const n = npcs.byId(who); if (n) talk.start(n); }, inside: () => this.first.on && !talk.isOpen,
      below: (on) => { this.cave.keep[on ? 'add' : 'delete'](npcs.group); },
    }, persist, (id) => talk.met(id));
    stories.add(new Ring(stories.ctx, stories, (...a) => play.fireworks.launch(...a)));
    stories.add(new Glow(stories.ctx, stories), this.song = new Song(stories.ctx, stories), new Latte(stories.ctx, stories, this.dining, this.pick), new Tunnel(stories.ctx, stories));
    return stories;
  }

  /** The player's camera (O): what it needs from the rest of the game. */
  private camcorder(canvas: HTMLElement, mobile: boolean): PhotoMode {
    let hadMouse = false;
    this.guests = new Guests({
      world: this.world, fauna: this.fauna, store: this.play.store, person: (id) => this.npcs.byId(id), hour: () => this.sky.time, time: () => this.time,
      outdoors: () => !this.cave.under.active && this.player.state !== 'swim' && !this.villas.zoneName(this.player.pos),
    });
    const page = document.documentElement.classList, kind = (id: string) => (id === 'dog' || id === 'cat' ? 'pet' : 'animal');
    const photo = new PhotoMode({
      world: this.world, player: this.player, camera: this.camera, renderer: this.renderer, post: this.post, album: this.album, mobile,
      touch: () => this.touch.active, hour: () => this.sky.time, time: () => this.time, inside: () => this.first.on,
      hold: (code, down) => this.input.setKey(code, down),
      clip: (o, d, max) => Math.min(this.world.sight(o, d, max), this.cave.under.active ? this.cave.under.free(o, d, max) : this.rig.clip!(o, d, max)),
      subjects: (at, reach) => {
        const out: Subject[] = [];
        for (const n of this.npcs.all) if (n.about && n.pos.distanceToSquared(at) < reach * reach) out.push({ id: n.def.id, kind: 'person', name: n.persona.name, head: n.headAt(new THREE.Vector3()), r: 0.32, pose: n.poses(at) ? () => n.gesticulate('耶') : undefined });
        this.fauna.around(at, reach, (id, name, head, r) => out.push({ id, kind: kind(id), name, head: head.clone(), r }));
        return out;
      },
      where: (x, z) => {
        const at = this.player.pos, zone = this.cave.zoneName(at) ?? this.world.meta.zoneNames[this.world.zoneAt(x, z)], near = this.cave.under.active ? null : POIS.filter((p) => p.built && p.kind !== 'spawn').map((p) => ({ p, d: Math.hypot(p.x - x, p.z - z) })).sort((a, b) => a.d - b.d)[0];
        const poi = near && near.d < 24 ? near.p : null;
        return { poi: poi?.id ?? '', place: this.villas.placeName(at) ?? poi?.name ?? zone, zone };
      },
      weather: () => (this.weather.rainbow > 0.35 ? 'rainbow' : this.weather.happening || this.weather.kind),
      emote: (clip) => this.emotes.do(clip), canEmote: () => this.emotes.ready && !this.play.ride,
      sound: (name) => {
        const a = this.audio;
        if (name === 'shutter') this.play.synth.shutter();
        else if (name === 'open' || name === 'close') a.play('switch', { volume: 0.4, rate: name === 'open' ? 1.25 : 0.95 });
        else a.play('pop', { volume: 0.28, rate: 1.7 });
      },
      resize: () => this.resize(),
      opened: () => {
        this.wheel.close();
        this.first.set(false, false);
        this.input.loose = true; hadMouse = !!document.pointerLockElement;
        if (hadMouse) document.exitPointerLock();
        page.add('photo');
        this.npcs.lens = faunaLens.at = this.camera.position;
      },
      closed: () => {
        this.npcs.lens = faunaLens.at = null;
        page.remove('photo');
        this.input.loose = false; this.input.setKey('Space', false); this.input.setKey('KeyC', false);
        this.player.character.root.visible = true;
        this.camera.fov = this.fov; this.applyViewShift(); this.camera.updateProjectionMatrix();
        this.first.set(this.settings.data.view === 'first', false);
        this.rig.snap();
        if (hadMouse && !this.menu.isOpen && !this.touch.active) this.canvas.requestPointerLock?.()?.catch?.(() => {});
      },
      view: (p) => this.journal.viewer.show(p),
      guests: this.guests,
    }, canvas);
    this.touch.addAction('拍照', 'KeyO');
    this.touch.addAction('撑伞', 'KeyU');        // in the rain it has a button of its own
    this.touch.onCamera = () => this.input.tap('KeyO');
    return photo;
  }

  /** Can the camera be brought out now? */
  private get handy(): boolean { return !this.build.active && !this.places.scoping && !this.play.gomoku.busy && !this.play.sand.busy && !this.parlour.busy && !this.first.switching && !this.portrait; }

  /** To the start of the journey: on the sand, looking out over the bay with the ship and the arch in view. */
  private toStart(): void {
    this.player.teleport(START.x, START.z);
    this.rig.yaw = START.look; this.rig.pitch = START.pitch;
    this.player.yaw = START.look + Math.PI;
    this.rig.snap();
  }

  /** Height of the picture in pixels, for whatever is drawn as points: a photo is often larger than the window. */
  private get viewHeight(): number { return this.photo?.height || this.renderer.domElement.height; }

  /** The field of view of whichever view is in use. */
  private chest = new THREE.Vector3();
  private get fov(): number { return this.first.on ? this.settings.data.fovFirst : this.settings.data.fov; }

  private applySettings(d: SettingsData): void {
    this.rig.sensitivity = d.sensitivity;
    this.rig.invertY = d.invertY;
    this.player.autoClimb = d.autoClimb;
    this.hud.showFps = d.showFps;
    this.hud.setHelp(d.showHelp);
    this.first.fov = d.fovFirst; this.first.motion = d.headMotion ? 0.35 : 0;
    this.first.set(d.view === 'first' && !this.portrait && !this.photo?.isOpen, this.running && !this.menu.isOpen);
    this.touch.setView(d.view === 'first');
    if (this.camera.fov !== this.fov && !this.first.switching && !this.photo?.isOpen) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
    this.baseTimeScale = d.dayMinutes > 0 && !this.frozenTime ? 1 : 0;
    this.sky.dayLength = Math.max(1, d.dayMinutes) * 60;
    this.weather.dayMinutes = d.dayMinutes; this.weather.mode = d.weather;
    if (this.sky.timeScale <= 1) this.sky.timeScale = this.baseTimeScale;
    // fixed quality levels pin resolution, plant density and shadow detail; "auto" lets the frame rate decide
    const dpr = Math.min(window.devicePixelRatio || 1, Number(this.params.get('dpr')) || 2), mobile = this.touch.mobile;
    this.adaptive = d.quality === 'auto';
    if (!this.ladder.length) {
      this.ladder = qualityLadder(this.maxPixelRatio, mobile);
      // start where the last visit ended up, so a slow device is not slow again for the first minute of every visit
      const saved = Number(localStorage.getItem(LEVEL_KEY) ?? NaN);
      this.level = Number.isFinite(saved) && !this.params.has('fresh') ? THREE.MathUtils.clamp(Math.round(saved), 0, this.ladder.length - 1) : mobile ? Math.max(0, this.ladder.findIndex((q) => q.pixelRatio <= 1 && q.detail <= 0.7)) : 0;
    }
    this.applyQuality(
      d.quality === 'low' ? { pixelRatio: Math.min(dpr, 0.8), detail: 0.4, shadowMap: mobile ? 1024 : 1536, shadowEvery: 2 }
        : d.quality === 'medium' ? { pixelRatio: Math.min(dpr, mobile ? 1.25 : 1), detail: 0.7, shadowMap: 2048, shadowEvery: 1 }
          : d.quality === 'high' ? { pixelRatio: dpr, detail: 1, shadowMap: mobile ? 2048 : 4096, shadowEvery: 1 }
            : this.ladder[this.level]);
  }

  private applyQuality(q: QualityStep): void {
    if (q.detail !== this.detail) {
      this.detail = q.detail;
      this.grass.setDensity(q.detail);
      this.sea?.setDetail(q.detail);
      this.rain?.setDetail(q.detail);
      if (this.fauna) this.fauna.detail = q.detail;
      this.vegetation.drawDistanceScale = 0.55 + 0.45 * q.detail;
    }
    const sh = this.sky.sun.shadow;
    if (sh.mapSize.x !== q.shadowMap) { sh.mapSize.set(q.shadowMap, q.shadowMap); sh.map?.dispose(); sh.map = null; }
    this.shadowEvery = q.shadowEvery;
    if (q.pixelRatio !== this.pixelRatio) { this.pixelRatio = q.pixelRatio; this.resize(); }
  }

  /**
   * Show the character from the front, beside a docked menu, for pages that preview it (looks, outfits).
   * Ends by itself when the menu closes.
   */
  setPortraitMode(on: boolean): void {
    if (on === this.portrait) return;
    this.portrait = on;
    this.menu.el.classList.toggle('docked', on);
    this.first.set(this.settings.data.view === 'first' && !on, false);       // nobody can look at their own face
    this.camera.fov = this.fov; this.camera.updateProjectionMatrix();
    if (!on) this.rig.snap();
  }

  /**
   * The handbook covers the right side of the screen. The picture slides left by half of that,
   * so the character stands in the middle of what is still visible, whatever the size of the screen.
   */
  private slideView(dt: number): void {
    const want = this.menu.isOpen ? Math.round(this.menu.cover / 2) : 0;
    if (want === this.viewShift) return;
    const next = this.viewShift + (want - this.viewShift) * (1 - Math.exp(-dt * 9));
    this.viewShift = Math.abs(want - next) < 0.5 ? want : next;
    this.applyViewShift();
  }

  private applyViewShift(): void {
    const w = window.innerWidth, h = window.innerHeight;
    if (this.viewShift > 0) this.camera.setViewOffset(w, h, this.viewShift, 0, w, h);
    else if (this.camera.view) this.camera.clearViewOffset();
  }

  resize(): void {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyViewShift();
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h, this.pixelRatio);
    if (this.photo?.isOpen) this.photo.layout();
  }

  /** Fly in from the sea. Only from the start on the beach: with `?pos=` or `?cam=` one is somewhere else on purpose. */
  arrive(): void {
    if (!this.flies) return;
    this.villas.hold = true;                  // the houses farther off are loaded once it has landed
    this.arrival.play(() => { this.villas.hold = false; });
  }
  private get flies(): boolean { return this.arrival.wanted && !this.first.on && !['pos', 'cam'].some((k) => this.params.has(k)); }

  /**
   * Draws a few pictures from along the opening flight while the splash is still up, so that whatever comes into being
   * the first time something is seen from there (grass, far models, shadows) does so before the flight and not in it.
   */
  async rehearse(progress: (f: number) => void = () => {}): Promise<void> {
    if (!this.flies) return;
    try {
      for (let i = 0; i <= 7; i++) { this.arrival.still = i / 7; this.step(0.016); progress(i / 7); await settled(this.renderer); }
    } finally { this.arrival.still = -1; }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      requestAnimationFrame(loop);        // asked for first: an error in one frame must not be the end of all of them
      // (the first frame's time can lie before the moment the game was started)
      const dt = THREE.MathUtils.clamp((now - this.last) / 1000, 0, 0.05);
      this.last = now;
      this.step(dt, true);
    };
    requestAnimationFrame(loop);
  }

  /** How dark it is where the player walks: at night, or underground. */
  private get dark(): number { return Math.max(this.lampGlow.night, this.cave.depth); }

  /** L lights the lantern on foot (in a vehicle it is the headlights), and the first time it is dark somebody says so. */
  private lightKey(dt: number, hands: Input | null): void {
    const p = this.player, l = this.lantern, free = !!hands && !p.frozen && p.state !== 'ride' && !this.play.gomoku.busy && !this.play.sand.busy && !this.play.lookout?.busy && !this.parlour.busy;
    if (free && hands!.hit('KeyL')) l.toggle();
    if (p.state !== 'ride' ? free : !!hands && !!this.bikes.riding) this.umbrellaKey(dt, hands!);
    if (this.lampHint > 0 && free && !l.used && this.dark > 0.75 && (this.lampHint -= dt) <= 0) this.hud.notify(this.touch.rewrite('天黑了 · 按 L 点亮提灯'));
  }
  /** U opens the umbrella and folds it; in the first rain somebody says so. */
  private umbrellaKey(dt: number, hands: Input): void {
    const u = this.umbrella, p = this.player.pos;
    if (hands.hit('KeyU') && this.player.state !== 'swim' && !this.play.ride) {
      u.toggle();
      if (u.on && this.inventory.hand === 'ropegun') this.inventory.setHand('ropegun');      // (one right hand)
    } else if (u.on && this.first.armed) u.toggle(false);
    if (this.rainHint > 0 && !u.used && this.weather.pouring && this.cave.depth < 0.1 && this.roofs.cover(p.x, p.y, p.z) < 0.3 && (this.rainHint -= dt) <= 0) this.hud.notify(this.touch.rewrite('下雨了 · 按 U 撑伞'));
  }
  private rainHint = 5;
  /** how much of the sky over the player a roof keeps out, 0 to 1 (known while anything is wet) */
  private shelter = 0;

  /** Seconds in the dark until the lantern is mentioned to a player who has never used it. */
  private lampHint = 6;

  /** The lamps along the trails shine on people, animals, boats and loose things as well; the villas have their own light baked in. Before anything is drawn. */
  lightUp(): void {
    const indoors = new Set<THREE.Object3D>();
    this.villas.group.traverse((o) => { indoors.add(o); });
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (m && !indoors.has(o)) for (const x of Array.isArray(m) ? m : [m]) takeLampLight(x); });
  }

  /** What has to happen around the drawing of the shadow map. */
  private wrapShadowMap(): void {
    const sm = this.renderer.shadowMap, draw = sm.render;
    sm.render = (lights, scene, camera) => {
      this.shadowCull.begin(camera, this.shadowEvery > 1);
      // the plants' shadow casters are a set of their own, drawn only into the shadow map (see Vegetation.casters)
      this.vegetation.casters.visible = true;
      this.npcs.shadow(true);
      draw.call(sm, lights, scene, camera);
      this.npcs.shadow(false);
      this.vegetation.casters.visible = false;
    };
  }

  /**
   * Draw everything there is once, in small steps (render/prewarm.ts), so that every shader is compiled
   * and every mesh and texture is on the graphics card before play starts. Without it the game stops for a moment
   * the first time something appears: a tool, an effect, a building on the far side of the island.
   * Lights keep their state, because the number of lights is part of every lit shader. For the same reason a light
   * must never be shown or hidden during play (dim it to 0 instead): that rebuilds every shader in the game.
   */
  async prewarm(progress: (f: number) => void = () => {}): Promise<void> {
    this.unwarmed = false;
    forgetCoarser();
    const undo: (() => void)[] = [];
    // things that only enter the scene when they are used
    const guests = new THREE.Group();
    for (const o of this.snacks.warm()) if (!o.parent) guests.add(o);
    guests.add(this.roast.stick);
    guests.position.copy(this.player.pos);
    this.scene.add(guests);
    this.lightUp();
    undo.push(() => { guests.clear(); this.scene.remove(guests); });
    undo.push(this.sea.warm(), this.build.warm(), this.home.warm(), this.npcs.warm());
    undo.push(this.fauna.warm(), this.horses.warm());
    const lit = new Set<THREE.Object3D>();
    this.scene.traverseVisible((o) => { if ((o as THREE.Light).isLight) lit.add(o); });
    let dark = 0;
    this.scene.traverse((o) => {
      if ((o as THREE.Light).isLight) {
        if (!lit.has(o)) dark++;
        if (o.visible && !lit.has(o)) { o.visible = false; undo.push(() => { o.visible = true; }); }
        return;
      }
      if (!o.visible) { o.visible = true; undo.push(() => { o.visible = false; }); }
      if (o.frustumCulled) { o.frustumCulled = false; undo.push(() => { o.frustumCulled = true; }); }
    });
    if (dark) console.warn(`[prewarm] ${dark} light(s) are hidden; showing one during play recompiles every shader. Keep lights visible and set their intensity to 0 instead.`);
    this.vegetation.warm();
    await this.roofs.draw(this.player.pos);
    this.castGlory([...this.vehicles.group.children, ...this.bikes.group.children, this.play.balloon?.basket]);
    for (const t of this.grass.mesh.children) t.visible = true;
    this.post.warm();
    try { await drawInSteps(this.renderer, this.scene, this.camera, this.post.composer.renderTarget1, progress); }
    finally { for (const fn of undo) fn(); }
  }

  /** what carries the player at the moment */
  private carrier(): Carrier | null {
    if (this.bikes.carrier) return { kind: 'bike', object: this.bikes.carrier };
    if (this.horses.back) return { kind: 'horse', object: this.horses.back };
    const v = this.vehicles.riding, row = this.play.boats.ridden, bamboo = this.play.river.ridden ?? this.play.lake.raft.ridden, sail = this.sail.boats.on, air = this.play.balloon?.ridden, coach = this.train.carriage;
    if (this.cable.carriage) return { kind: 'cable', object: this.cable.carriage, other: this.cable.twin };
    if (this.play.fair.carriage) return this.play.fair.carriage;
    if (coach) return { kind: this.train.aboard < 2 ? 'tender' : 'train', object: coach };
    if (v?.model) return { kind: v.kind === 'boat' ? 'speedboat' : v.kind, object: v.model.root };
    return row ? { kind: 'rowboat', object: row } : sail ? { kind: 'dinghy', object: sail.mesh } : air ? { kind: 'balloon', object: air } : bamboo ? { kind: 'raft', object: bamboo } : null;
  }

  /** A misty morning for it? The first time surely, later on two in five. */
  private gloryToday(): number {
    const first = this.play.store.get('glory.day'), day = this.weather.day;
    return !this.play.store.get('glory.seen') || day === first || (day * 7 + 3) % 5 < 2 ? 1 : 0;
  }

  /** The shadow on the cloud (see Glory): the player from head to foot, and whatever carries them. */
  private castGlory(more: (THREE.Object3D | undefined)[] = []): void {
    const c = this.player.character, headless = c.headless, shown = c.root.visible, on = this.carrier();
    const [reach, show] = this.player.gliding ? [7.5, 0.52] : !on ? [2.3, 0.3] : on.kind === 'balloon' ? [19, 0.52] : on.kind === 'heli' ? [7, 0.44] : [4.5, 0.36];
    c.headless = false; c.root.visible = true;
    try { this.glory.draw(this.renderer, { things: [c.root, on?.object, ...more].filter((o): o is THREE.Object3D => !!o), reach, show }); }
    finally { c.headless = headless; c.root.visible = shown; }
  }

  /** the picture taken last is in the album */
  private kept: Promise<void> = Promise.resolve();
  /** Draw the picture that is being taken once more, sharp enough to keep even where the game runs on few pixels, and hand it over. */
  private snapshot(): void {
    const own = this.pixelRatio, el = this.renderer.domElement;
    const want = Math.min(3, Math.max(own, 1000 / Math.max(1, el.clientHeight || window.innerHeight)));
    if (want > own * 1.1) { this.pixelRatio = want; this.resize(); }
    this.post.render(0);
    this.play.lookout!.take(el);
    this.kept = this.photo.keep(el);
    if (this.pixelRatio !== own) { this.pixelRatio = own; this.resize(); this.post.render(0); }
  }

  /** What somebody at an easel has before them: one frame through their eyes, without them in it, and then the screen's own again. */
  private sketch(): void {
    const { easels } = this.play.beach, w = easels.wish!, cam = this.camera, at = cam.position.clone(), turn = cam.quaternion.clone(), { fov } = cam, body = this.player.character.root, tools = easels.tools;
    cam.position.set(w.x, w.y, w.z); cam.rotation.set(-0.035, w.yaw + Math.PI, 0, 'YXZ'); cam.fov = 48; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const seen = body.visible; body.visible = tools.visible = false;
    pass.drawing = true;
    try { this.post.render(0); easels.take(this.renderer.domElement); } finally {
      pass.drawing = false; body.visible = seen; tools.visible = true;
      cam.position.copy(at); cam.quaternion.copy(turn); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    }
    this.post.render(0);
  }

  /** The camera beside the coaster's first drop: one frame of the player's face in the front of the train, kept in the album. */
  private ridePhoto(): void {
    const c = this.play.fair.coaster, w = c.wish!, cam = this.camera, at = cam.position.clone(), turn = cam.quaternion.clone(), { fov } = cam, who = this.player.character, bare = who.headless;
    c.wish = null;
    cam.position.copy(w.at); cam.up.copy(w.up); cam.lookAt(w.to); cam.up.set(0, 1, 0); cam.fov = 42; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    who.headless = false; pass.drawing = true;
    try { this.post.render(0); this.kept = this.photo.keep(this.renderer.domElement); } finally {
      pass.drawing = false; who.headless = bare;
      cam.position.copy(at); cam.quaternion.copy(turn); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    }
    this.post.render(0);
  }

  /** Let go of the mouse for a panel with things to click, and take it back when the panel closes. */
  private hadMouse = false;
  private freeMouse = (): void => { this.hadMouse = !!document.pointerLockElement; if (this.hadMouse) document.exitPointerLock(); };
  private takeMouse = (): void => { if (this.hadMouse && !this.touch.active) this.renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); };

  /** Prepare a model that was loaded during play, so that showing it does not stall the game (see render/warm.ts). */
  warm(obj: THREE.Object3D, more?: THREE.Texture[]): Promise<void> {
    if (this.unwarmed) return Promise.resolve();        // the warm-up pass is still to come and takes care of it
    return warmObject(this.renderer, this.scene, this.camera, obj, this.post.composer.renderTarget1, more);
  }

  /**
   * The player alone, as they are at this moment, seen from a little way off: `turn` beside the way they face, `metres` high.
   * Drawn by the scene's own lights and programs (a layer of its own leaves everything else out), so nothing is compiled for it.
   */
  readonly likeness = async (turn: number, w: number, h: number, metres: number): Promise<Uint8Array> => {
    const r = this.renderer, p = this.player, body = p.character, L = 29, far = 9, yaw = p.yaw + turn, on: THREE.Object3D[] = [];
    this.shot ??= new THREE.WebGLRenderTarget(w, h);
    const target = this.shot, cam = new THREE.PerspectiveCamera(2 * THREE.MathUtils.radToDeg(Math.atan(metres / 2 / far)), w / h, 1, 20);
    cam.position.set(p.pos.x + Math.sin(yaw) * far, p.pos.y + metres * 0.46 + 0.7, p.pos.z + Math.cos(yaw) * far);
    cam.lookAt(p.pos.x, p.pos.y + metres * 0.46, p.pos.z);
    cam.updateMatrixWorld(); cam.layers.set(L);
    this.scene.traverse((o) => { if ((o as THREE.Light).isLight) { o.layers.enable(L); on.push(o); } });
    body.root.traverse((o) => { if (o.layers.isEnabled(0)) { o.layers.enable(L); on.push(o); } });
    const headless = body.headless, shown = body.root.visible, shadows = r.shadowMap.autoUpdate, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), back = this.scene.background;
    body.headless = false; body.root.visible = true; r.shadowMap.autoUpdate = false; this.scene.background = null;
    try {
      r.setRenderTarget(target); r.setClearColor(0, 0); r.clear();
      r.render(this.scene, cam);
    } finally {
      r.setRenderTarget(null); r.setClearColor(clear, alpha);
      body.headless = headless; body.root.visible = shown; r.shadowMap.autoUpdate = shadows; this.scene.background = back;
      for (const o of on) o.layers.disable(L);
    }
    const px = new Uint8Array(w * h * 4);
    await r.readRenderTargetPixelsAsync(target, 0, 0, w, h, px);
    return px;
  };
  private shot: THREE.WebGLRenderTarget | null = null;

  /** What the player's body notices: water, fire, height, a view (see Moods). */
  private feel(dt: number, free: boolean): void {
    const p = this.player.pos;
    if (this.frame % 6 === 0) {
      const top = this.world.ceilingAt(p.x, p.z, 0.3, p.y), f = this.campfire;
      Object.assign(this.around, {
        hour: this.sky.time, water: this.world.waterAt(p.x, p.z, this.time, p.y) - p.y, inside: top < p.y + 7 || this.cave.under.active,
        fire: f.lit && Math.hypot(p.x - f.at.x, p.z - f.at.z) < 3.4 && Math.abs(p.y - f.at.y) < 2, view: VIEWS.some((v) => Math.hypot(p.x - v.x, p.z - v.z) < 14),
      });
    }
    this.moods.update(dt, this.around, free);
  }

  /** Advance and render one frame. Exposed so tests can step deterministically. */
  step(dt: number, adaptive = false): void {
    try { this.advance(dt); } catch (e) { trouble('frame', e); this.input.endFrame(); }
    try { this.draw(dt); } catch (e) { trouble('picture', e); }
    if (adaptive && this.adaptive && !this.atlas.isOpen && !this.menu.isOpen && !this.photo.isOpen) this.adapt(); else this.pace.pause();
  }

  /** Everything that happens in a frame. */
  private advance(dt: number): void {
    this.time += dt;
    this.frame++;
    const input = this.input;
    this.photo.prepare();
    this.journal.update(dt);
    const inMenu = this.menu.isOpen;
    if (this.trade.ui.isOpen && (input.take('Tab') || input.take('KeyM'))) this.trade.ui.close();
    if (this.home.isOpen && (input.take('Tab') || input.take('KeyM'))) this.home.close();
    this.home.control(input);
    if (input.hit('Tab') && !this.tv.isOpen && !this.journal.viewer.isOpen && !this.play.reading) { this.photo.close(); this.talk.end(true); this.atlas.close(); if (inMenu) this.menu.close(); else this.menu.open(); }
    if (!this.menu.isOpen && !this.tv.isOpen && !this.photo.isOpen && !this.journal.viewer.isOpen && !this.play.reading && input.hit('KeyM')) this.atlas.toggle();
    // the open map takes the keyboard and the pointer, like a menu
    const covered = this.menu.isOpen || this.atlas.isOpen || this.talk.isOpen || this.tv.isOpen || this.journal.viewer.isOpen || this.play.reading || this.trade.ui.isOpen || this.home.isOpen;
    if (this.photo.isOpen && this.menu.isOpen) this.photo.close();
    if (this.photo.isOpen) { if (!covered) this.photo.control(input); } else if (!covered && input.hit('KeyO')) { if (this.handy) this.photo.open(); else this.hud.notify('现在腾不出手拍照'); }
    // while a picture is composed the island goes on, but the keys are the camera's
    const paused = covered || this.photo.isOpen;
    if (!paused) {
      if (input.hit('KeyH')) this.settings.set('showHelp', !this.settings.data.showHelp);
      if (input.hit('F3')) this.settings.set('showFps', !this.settings.data.showFps);
      if (input.hit('KeyY') && !this.build.active && !this.play.ride) this.horses.blow();
      if (input.hit('KeyP') && !this.places.scoping) this.settings.set('view', this.settings.data.view === 'first' ? 'third' : 'first');
      if (input.hit('KeyT') && !this.build.active) this.sky.timeScale = this.sky.timeScale > 1 ? this.baseTimeScale : 60;
    }

    this.cave.track(this.player.pos, this.player.state === 'ride');      // first: from here on the world answers for the cave when the player is in it
    this.build.control(paused ? null : input);
    // the builder has the keys to itself, except for walking and jumping
    const hands = paused || this.build.active ? null : input;
    this.wheel.update(hands);
    this.pick.update(hands);
    this.interact.update(hands, this.time, this.sky.time);
    this.emotes.update(dt);
    this.feel(dt, !paused && !this.build.active && !this.first.on && !this.portrait && !this.wheel.isOpen);
    if (this.build.active) { this.interact.prompt = null; this.interact.hint = this.build.hint; }
    this.gear.update(dt, this.player.state === 'ride' || this.play.gomoku.busy || this.play.sand.busy || this.play.lookout?.busy || this.parlour.busy ? null : hands, this.camera);
    this.lightKey(dt, hands);
    if (this.touch.active) {
      const t = this.touch.ctx;
      t.state = this.vehicles.touchState ?? this.bikes.touchState ?? (this.horses.riding ? 'horse' : null) ?? this.player.state; t.main = this.parlour.button || this.play.week.button || this.play.fair.button; t.ride = this.build.active ? 'build' : this.parlour.ride || this.play.ride || this.surf.riding || this.sail.ride || this.train.ride; t.prompt = paused || this.player.frozen ? '' : this.interact.prompt?.text ?? ''; t.paused = covered;
      t.emoting = this.player.state === 'pose' && this.emotes.ready; t.low = this.player.crouching; t.dashing = this.player.speed > 5.4;
      this.touch.update();
    }
    this.rig.boom = 1;
    this.sail.before(dt, this.time, hands);        // ships move first and carry whoever is aboard
    this.train.before(dt, hands);
    this.cable.before(dt);
    this.play.fair.before(dt, this.rig, this.first.on);
    this.trade.before(dt, this.time, !paused);
    this.first.ride = this.player.state === 'ride' ? (this.bikes.riding ? 'bike' : this.horses.riding ? 'horse' : 'vehicle') : this.play.ride || (this.surf.riding ? 'surf' : this.sail.ride || this.train.ride);
    this.first.armed = this.inventory.hand === 'ropegun' && !this.build.active;
    this.first.lamp = this.lantern.hold;
    this.first.brolly = this.umbrella.hold;
    this.umbrella.float();
    this.first.task = this.football.charging ? 'shoot' : this.football.dribbling ? 'ball' : '';
    this.first.begin(dt, paused || this.play.gomoku.busy || this.play.sand.busy || this.play.lookout?.busy || this.parlour.busy ? null : input, !this.build.active && !this.places.scoping);
    this.player.lookPitch = this.rig.pitch;
    this.sea.steer(dt, paused ? null : input, this.rig.yaw, this.rig.pitch, this.time);
    this.player.update(dt, this.photo.isOpen ? this.idle : input, this.rig.yaw, this.time);
    if (!this.player.facade.on && this.cave.under.underRoof(this.player.pos) && this.player.vel.y > 0) this.player.vel.y = 0;
    if (this.cave.under.active && this.player.state === 'fly') { this.player.stopFlying(); this.hud.notify('洞里太窄，飞不起来'); }
    if (this.cave.entered) { this.cave.entered = false; this.hud.notify('进入回声洞 · 萤火虫会跟着你照路'); }
    const inCar = this.vehicles.update(dt, paused ? null : input, this.time, this.rig, this.camera, this.sky.time, this.fov, this.viewHeight);
    const driving = this.bikes.update(dt, paused ? null : input, this.time, this.rig, this.camera, this.sky.time, this.fov) ?? inCar ?? this.horses.update(dt, paused ? null : input, this.time, this.rig, this.camera, this.fov, this.viewHeight);
    this.player.touch.bow(dt);
    const posing = !!this.play.lookout?.busy || this.play.sand.busy, seen = posing || this.talk.isOpen;
    if (!this.parlour.busy) this.first.arms(dt);
    this.sea.rides.hold();
    this.bikes.hold({ R: this.umbrella.hold > 0.5 });
    this.photo.body(dt);
    this.gear.follow(dt, this.time);
    this.lantern.update(dt, this.time, this.first.ride, this.first.on && !seen && !this.parlour.busy, this.build.active || this.player.touch.busy || this.parlour.busy || !!this.play.archery.busy || !!this.play.music.kind || this.play.week.hands || this.song.carrying);
    this.umbrella.update(dt, this.time, this.first.ride, this.first.on && !seen && !this.parlour.busy, this.build.active || this.player.touch.busy || this.parlour.busy || !!this.play.archery.busy || !!this.play.music.kind || this.play.week.hands || this.first.armed || this.player.busy || this.song.carrying, this.weather.air.rain, this.shelter);
    this.bikes.light();
    this.play.update(dt, this.time, hands);
    this.roast.update(dt, this.time, hands);
    this.echo.update(dt);
    const atPiano = Math.max(this.play.piano.close, this.play.guqin.close, this.play.music.close);
    if (atPiano > 0) this.rig.boom = 1 - 0.45 * atPiano;
    const friend = this.sea.friend?.close ?? 0;
    if (friend > 0) this.rig.boom = 1 - friend * Math.max(0, 1 - 2.9 / this.rig.dist) * 0.9;
    if (this.play.beach.close > 0) this.rig.boom = 1 - this.play.beach.close * Math.max(0, 1 - 1.35 / this.rig.dist);
    const craft = Math.max(this.play.tea.close, this.play.pottery.close, this.play.village.close);
    if (craft > 0) this.rig.boom = 1 - craft * Math.max(0, 1 - 2.7 / this.rig.dist);
    const atDice = this.sail.ship.dice.close;
    if (atDice > 0.01) this.rig.boom = 1 - atDice * Math.max(0, 1 - 1.25 / this.rig.dist);
    if (this.play.archery.busy) this.rig.boom = 2.1 / this.rig.dist;
    if (this.play.fair.bumpers.busy) this.rig.boom = Math.min(1, 2.45 / Math.max(0.05, Math.sin(this.rig.pitch)) / this.rig.dist);      // under the roof of the hall
    if (this.play.maze.tea.close) this.rig.boom = 2.5 / this.rig.dist;
    if (this.play.door.close) this.rig.boom = 1.5 / this.rig.dist;
    this.football.update(dt, this.time, this.player.frozen ? null : hands);
    this.baths.update(dt, this.player.frozen ? null : hands);
    this.parlour.update(dt, this.player.frozen ? null : hands);
    this.surf.update(dt, this.time, hands);
    this.sail.after(dt, this.time, hands, this.camera, this.viewHeight);
    this.train.after(dt, this.camera.position, this.rig.yaw, this.viewHeight, this.camera.fov);
    this.cable.after(dt, this.camera.position);
    this.trade.after(dt, this.time, input, this.camera.position);
    this.sail.keepDry(this.ocean, this.camera.position);
    this.snacks.update(dt);
    this.dining.update(dt, paused ? null : input);
    for (const ball of this.balls) ball.update(dt, this.time, this.player);
    this.stacks.update(dt);
    this.route.update(dt, this.player, this.time);
    this.north.update(this.player);
    this.npcs.quiet = paused;
    this.npcs.update(dt);
    this.play.show?.after(dt, this.time); this.play.week.after(dt, this.time);
    this.talk.update(dt);
    if (!paused || this.photo.isOpen) this.stories.update(dt);
    this.player.touch.update();
    const p = this.player.pos, st = this.player.state;
    const diving = st === 'swim' && this.player.dive > 0.5;
    const ride = this.play.ride || this.surf.riding || this.sail.ride || this.train.ride;
    const eye = driving ? driving.eye : ride === 'slide' ? 2.3 : ride === 'bumper' ? 0.95 : ride === 'ferris' || ride === 'carousel' ? 1.0 : st === 'swim' ? 1.05 : st === 'pose' && UPRIGHT.test(this.player.anim) ? 1.15 : st === 'pose' && ride !== 'balloon' && ride !== 'fishing' && ride !== 'basket' && ride !== 'rappel' && ride !== 'surf' && ride !== 'raft' && ride !== 'river' && ride !== 'helm' && ride !== 'footplate' && ride !== 'stoke' && ride !== 'gun' && ride !== 'rope' && ride !== 'dive' && ride !== 'archery' && ride !== 'trampoline' && ride !== 'slackline' && ride !== 'rings' && ride !== 'pole' ? 0.75 - Math.max(this.play.piano.close, this.play.guqin.close) * (this.touch.active ? 0.75 : 0.45) - (this.play.music.busy ? this.play.music.close * (this.touch.active ? 0.45 : 0.3) : 0) : 1.3;
    // with the rope gun out the camera looks over the right shoulder, so the crosshair is not on the character's back
    this.aimShift += ((ride === 'archery' ? 0.74 : (this.inventory.hand === 'ropegun' || this.build.active) && (st === 'ground' || st === 'air' || st === 'wall') ? 0.62 : 0) - this.aimShift) * (1 - Math.exp(-dt * 6));
    this.focus.set(p.x + Math.cos(this.rig.yaw) * this.aimShift, p.y, p.z - Math.sin(this.rig.yaw) * this.aimShift);
    if (this.first.on && (this.player.gaze || this.player.touch.looking)) this.faceTo = null;      // the eyes are on something already
    if (this.faceTo !== null) {
      const turn = Math.atan2(Math.sin(this.faceTo - this.rig.yaw), Math.cos(this.faceTo - this.rig.yaw));
      this.rig.yaw += turn * (1 - Math.exp(-dt * 5));
      const tip = this.facePitch === null ? 0 : this.facePitch - this.rig.pitch;
      this.rig.pitch += tip * (1 - Math.exp(-dt * 5));
      if (Math.abs(turn) + Math.abs(tip) < 0.01 || input.lookX || input.lookY) this.faceTo = null;
    }
    this.rig.sensitivity = this.settings.data.sensitivity * this.places.steady;
    if (this.first.on) this.tableCam.reset(this.dining.meal);
    else if (!paused && !this.play.gomoku.busy && !posing && !this.parlour.busy) this.tableCam.update(dt, input, this.rig, this.dining.meal, this.tableEye.set(p.x, p.y + 1.2, p.z), this.player.yaw);
    if (this.first.on) this.first.view(dt, this.time); else this.rig.update(dt, paused || this.play.gomoku.busy || posing || this.parlour.busy ? null : input, this.focus, eye, diving, this.time);
    this.first.settle(dt, this.fov);
    // with the eye at a telescope the body would stand in the picture
    this.player.character.root.visible = !this.places.scoping || this.portrait || !!this.debugCam;
    const near = this.portrait || this.places.scoping || this.play.gomoku.busy || seen || this.debugCam ? 0.2 : this.photo.isOpen ? 0.08 : this.parlour.filming ? this.parlour.near : this.play.fair.coaster.filming ? 0.06 : this.first.on ? this.first.near : this.rig.near;
    if (this.camera.near !== near) { this.camera.near = near; this.camera.updateProjectionMatrix(); }
    if (this.portrait) {      // in front of the character; slideView moves the picture so it stands left of the handbook
      const yaw = this.player.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), side = this.menu.isOpen ? 0 : -THREE.MathUtils.clamp((this.camera.aspect - 1) * 1.5, 0, 1.25);
      this.camera.position.set(p.x + fx * 3.1 - fz * side, p.y + 1.25, p.z + fz * 3.1 + fx * side);
      this.camera.lookAt(p.x - fz * side, p.y + 0.85, p.z + fx * side);
    }
    this.places.sharp = this.npcs.sharp;
    if (!this.portrait) this.places.view(dt, this.player, this.camera, this.rig, this.fov);
    if (!this.portrait) { this.play.gomoku.view(this.camera); this.play.sand.view(this.camera); this.play.lookout?.view(this.camera); }
    if (!this.portrait) this.parlour.view();
    if (!this.portrait) this.play.fair.coaster.view(this.camera, this.first.on, this.fov, dt);
    if (!this.portrait) this.talk.view(this.camera);
    if (this.tv.update(dt, input)) this.player.character.root.visible = false;      // the camera is at the set
    this.slideView(dt);
    this.photo.view(dt, covered ? this.idle : input);
    if (this.debugCam) { const d = this.debugCam; this.camera.position.set(d[0], d[1], d[2]); this.camera.lookAt(d[3], d[4], d[5]); }
    if (this.first.on) this.arrival.cut();
    this.arrival.update(dt, this.camera, this.menu.isOpen || this.portrait);
    this.slumber.update(dt); this.towels.update(dt, this.sky.time); this.build.update(dt, this.time); this.home.update(dt);
    const cam = this.camera.position, own = (this.parlour.filming || this.play.fair.coaster.filming) && !this.portrait;
    const eyes = this.first.through(own);
    this.npcs.overlay(!this.menu.isOpen && !this.atlas.isOpen && !this.portrait && !this.photo.isOpen);

    G.uTime.value = this.time;
    G.uCamPos.value.copy(cam);
    lookFrom(eyes || own || this.photo.isOpen || (this.first.on && this.places.scoping), cam, this.chest.set(this.player.pos.x, this.player.pos.y + 1.0, this.player.pos.z));
    { const wl = this.world.waterAt(cam.x, cam.z, this.time, cam.y);
      G.uUnderwater.value = G.uWet.value = cam.y < wl - 0.02 ? 1 : 0;
      // depth counts in the sea only: the waterfall pool and the swimming pools have no dark deep
      G.uCamDepth.value = G.uUnderwater.value && wl < 2 ? wl - cam.y : 0;
      // a dry room on the sea floor: the water begins behind the glass, and nothing of it is on the lens
      if (this.world.dryRoom(cam.x, cam.y, cam.z)?.sees) { G.uUnderwater.value = 1; G.uCamDepth.value = 0.01; } }
    const air = this.weather.air, shut = this.cave.depth;
    this.weather.update(dt, this.sky.time, this.sky.sunDir.y);
    G.uWind.value.y = (0.3 + 0.1 * Math.sin(this.time * 0.07)) * air.wind;
    G.uSwell.value = air.swell;
    this.skyLights.update(dt, this.weather, this.camera, this.player.pos, this.time, shut);
    this.sky.update(dt, this.player.pos, air, this.weather.moon, this.skyLights.flash, shut);
    if (this.glory.update(dt, this.chest.setY(this.player.pos.y + 1.55), this.sky.sunDir, this.camera, air.mist, this.gloryToday(), shut) && !this.play.store.get('glory.seen')) {
      this.play.store.set('glory.seen', 1); this.play.store.set('glory.day', this.weather.day);
    }
    // no rain in the cab of a car, seen from the driver's seat
    this.rain.brolly.value.copy(this.umbrella.cover);
    this.rain.update(dt, this.weather, cam, this.first.on && this.vehicles.riding && this.vehicles.riding.kind !== 'boat' ? 1.9 : 0, shut);
    this.cave.update(dt, this.time, this.player, this.camera, this.sky.sun, this.sky.hemi, this.scene, this.viewHeight, this.lantern);
    this.terrain.update(cam);
    this.ocean.update(cam);
    this.mirror.update(dt, this.sky.time);
    this.dolphins.update(dt, cam, G.uSunColor.value, G.uSunDir.value.y, G.uAmbient.value);
    this.vegetation.update(this.camera, this.sky.sun);
    this.grass.update(this.camera, this.world);
    this.water.update(dt, this.viewHeight, cam);
    this.springs.update(cam);
    this.seaFall.update(cam);
    { const h = this.sky.time, day = THREE.MathUtils.smoothstep(h, 5.5, 7) * (1 - THREE.MathUtils.smoothstep(h, 17.5, 19)); this.campfire.update(dt, this.time, day, air.rain); }
    this.chests.update(dt, this.time, cam, this.inventory.has('map'));
    this.itemsUi.update(dt, { ...(this.play.archery.busy ? this.play.archery.aiming : this.gear.crosshair), crosshair: this.play.archery.busy ? this.play.archery.aiming.show : this.gear.crosshair.show, gliding: this.player.gliding, lantern: this.lantern.on, umbrella: this.umbrella.on, flying: this.player.state === 'fly', visible: !paused, dot: this.first.on && !this.places.scoping && !this.play.gomoku.busy && !posing && !this.parlour.busy });
    this.dressing.update(cam, this.sky.time, 0.55 + 0.45 * this.detail); this.strand.update(0.55 + 0.45 * this.detail);
    this.valley.update(cam);
    this.mushrooms.update(dt, this.sky.time, this.player.pos, 0.55 + 0.45 * this.detail, this.play.caps.boost);
    this.signposts.update(this.sky.time);
    this.lampGlow.update(this.sky.time, this.viewHeight, this.camera.fov);
    this.villas.update(dt, p, this.sky.time, this.time, this.camera.position, this.player.state === 'ground' || this.player.state === 'air');
    this.sea.setViewport(this.viewHeight, this.camera.fov);
    this.sea.update(dt, this.time, cam, this.player);
    this.fauna.rain = this.weather.pouring; this.play.butterflies.rain = air.rain > 0.1;
    this.fauna.update(dt, this.camera, this.sky.time);

    const deepZone = this.cave.zoneName(p);
    this.hud.tuckHelp(!!this.vehicles.riding || !!this.bikes.riding || !!this.horses.riding || this.parlour.busy || this.talk.isOpen || this.football.playing || !!(this.play.ride || this.play.music.kind || this.surf.riding || this.sail.ride || this.train.ride));
    this.hud.update(dt, {
      clock: this.sky.clock, hour: this.sky.time, weather: this.weather.kind, zone: deepZone ?? this.villas.placeName(p) ?? this.play.fair.zoneName(p) ?? this.world.meta.zoneNames[this.world.zoneAt(p.x, p.z)], zoneBlurb: deepZone ? this.cave.blurb(deepZone) : undefined, x: p.x, z: p.z,
      yaw: this.player.yaw, camYaw: this.rig.yaw, fast: this.sky.timeScale > 1,
      hint: paused ? '' : this.interact.hint, prompt: paused ? null : this.interact.prompt, bag: { coconut: this.pantry.coconut, banana: this.pantry.banana, raw: this.pantry.raw.length, cooked: this.pantry.cooked.length },
    });
    this.atlas.caveOnMini = this.cave.under.active;
    this.signs.update();
    const kind = this.vehicles.riding?.kind, off = this.player.state === 'fly' || this.player.state === 'swim' || this.player.gliding || this.player.state === 'zip' || kind === 'heli' || kind === 'boat' || !!this.sail.ride || !!this.train.ride || this.play.ride === 'balloon' || this.play.ride === 'boat' || this.cave.under.active;
    this.atlas.update(dt, { x: p.x, z: p.z, yaw: this.player.yaw, camYaw: this.rig.yaw, off });
    this.caveAir.setPosition(p.x, p.y + 2, p.z);
    this.audio.update(dt, {
      deep: this.cave.depth,
      pos: p, vel: this.player.vel, state: this.player.state, speed: this.player.speed, dive: this.player.dive,
      stridePhase: this.player.state === 'wall' || this.player.state === 'tree' ? this.player.character.climbPhase : this.player.character.gaitPhase,
      camera: this.camera, hour: this.sky.time, time: this.time, underwater: G.uWet.value, sliding: this.player.sliding,
      jet: this.player.state === 'fly' ? Math.min(1, 0.35 + (input.down('Space') ? 0.5 : 0) + this.player.speed / 40 + Math.max(0, this.player.vel.y) / 20) : 0, glide: this.player.gliding,
      air: { rain: air.rain, storm: air.storm, wet: this.weather.wet, wind: air.wind, swell: air.swell }, cover: this.vehicles.riding && this.vehicles.riding.kind !== 'boat' ? 1 : Math.max(this.shelter = this.weather.wet > 0 ? this.roofs.cover(p.x, p.y, p.z) : 0, 0.45 * this.umbrella.open),
    });
    input.endFrame();
  }

  private draw(dt: number): void {
    const p = this.player.pos, air = this.weather.air, shut = this.cave.depth;
    // nothing to see behind the "turn your phone" card, and under the open map the world only needs an occasional frame
    // on the lower quality levels the shadow map is redrawn every other frame
    const sm = this.renderer.shadowMap;
    sm.autoUpdate = this.shadowEvery <= 1;
    if (!sm.autoUpdate && this.frame % this.shadowEvery === 0) sm.needsUpdate = true;
    if (this.renderEnabled) this.roofs.update(dt, this.player.pos, shut < 0.95 && (air.rain > 0 || this.weather.wet > 0));
    if (this.renderEnabled && this.glory.mesh.visible) this.castGlory();
    watchFrom(this.camera);
    this.tv.place(dt, p);
    if (this.renderEnabled && !this.touch.upright && (!(this.atlas.covers || this.tv.covers) || this.frame % 20 === 0)) {
      pass.drawing = true;
      try { this.photo.before(); this.mirror.draw(shut > 0.5 || this.atlas.covers || this.tv.covers); this.post.render(dt); this.photo.shutter(); } finally { pass.drawing = false; }
    }
    if (this.play.lookout?.due) this.snapshot();
    if (this.renderEnabled && this.play.beach.easels.wish) this.sketch();
    if (this.renderEnabled && this.play.fair.coaster.wish) this.ridePhoto();
  }

  /** "Auto" quality: see `Pace`. While the camera flies in, houses are still being loaded. */
  private adapt(now = performance.now()): void {
    const level = this.pace.frame(now, this.level, this.ladder.length - 1, this.arrival.on || this.time < 15);
    if (level === this.level) return;
    this.level = level;
    this.applyQuality(this.ladder[level]);
    if (!this.params.has('fresh')) try { localStorage.setItem(LEVEL_KEY, String(level)); } catch { /* private browsing */ }
  }
}

/** One level of picture quality. */
interface QualityStep { pixelRatio: number; detail: number; shadowMap: number; shadowEvery: number }
const LEVEL_KEY = 'island.quality.level.v1';

/**
 * The levels "auto" quality moves between, best first. The order follows what a frame costs: the shadow map first
 * (it is most of a frame and a little softness in the shadows is the least noticed), then how far plants and grass are drawn
 * in full, and only then the sharpness of the picture.
 */
function qualityLadder(maxPixelRatio: number, mobile: boolean): QualityStep[] {
  const sharp = maxPixelRatio, plain = Math.min(maxPixelRatio, 1);
  const steps: QualityStep[] = [
    { pixelRatio: sharp, detail: 1, shadowMap: 4096, shadowEvery: 1 },
    { pixelRatio: sharp, detail: 1, shadowMap: 3072, shadowEvery: 1 },
    { pixelRatio: sharp, detail: 0.85, shadowMap: 2048, shadowEvery: 1 },
    { pixelRatio: sharp, detail: 0.7, shadowMap: 2048, shadowEvery: 1 },
    { pixelRatio: plain, detail: 0.7, shadowMap: 2048, shadowEvery: 1 },
    { pixelRatio: plain, detail: 0.55, shadowMap: 1536, shadowEvery: 1 },
    { pixelRatio: plain, detail: 0.55, shadowMap: 1536, shadowEvery: 2 },
    { pixelRatio: Math.min(plain, 0.85), detail: 0.4, shadowMap: 1024, shadowEvery: 2 },
    { pixelRatio: Math.min(plain, 0.7), detail: 0.4, shadowMap: 1024, shadowEvery: 2 },
  ];
  // phones keep to the smaller shadow maps (memory), and a screen that is not sharper than 1 has no "plain" step to take
  return steps.filter((q, i) => (!mobile || q.shadowMap <= 2048) && (i === 0 || q.pixelRatio !== steps[i - 1].pixelRatio || q.detail !== steps[i - 1].detail || q.shadowMap !== steps[i - 1].shadowMap || q.shadowEvery !== steps[i - 1].shadowEvery));
}
