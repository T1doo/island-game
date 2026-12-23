import { DRUMS_CAVE, DRUMS_INDOORS } from './drumSpots';
import * as THREE from 'three';
import type { AudioSystem } from '../../audio';
import type { GameAssets } from '../../core/Assets';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { PlaySpots } from '../../world/Landmarks';
import type { Strand } from '../../world/Strand';
import type { World } from '../../world/World';
import type { NorthFace } from '../../world/NorthFace';
import type { BasaltCoast } from '../../world/BasaltCoast';
import type { BeachSpots } from '../../world/Beaches';
import { Beach } from '../beach/Beach';
import { MudLife } from '../mangrove/MudLife';
import { Seedlings } from '../mangrove/Seedlings';
import { PetalPlay } from '../phoenix/PetalPlay';
import type { Valley } from '../../world/phoenix/Valley';
import { HandLift } from '../canopy/HandLift';
import { Orchids } from '../canopy/Orchids';
import { KitchenGarden } from '../garden/KitchenGarden';
import { Boobies } from '../seafall/Boobies';
import { Curtain } from '../seafall/Curtain';
import { Descent } from '../seafall/Descent';
import { CoastPlay } from '../coast/CoastPlay';
import { Fair } from '../park/Fair';
import { Turtles } from '../turtles/Turtles';
import { Clams, type MirrorHost } from '../mirror/Clams';
import { Basket } from '../cliff/Basket';
import { Chalk } from '../cliff/Chalk';
import { Lines } from '../cliff/Lines';
import type { Offer } from '../Interact';
import { Balloon } from './Balloon';
import { Blowhole } from './Blowhole';
import { Boats } from './Boats';
import { Chimes } from './Chimes';
import { CrabPots } from './CrabPots';
import { FishRack } from './FishRack';
import { BigNet } from '../haul/BigNet';
import { Helipads } from './Helipads';
import { Callers } from './Callers';
import { Fireworks } from './Fireworks';
import { Diggings } from './Diggings';
import { Fishing } from './Fishing';
import { Butterflies } from './Butterflies';
import { Gomoku } from './Gomoku';
import { Gulls } from './Gulls';
import { Huts } from './Huts';
import { Archery } from './Archery';
import { BambooMaze } from './BambooMaze';
import type { Mushrooms } from '../../world/Mushrooms';
import { BounceCaps } from './BounceCaps';
import { SmallDoor } from './SmallDoor';
import { Cups } from './Cups';
import { Fireflies } from './Fireflies';
import { Wishes } from './Wishes';
import { Lake } from './Lake';
import { ReefSand } from './ReefSand';
import { LeafBoats } from './LeafBoats';
import { RiverRaft } from './RiverRaft';
import { WaterSlide } from './WaterSlide';
import { LAGOON_SLIDE } from '../../villa/lagoon';
import { Instruments } from './Instruments';
import { HotSpring } from './HotSpring';
import { PoolPlay } from './PoolPlay';
import { Music } from '../music/Music';
import { MUSIC_SPOTS } from '../music/spots';
import { Guqin } from './Guqin';
import { Piano } from './Piano';
import { Study } from './Study';
import { SevenDay } from '../days/SevenDay';
import type { PickCard } from '../../ui/PickCard';
import { Observatory } from './Observatory';
import { NightShow } from './NightShow';
import { Naps } from './Naps';
import { Stones } from './Stones';
import { Peak } from './Peak';
import { FlowerGate } from './FlowerGate';
import { Lookout } from './Lookout';
import { SandWriting } from './SandWriting';
import type { SandPages } from '../../world/SandPages';
import { FarLamp } from './FarLamp';
import { TeaRoom } from './TeaRoom';
import type { TeaHost } from '../tea/common';
import { TeaCraft } from '../tea/TeaCraft';
import { VillageLife, type VillageHost } from '../village/VillageLife';
import { PotteryCraft, type PotteryHost } from '../pottery/PotteryCraft';
import { Lighthouse } from './Lighthouse';
import { Sights } from './Sights';
import { Ziplines } from './Zipline';
import { Models, Store, type PlayCtx, type Toy } from './kit';
import { Sundries } from './Sundries';
import { Swings } from './Swings';
import { TidePools } from './TidePools';
import { Synth } from './Synth';

export interface PlayHost {
  world: World; player: Player; input: Input; audio: AudioSystem; assets: GameAssets; camera: THREE.PerspectiveCamera;
  notify: (text: string) => void; hour: () => number; hurry: (hours: number) => void; camYaw: () => number; face: (yaw: number, pitch?: number, beside?: number) => void; viewHeight: () => number;
  /** the number of the day, one more every morning and at every visit (Weather) */
  day: () => number;
  /** false: records are kept for this visit only (the `fresh` test parameter) */
  persist: boolean;
  /** Let go of the mouse for a panel with things to click, and take it back afterwards. */
  freeMouse: () => void; takeMouse: () => void;
  /** the card with a few things to choose from */
  pick: PickCard;
  /** light a lamp of the island by its name, or put it out */
  lamp: (id: string, on: boolean) => void;
  /** The picture just taken opens as a postcard to write on. */
  postcard: () => void;
  /** played with fingers */
  touch: boolean;
  /** the glowing mushrooms of the rainforest, giants among them */
  mushrooms: Mushrooms;
  /** a line said by an islander who is not to be seen (Voices) */
  whisper: PlayCtx['whisper'];
  /** the tea hill and what working with its leaves needs */
  tea: TeaHost;
  /** what the work in the pottery needs besides */
  pottery: PotteryHost;
  /** what 半山村 needs besides */
  village: VillageHost;
  /** the mirror beach: the film of water, and who walks on it */
  mirror: MirrorHost;
  /** the shore of basalt columns */
  basalt: BasaltCoast;
  /** the flame trees under the cable car */
  valley: Valley;
  /** seen through the player's own eyes? */
  first: () => boolean;
  /** the wet sand to write on */
  sand: SandPages;
  /** something is worn at the left ear */
  earTaken: () => boolean;
}

/**
 * Everything on the island that can be played with: swings, rowing boats, fishing rods, the bell and the drums, the
 * changing huts, fireworks, the balloon, and the small things at stalls and wells. One E-prompt provider and one
 * overlay stand for all of them; `update` runs after the player has moved, so a ride can carry its rider.
 */
export class Play {
  readonly group = new THREE.Group();
  readonly swings: Swings; readonly boats: Boats; readonly fishing: Fishing; readonly instruments: Instruments;
  readonly huts: Huts; readonly fireworks: Fireworks; readonly sundries: Sundries; readonly balloon: Balloon | null;
  readonly sights: Sights; readonly ziplines: Ziplines; readonly gulls: Gulls; readonly butterflies: Butterflies; readonly lake: Lake; /** down the river to the sea */ readonly river: RiverRaft; /** from the roof of the lagoon house */ readonly flume: WaterSlide; readonly fireflies: Fireflies; readonly wishes: Wishes; readonly maze: BambooMaze; readonly archery: Archery; readonly pool: PoolPlay; /** the terraces on the north-east slope */ readonly spring: HotSpring; readonly caps: BounceCaps; readonly door: SmallDoor;
  readonly lighthouse: Lighthouse | null; readonly chimes: Chimes; readonly racks: FishRack; readonly callers: Callers;
  /** the basalt shore: small animals in the pools, and the hole that throws the sea into the air */
  readonly tide: TidePools; readonly blowhole: Blowhole;
  /** the crab pot on the old pier */
  readonly pots: CrabPots; readonly bigNet: BigNet;
  /** the lamp switches and the wind socks of the landing pads */
  readonly pads: Helipads;
  /** the fireworks over the bay at nine every evening, at midnight on New Year's nights */
  readonly show: NightShow | null;
  /** the days of the week on 七日滩 */
  readonly week: SevenDay;
  readonly stones: Stones; readonly naps: Naps;
  /** five in a row at the stone tables; while it is `busy` it has the camera and the pointer */
  readonly gomoku: Gomoku;
  /** writing in the wet sand of the bay */
  readonly sand: SandWriting;
  /** the summit: guest book and pictures; while it is `busy` it has the camera, while it is `open` the game is paused */
  readonly lookout: Lookout | null;
  /** the summit as well: the chain of locks, waiting for the sun */
  readonly peak: Peak | null;
  /** the grand pianos indoors; they are asked for through their own prompt, see Piano.attach */
  readonly piano: Piano;
  /** the study on the mountain: its guqin, its writing desk and its books */
  readonly guqin: Guqin;
  readonly study: Study;
  /** guitar, ukulele, marimba, steel pan: on their stands, and in the player's arms */
  readonly music: Music;
  /** 观星台: the great telescope and the armillary sphere */
  readonly observatory: Observatory;
  /** the climbing cliff: the roped lines and the basket lift */
  readonly lines: Lines; readonly basket: Basket;
  /** the young mangroves the player plants */
  readonly seedlings: Seedlings;
  /** the turtle beach: nests, hatchlings, the mothers at night, the tub */
  readonly turtles: Turtles;
  /** 凤凰花谷: petals in the wind and in the hands */
  readonly petals: PetalPlay;
  /** the mirror beach: rings under the feet, clams, the pot, the tide clock */
  readonly clams: Clams;
  /** the two coast paths: the shadow clock, the whale's ribs, the bottle with a letter */
  readonly coast: CoastPlay;
  readonly garden: KitchenGarden;
  readonly hoist: HandLift;
  readonly orchids: Orchids; readonly leaves: LeafBoats;
  /** the amusement park: coaster, Ferris wheel, carousel, bumper cars */
  readonly fair: Fair;
  /** the beaches: loungers, parasols, trampoline, slackline, sandcastles, kites, the lifeguard's tower… */
  readonly beach: Beach;
  /** picking, roasting and brewing tea; the zither of the tea house */
  readonly tea: TeaCraft;
  /** clay, glaze and the dragon kiln of 溪山窑 */
  readonly pottery: PotteryCraft;
  readonly village: VillageLife;
  /** beside the sea-cliff waterfall: the fixed rope down the rock, and the birds on the ledge */
  readonly descent: Descent; readonly boobies: Boobies;
  readonly store: Store;
  /** A book is open and has the keys: the game is paused. */
  get reading(): boolean { return !!this.lookout?.open || this.beach.reading || this.study.open || this.observatory.open || this.coast.open || this.week.open; }
  private toys: Toy[];
  readonly synth: Synth;
  readonly models: Models;
  /** what every plaything is handed, for the stories and the horses as well */
  readonly ctx: PlayCtx;
  /** set by the game: pushes a small boat out of the big ship's side */
  offShip: ((p: THREE.Vector3, r: number) => boolean) | null = null;

  constructor(private host: PlayHost, spots: PlaySpots, north: NorthFace, beaches: BeachSpots, strand: Strand) {
    this.synth = new Synth(host.audio);
    this.store = new Store('island.play.v1', host.persist);
    this.models = new Models(host.assets);
    const ctx: PlayCtx = this.ctx = {
      offShip: (p, r) => this.offShip?.(p, r) ?? false,
      world: host.world, player: host.player, input: host.input, audio: host.audio, synth: this.synth, models: this.models, group: this.group,
      camera: host.camera, notify: host.notify, hour: host.hour, hurry: host.hurry, camYaw: host.camYaw, face: host.face, viewHeight: host.viewHeight, store: this.store, whisper: host.whisper, earTaken: host.earTaken,
    };
    this.swings = new Swings(ctx, spots.swings);
    this.boats = new Boats(ctx, spots.boats);
    this.fishing = new Fishing(ctx, spots.fishing);
    this.instruments = new Instruments(ctx, spots.bells, [...spots.drums, ...DRUMS_INDOORS], spots.deckBells, DRUMS_CAVE);
    this.huts = new Huts(ctx, spots.huts);
    this.fireworks = new Fireworks(ctx, spots.fireworks, host.touch);
    this.sundries = new Sundries(ctx, spots.stalls, spots.wells, spots.boards, spots.shrines);
    this.sundries.catchLine = () => this.fishing.summary();
    this.balloon = spots.balloon ? new Balloon(ctx, spots.balloon) : null;
    this.sights = new Sights(ctx, spots.mills, spots.wrecks);
    this.ziplines = new Ziplines(ctx, spots.walks, [...spots.zips, north.spots.zip]);
    this.lines = new Lines(ctx, north);
    this.basket = new Basket(ctx, north.spots.lift);
    this.gulls = new Gulls(ctx, spots.gulls);
    this.butterflies = new Butterflies(ctx);
    this.lake = new Lake(ctx);
    this.river = new RiverRaft(ctx);
    this.flume = new WaterSlide(ctx, LAGOON_SLIDE);
    this.fireflies = new Fireflies(ctx);
    this.wishes = new Wishes(ctx);
    this.maze = new BambooMaze(ctx, host.day);
    this.archery = new Archery(ctx);
    this.pool = new PoolPlay(ctx);
    this.spring = new HotSpring(ctx);
    this.caps = new BounceCaps(ctx, host.mushrooms);
    this.fireflies.flames = (add) => this.lake.lotus.shine(add);
    this.beach = new Beach(ctx, beaches, strand, host);
    this.lighthouse = spots.lighthouse ? new Lighthouse(ctx, spots.lighthouse) : null;
    this.chimes = new Chimes(ctx, spots.chimes);
    this.racks = new FishRack(ctx, spots.racks);
    this.pots = new CrabPots(ctx, spots.pots);
    this.bigNet = new BigNet(ctx);
    this.pads = new Helipads(ctx, spots.pads);
    this.callers = new Callers(ctx);
    this.tide = new TidePools(ctx, host.basalt);
    this.blowhole = new Blowhole(ctx, host.touch);
    this.stones = new Stones(ctx, spots.statues, spots.ring, spots.dolmen);
    this.naps = new Naps(ctx, spots.tents);
    this.gomoku = new Gomoku(ctx, spots.tables);
    this.sand = new SandWriting(ctx, host.sand, host);
    this.lookout = spots.lookout ? new Lookout(ctx, spots.lookout, spots.photos, host) : null;
    this.peak = spots.peak ? new Peak(ctx, spots.peak) : null;
    this.piano = new Piano(ctx);
    this.guqin = new Guqin(ctx);
    this.music = new Music(ctx, MUSIC_SPOTS);
    this.study = new Study(ctx, host);
    this.observatory = new Observatory(ctx, host);
    this.show = spots.feast ? new NightShow(ctx, spots.feast, this.fireworks, host.touch) : null;
    // the order is the order they are asked for an E prompt
    this.toys = [this.swings, this.ziplines, this.boats, this.fishing, this.huts, this.instruments, this.fireworks, this.sundries, this.sights, this.gulls, this.butterflies, this.lake, this.river, this.wishes, this.maze, this.archery, this.pool, this.spring, this.caps, this.fireflies, this.lines, this.basket, this.chimes, this.stones, this.naps, this.gomoku, this.piano, this.guqin, this.study, this.observatory, this.flume];
    this.toys.push(this.music, new Chalk(ctx, north.spots.chalk));
    this.toys.push(this.sand);
    if (this.lookout) this.toys.push(this.lookout);
    this.toys.push(this.racks, this.pots, this.bigNet, this.pads, this.callers, this.tide, this.blowhole);
    this.toys.push(this.seedlings = new Seedlings(ctx, host.day), new MudLife(ctx), this.turtles = new Turtles(ctx, host.day), this.clams = new Clams(ctx, host.mirror, host.day), this.coast = new CoastPlay(ctx, host, host.day), this.petals = new PetalPlay(ctx, host.valley, this.swings), this.garden = new KitchenGarden(ctx, host.day, host.tea.puffs), this.hoist = new HandLift(ctx), this.orchids = new Orchids(ctx, host.day), this.leaves = new LeafBoats(ctx, host.day), this.fair = new Fair(ctx));
    this.toys.push(this.descent = new Descent(ctx), this.boobies = new Boobies(ctx, host.day), new Curtain(ctx));
    if (this.peak) this.toys.push(this.peak);
    if (spots.tea) this.toys.push(new TeaRoom(ctx, spots.tea));
    this.toys.push(this.tea = new TeaCraft(ctx, host.tea), this.pottery = new PotteryCraft(ctx, host.pottery), this.village = new VillageLife(ctx, host.village));
    if (this.lighthouse) {
      const far = new FarLamp(ctx, spots.lighthouse!);
      this.lighthouse.onHorn = () => far.heard();
      this.toys.push(this.lighthouse, far);
    }
    this.toys.push(this.beach, new Diggings(ctx, host.day), new ReefSand(ctx, host.day), this.door = new SmallDoor(ctx, host.mushrooms.giants, host.day));
    if (spots.gate) this.toys.push(new FlowerGate(ctx, spots.gate));
    if (spots.cups) this.toys.push(new Cups(ctx, spots.cups));
    this.toys.push(this.week = new SevenDay({ ctx, day: host.day, touch: host.touch, sparks: this.fireworks.sparks, card: host.pick, freeMouse: host.freeMouse, takeMouse: host.takeMouse, lamp: host.lamp }));
    if (this.show) this.toys.unshift(this.show);
    if (this.balloon) this.toys.unshift(this.balloon);
  }

  /** What the player is riding or busy with, for the on-screen buttons: 'swing', 'boat', 'balloon', 'fishing', 'zip', 'rappel', 'basket', 'raft', 'river' (the raft on the rapids), 'slide', 'archery', 'rope', 'dive', 'chess', 'piano', 'photo', the beach rides ('trampoline', 'slackline', 'rings', 'float', 'pole', 'sand'), 'week' (something on 七日滩) or ''. */
  get ride(): string {
    return this.swings.busy ? 'swing' : this.boats.busy ? 'boat' : this.balloon?.busy ? 'balloon' : this.fishing.busy ? 'fishing' : this.ziplines.busy ? 'zip' : this.lines.busy || this.descent.busy ? 'rappel' : this.boobies.dancing ? 'birddance' : this.basket.busy ? 'basket' : this.gomoku.busy ? 'chess' : this.sand.busy ? 'write' : this.piano.busy || this.guqin.busy || this.music.busy ? 'piano' : this.lookout?.busy ? 'photo' : this.flume.busy ? 'slide' : this.river.ridden ? 'river' : this.fair.ride || this.lake.ride || this.archery.ride || this.pool.ride || this.beach.ride || (this.week.busy ? 'week' : '');
  }

  offer(player: Player, time: number): Offer | null {
    for (const t of this.toys) {
      const o = t.offer?.(player, time);
      if (o) return o;
    }
    return null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    for (const t of this.toys) t.overlay?.(offer, hint);
  }

  /** After Player.update: the rides place their rider. */
  update(dt: number, time: number, input: Input | null): void {
    const cam = this.host.camera.position;
    this.synth.listen(cam.x, cam.y, cam.z, this.host.camYaw());
    for (const t of this.toys) t.update(dt, time, input);
  }
}
