<script setup lang="ts">
// The game page: builds the game and its session (solo, replay, or online match), owns the canvas and the
// frame loop, and shows the panels. The rules are in game/sim, drawing in game/render, input in game/controller.
import { ref, shallowRef, markRaw, onMounted, onUnmounted, computed, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import { Game } from '../game/sim';
import { LocalSession, NetSession, ReplaySession } from '../game/session';
import type { Session, TurnDto } from '../game/session';
import { Controller } from '../game/controller';
import type { PoiPick } from '../game/controller';
import type { PoiKind } from '../game/types';
import { Renderer } from '../game/render';
import type { Mate } from '../game/render';
import { TerrainCanvas } from '../game/terrainCanvas';
import { saveGpu } from '../game/render/quality';
import type { Quality } from '../game/render/quality';
import { settings, settingsOpen, markVisited } from '../game/settings';
import { Coach } from '../game/coach';
import type { CoachCard } from '../game/coach';
import { checkDuring, checkEnd, titleOf } from '../game/achievements';
import type { BasemapMode } from '../game/terrainCanvas';
import { AudioDirector } from '../game/audio';
import { levelById } from '../game/levels';
import type { Level } from '../game/levels';
import { UA, TEAMS, MATE_COLOR, POI_KINDS } from '../game/data';
import { W, H, MM_W, MM_H } from '../game/map';
import { loadReplay, saveReplay } from '../game/replay';
import { endScreenStats, scoreGraph, endReport, highlights } from '../game/summary';
import { advise } from '../game/advisor';
import { loadCampaign, applyCampaign, recordCampaign } from '../game/campaign';
import type { ScoreGraph } from '../game/summary';
import { briefingFor } from '../game/briefings';
import { hub } from '../net/hub';
import type { MatchInfo, ChatMsg } from '../net/hub';
import { Voice } from '../net/voice';
import { api } from '../api';
import { useAuth } from '../stores/auth';
import TopBar from '../components/game/TopBar.vue';
import SelectionPanel from '../components/game/SelectionPanel.vue';
import CommandPanel from '../components/game/CommandPanel.vue';
import TechPanel from '../components/game/TechPanel.vue';
import ManualPanel from '../components/game/ManualPanel.vue';
import ObjectivesPanel from '../components/game/ObjectivesPanel.vue';
import ChatPanel from '../components/game/ChatPanel.vue';
import PoiWheel from '../components/game/PoiWheel.vue';
import LegendPanel from '../components/game/LegendPanel.vue';
import BattleLog from '../components/game/BattleLog.vue';
import Cutscene from '../components/game/Cutscene.vue';
import CinemaOverlay from '../components/game/CinemaOverlay.vue';
import FrontHud from '../components/game/FrontHud.vue';
import { Director, CINEMA } from '../game/cinema/director';
import { descent, briefingShot, settle } from '../game/cinema/intros';
import { Moments } from '../game/cinema/moments';
import DevOverlay from '../components/game/DevOverlay.vue';
import { PERF, mark, end, count, frameDone } from '../game/perf';
import { ZOOM } from '../game/zoom';

const props = defineProps<{
  mode: 'level' | 'skirmish' | 'multiplayer';
  levelId?: string;
  side?: number;
  difficulty?: number;
  matchId?: string;
  start?: string;
  replay?: boolean;
  /** a skirmish with both sides played by the bot; the player watches from side 0's chair */
  watch?: boolean;
  /** the map for a skirmish; levels bring their own */
  map?: string;
  /** the skirmish's weather: changing, or one kind all battle */
  weather?: string;
}>();

type Panel = 'tech' | 'manual' | 'legend' | 'pause' | 'audio' | 'log' | 'speed' | 'advisor' | 'cinema' | 'troops';
interface Result {
  won: boolean;
  title: string;
  text: string;
  stats: [string, string][];
  graph: ScoreGraph;
  /** what hurt most, the best unit, the turning point */
  report: string[];
  /** the moments worth telling, and what the battle cost */
  highlights: string[];
  /** achievements earned in this battle, by title */
  achievements: string[];
}

const router = useRouter();
const auth = useAuth();
const isNet = computed(() => props.mode === 'multiplayer');

// ---------------------------------------------------------------- state the template shows
const ready = ref(false);
const error = ref('');
/** bumped a few times a second so the panels re-read the game */
const hudTick = ref(0);
const msgText = ref('');
const msgShow = ref(false);
const showTech = ref(false);
const showManual = ref(false);
const showLegend = ref(false);
const showLog = ref(false);
const paused = ref(false);
const speed = ref(1);
const audio = new AudioDirector();
const audioMode = ref(audio.mode);
const basemap = ref<BasemapMode>('drawn');
const team = ref(0);
const level = shallowRef<Level | null>(null);
const objIdx = ref(0);
const cut = ref<{ title: string; lines: string[]; index: number } | null>(null);
const result = ref<Result | null>(null);
const chat = ref<ChatMsg[]>([]);
const opponent = ref('');
const netStatus = ref('');
/** an online match: the players on the local side other than this one, the human players on the other side, and voice */
const allies = ref<string[]>([]);
const foes = ref<string[]>([]);
const voice = shallowRef<Voice | null>(null);
/** this player's seat in the match and the other players of the same side, who share the army */
let mySeat = -1;
const mates = ref<Mate[]>([]);
/** the marker wheel, open on what was Alt+clicked */
const poiPick = shallowRef<PoiPick | null>(null);
const stageSize = ref({ w: 800, h: 600 });
/** markers already announced to this player */
let poiSeen = 0;
const chatTitle = computed(() =>
  allies.value.length
    ? 'With ' +
      allies.value.join(', ') +
      (foes.value.length ? ' against ' + foes.value.join(', ') : ' against the computer')
    : 'Against ' + (foes.value.join(', ') || 'the computer')
);
const ctl = shallowRef<Controller | null>(null);
const piloting = computed(() => {
  void hudTick.value;
  return !!ctl.value?.view.pilot;
});

const canvas = ref<HTMLCanvasElement | null>(null);
const minimap = ref<HTMLCanvasElement | null>(null);
const stage = ref<HTMLElement | null>(null);
const chatPanel = ref<InstanceType<typeof ChatPanel> | null>(null);

// ---------------------------------------------------------------- the machinery behind it
let game: Game, session: Session, renderer: Renderer, tc: TerrainCanvas;
let ctx: CanvasRenderingContext2D, mmctx: CanvasRenderingContext2D;
let seedUsed = 0;
let raf = 0,
  last = 0;
// the advisor: on for players who have not finished many levels, remembered once switched
function advisorDefault(): boolean {
  try {
    const s = localStorage.getItem('greyzone.advisor');
    if (s) return s === '1';
  } catch {
    /* ignore */
  }
  return auth.completedLevels.length < 6;
}
const advisorOn = ref(advisorDefault());
let advisorT = 60;
let campaignRecorded = false;
/** hints and field notes: not while watching the bots or a replay */
const coach = props.watch || props.replay ? null : new Coach(() => settings.hints);
const coachCard = ref<CoachCard | null>(null);
let coachT = 0,
  coachShown = 0;
function dismissCoach() {
  coachCard.value = null;
  coach?.dismiss();
}
/** achievements count in the player's own games, not when watching the bots or a replay */
const earnsAchievements = !props.watch && !props.replay;
const earnedHere: string[] = [];
let achT = 1;
let msgTimer = 0,
  hudT = 0,
  objT = 0;
/** where the camera was when the level began, to notice that the player has looked around */
let camStart = { x: 0, y: 0 };
/** the server's id for this solo game's log entry, and whether its end has been reported */
let gameLogId: string | null = null;
let finished = false;
/** briefing timers: seconds on the current line, and seconds since narration ended */
let cutShots: { x: number; y: number }[] = [];
let cutT = 0,
  cutDone = 0;
// ---------------------------------------------------------------- the cinema (game/cinema)
let director: Director;
const moments = new Moments();
/** a moment in battle is playing: the hint shows, and any key or click hands the camera back */
const momentOn = ref(false);
let momentCool = 25,
  momentScan = 0,
  baseSpeed = 1;
/** the pictures' clock: real time, slowed while the cinema runs in slow motion */
let visualNow = 0;
function cinemaDefault(): boolean {
  try {
    return localStorage.getItem('greyzone.cinema') !== '0';
  } catch {
    return true;
  }
}
const cinematics = ref(cinemaDefault());
const cleanups: (() => void)[] = [];

function msg(text: string) {
  msgText.value = text;
  msgShow.value = true;
  msgTimer = 2.6;
}

// ================================================================== lifecycle
onMounted(async () => {
  try {
    if (props.mode === 'multiplayer') await setupMatch();
    else setupSolo();
    tc = new TerrainCanvas(game.map);
    tc.onMessage = msg;
    renderer = new Renderer(tc);
    ready.value = true;
    await nextTick();
    attach();
    last = performance.now();
    raf = requestAnimationFrame(frame);
  } catch (e) {
    error.value = (e as Error).message || String(e);
    console.error(e);
  }
});

onUnmounted(() => {
  cancelAnimationFrame(raf);
  cleanups.forEach(f => f());
  if (!game?.gameOver) finishSolo('abandoned');
  session?.destroy();
  audio.dispose();
});

// ================================================================== building the game
/** a level, a skirmish, or the replay of the last solo game */
function setupSolo() {
  if (props.replay) {
    const saved = loadReplay();
    if (!saved) throw new Error('No replay saved yet: finish a solo game first');
    const l = saved.levelId ? levelById(saved.levelId) : null;
    team.value = saved.side;
    seedUsed = saved.seed;
    game = markRaw(
      new Game({
        seed: saved.seed,
        bots: [saved.side === 1, saved.side === 0],
        difficulty: saved.difficulty,
        passive: !!l && 0 < l.passiveUntil,
        noGerans: !!l && 0 < l.noGeransUntil,
        scenario: l?.scenario,
        scouted: !!l,
        start: saved.start,
        map: saved.map,
        weather: saved.weather,
      })
    );
    session = new ReplaySession(game, saved.side, saved.commands);
    return;
  }
  let side = props.side ?? 0,
    difficulty = props.difficulty ?? 0.7,
    passive = false,
    noGerans = false;
  if (props.mode === 'level') {
    const l = levelById(props.levelId || '');
    if (!l) throw new Error('Unknown level');
    level.value = l;
    side = l.side;
    difficulty = l.difficulty;
    passive = 0 < l.passiveUntil;
    noGerans = 0 < l.noGeransUntil;
  }
  team.value = side;
  seedUsed = (Math.random() * 0x7fffffff) | 0;
  game = markRaw(
    new Game({
      seed: seedUsed,
      bots: props.watch ? [true, true] : [side === 1, side === 0],
      difficulty,
      passive,
      noGerans,
      scenario: level.value?.scenario,
      scouted: props.mode === 'level',
      start: props.mode === 'level' ? level.value?.start : props.start,
      map: level.value?.map ?? props.map,
      weather: props.mode === 'level' ? undefined : props.weather,
    })
  );
  session = new LocalSession(game, side);
  // the campaign: veterans, research, and support from the last level of this side
  if (props.mode === 'level' && !props.replay && !props.watch) {
    const c = loadCampaign(side);
    if (c) game.notify(side, applyCampaign(game, side, c));
  }
  if (props.watch) return; // a bot-versus-bot game is nobody's record
  markVisited();
  api
    .post<{ id: string }>('/api/games', { mode: props.mode, levelId: props.levelId, side, difficulty })
    .then(r => {
      gameLogId = r.id;
    })
    .catch(e => console.warn('game log', e));
}

const WAITING_TO_START = 'Waiting for the other players to join';

/** an online match: subscribe to the hub, join, and build the lockstep session from the turn history */
async function setupMatch() {
  const id = props.matchId!;
  const on = <T extends unknown[]>(ev: string, fn: (...args: T) => void) => cleanups.push(hub.on<T>(ev, fn));
  on<[TurnDto]>('Turn', t => {
    (session as NetSession).receive(t);
    if (netStatus.value === WAITING_TO_START) netStatus.value = '';
  });
  on<[ChatMsg]>('MatchChat', m => {
    chat.value.push(m);
    if (chat.value.length > 200) chat.value.shift();
  });
  const away = new Set<string>();
  on<[{ username: string; connected: boolean; graceSeconds: number }]>('PlayerConnection', o => {
    if (o.connected) away.delete(o.username);
    else away.add(o.username);
    netStatus.value = away.size
      ? [...away].join(' and ') + ' disconnected: the match waits up to ' + o.graceSeconds + ' s for them to return'
      : '';
    if (o.connected) msg(o.username + ' reconnected');
  });
  on<[{ username: string; team: number; reason: string }]>('PlayerLeft', p => {
    away.delete(p.username);
    if (!away.size) netStatus.value = '';
    allies.value = allies.value.filter(n => n !== p.username);
    foes.value = foes.value.filter(n => n !== p.username);
    mates.value = mates.value.filter(m => m.name !== p.username);
    ctl.value?.setSeats(mySeat, mates.value);
    voice.value?.drop(p.username);
    const why = p.reason === 'forfeit' ? ' left the match' : ' did not come back';
    msg(p.username + why);
    chat.value.push({ from: 'system', text: p.username + why + '. The match goes on.', at: new Date().toISOString() });
  });
  on<[{ from: string; payload: string }]>('Signal', s => {
    voice.value?.receive(s.from, s.payload);
  });
  on<[{ turn: number }]>('Desync', d => {
    netStatus.value = 'Simulations diverged at turn ' + d.turn + ": the result may not match your opponent's screen";
  });
  on<[{ winnerTeam: number; reason: string; winnerUsername?: string }]>('MatchEnded', m => onMatchEnded(m));
  on('$reconnecting', () => {
    netStatus.value = 'Reconnecting to the server…';
  });
  on('$reconnected', async () => {
    try {
      const info = await hub.invoke<MatchInfo>('JoinMatch', id);
      for (const t of info.history) (session as NetSession).receive(t);
      netStatus.value = '';
      msg('Reconnected');
    } catch (e) {
      netStatus.value = 'Could not rejoin the match: ' + (e as Error).message;
    }
  });
  await hub.connect();
  const info = await hub.invoke<MatchInfo>('JoinMatch', id);
  team.value = info.yourTeam;
  const botTeam = info.botTeam ?? -1;
  const others = info.players.filter(p => p.username !== auth.username);
  allies.value = others.filter(p => p.team === info.yourTeam).map(p => p.username);
  foes.value = others.filter(p => p.team !== info.yourTeam).map(p => p.username);
  opponent.value = foes.value.join(' and ') || 'the computer';
  mySeat = info.players.find(p => p.username === auth.username)?.seat ?? -1;
  mates.value = others
    .filter(p => p.team === info.yourTeam)
    .map(p => ({ seat: p.seat, name: p.username, color: MATE_COLOR }));
  // the computer side, if there is one, is simulated on every player's machine from the same seed
  game = markRaw(
    new Game({
      seed: info.seed,
      bots: [botTeam === 0, botTeam === 1],
      difficulty: botTeam >= 0 ? info.difficulty : 1,
      start: info.start === 'front' ? 'front' : undefined,
    })
  );
  const v = new Voice(
    { name: auth.username || '', team: info.yourTeam },
    others.map(p => ({ name: p.username, team: p.team })),
    (to, payload) => hub.send('SendSignal', id, to, payload)
  );
  voice.value = markRaw(v);
  cleanups.push(() => v.close());
  session = new NetSession(
    game,
    info.yourTeam,
    {
      sendCommand: p => hub.send('SendCommand', id, p),
      reportHash: (t, h) => hub.send('ReportHash', id, t, h),
    },
    info.history
  );
  if (!info.running && info.history.length === 0) netStatus.value = WAITING_TO_START;
  chat.value.push({
    from: 'system',
    text:
      'You are ' +
      TEAMS[info.yourTeam].name +
      (allies.value.length ? ' with ' + allies.value.join(' and ') + ', sharing one army,' : '') +
      ' against ' +
      opponent.value +
      '. Destroy their headquarters. Open your microphone above to talk.',
    at: new Date().toISOString(),
  });
  if (mates.value.length)
    chat.value.push({
      from: 'system',
      text:
        'What ' +
        mates.value.map(m => m.name).join(' or ') +
        ' has selected is ringed in violet and is theirs until they let go; their orders show in violet too. ' +
        'Alt+click the map to leave them a marker; / jumps to theirs; right-click a marker to send your selection.',
      at: new Date().toISOString(),
    });
}

// ================================================================== the canvas and input
/** once the canvas exists: the controller, the resize observer, and every mouse and key listener */
function attach() {
  const c = canvas.value!,
    mm = minimap.value!,
    st = stage.value!;
  ctx = c.getContext('2d')!;
  mmctx = mm.getContext('2d')!;
  // the graphics card composes the battlefield under this canvas when the browser has WebGL2 (render/gpu)
  renderer.attachGpu(c, game.terrain);
  const controller = markRaw(new Controller(session, team.value));
  controller.spectator = !!props.watch;
  controller.onMessage = msg;
  controller.onSelectionChange = () => {
    hudTick.value++;
  };
  controller.onToggle = onToggle;
  controller.setSeats(mySeat, mates.value);
  controller.onPoiWheel = pick => {
    poiPick.value = pick;
  };
  ctl.value = controller;
  director = new Director(controller.view, () => controller.clampCam());
  // window.gz: poke at the running game from the browser console during development
  if (import.meta.env.DEV)
    (window as unknown as { gz: unknown }).gz = {
      game,
      ctl: controller,
      session,
      audio,
      LocalSession,
      ReplaySession,
      voice: voice.value,
      // timing the drawing: gz.frame(n) is the script time of a frame (n frames, average ms); gz.fps(ms) the frames the
      // running game really shows a second. Neither reads pixels back, which would push the canvas off the GPU
      renderer,
      // gz.gpu(false) draws on the 2D canvas alone, to compare; gz.gpu(true) brings the graphics card back
      gpu: (on: boolean) => {
        saveGpu(on);
        if (on) renderer.attachGpu(c, game.terrain);
        return renderer.gpu ? renderer.gpu.name : 'no WebGL2';
      },
      // gz.intro(): the opening descent and briefing again
      intro: () => {
        if (!cut.value) startCutscene();
      },
      // gz.moment('town' | 'hold' | 'hq' | 'f16' | 'wave'): play a moment in battle now
      moment: (k: string) => {
        const m = moments.demo(game, team.value, k);
        if (m) playMoment(m.shots);
        return m ? m.key : 'nothing to show';
      },
      // gz.setQ('ultra'): the graphics setting without the menu
      setQ: (q: Quality) => {
        settings.gfx = q;
      },
      frame: (n: number) => {
        const t0 = performance.now();
        for (let i = 0; i < n; i++) renderer.render(ctx, game, controller.view, performance.now(), 0);
        return (performance.now() - t0) / n;
      },
      fps: (ms: number) =>
        new Promise<{ fps: number; worst: number }>(done => {
          const t0 = performance.now();
          let last = t0,
            n = 0,
            worst = 0;
          const step = (t: number) => {
            n++;
            worst = Math.max(worst, t - last);
            last = t;
            if (t - t0 < ms) requestAnimationFrame(step);
            else done({ fps: Math.round((n * 1000) / (t - t0)), worst: Math.round(worst) });
          };
          requestAnimationFrame(step);
        }),
    };
  level.value?.objectives[0]?.onStart?.(game);

  const resize = () => {
    const vw = st.clientWidth,
      vh = st.clientHeight,
      dpr = window.devicePixelRatio || 1;
    c.width = Math.floor(vw * dpr);
    c.height = Math.floor(vh * dpr);
    controller.resize(vw, vh, dpr);
    stageSize.value = { w: vw, h: vh };
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(st);
  cleanups.push(() => ro.disconnect());

  const hq = game.hq(team.value);
  if (hq) controller.centerOn(hq.x, hq.y + (team.value === UA ? -60 : 60));
  camStart = { x: controller.view.cam.x, y: controller.view.cam.y };
  if (!isNet.value && !props.replay) startCutscene();
  if (props.replay) {
    session.speed = 2;
    speed.value = 2;
    msg('Replay of your last game at 2x: watch, pan, and zoom; orders are ignored. ] changes the speed.');
  }

  const pos = (e: MouseEvent) => {
    const r = c.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const on = <K extends keyof HTMLElementEventMap>(
    el: HTMLElement | Window,
    ev: K,
    fn: (e: HTMLElementEventMap[K]) => void,
    opts?: AddEventListenerOptions
  ) => {
    el.addEventListener(ev, fn as EventListener, opts);
    cleanups.push(() => el.removeEventListener(ev, fn as EventListener, opts));
  };
  // a click during a moment in battle only hands the camera back
  on(
    st,
    'mousedown',
    e => {
      if (!momentOn.value) return;
      endMoment(true);
      e.stopPropagation();
      e.preventDefault();
    },
    { capture: true }
  );
  on(c, 'mousedown', e => {
    audio.unlock();
    if (result.value) return;
    const p = pos(e);
    poiPick.value = null;
    controller.mouseDown(p.x, p.y, e.button, e.shiftKey, e.altKey, e.ctrlKey);
    if (e.button === 1 || e.altKey) e.preventDefault();
  });
  on(c, 'mousemove', e => {
    const p = pos(e);
    controller.mouseMove(p.x, p.y);
  });
  on(c, 'mouseleave', () => controller.mouseLeave());
  on(c, 'dblclick', e => {
    if (result.value) return;
    const p = pos(e);
    controller.doubleClick(p.x, p.y, e.ctrlKey);
  });
  on(c, 'contextmenu', e => {
    e.preventDefault();
    if (result.value) return;
    const p = pos(e);
    controller.contextMenu(p.x, p.y, e.ctrlKey || e.altKey, e.shiftKey);
  });
  on(
    c,
    'wheel',
    e => {
      e.preventDefault();
      const p = pos(e);
      controller.wheel(e.deltaY, p.x, p.y);
    },
    { passive: false }
  );
  on(window, 'mouseup', e => controller.mouseUp(e.button));
  on(mm, 'mousedown', e => {
    if (result.value) return;
    const r = mm.getBoundingClientRect(),
      fx = (e.clientX - r.left) / MM_W,
      fy = (e.clientY - r.top) / MM_H;
    poiPick.value = null;
    if (e.altKey && e.button === 0) {
      // a marker from the minimap: the wheel opens beside the click, inside the stage
      const sr = st.getBoundingClientRect();
      controller.openPoiWheel(fx * W, fy * H, e.clientX - sr.left, e.clientY - sr.top);
      e.preventDefault();
      return;
    }
    controller.minimapDown(fx, fy, e.button);
  });
  on(mm, 'contextmenu', e => e.preventDefault());
  on(window, 'keydown', e => {
    audio.unlock();
    // the Settings panel is over the game: Esc closes it, nothing reaches the battle
    if (settingsOpen.value) {
      if (e.code === 'Escape') settingsOpen.value = false;
      return;
    }
    // developer mode: frames a second and where the time goes
    if (e.code === 'F9') {
      PERF.toggle();
      devOn.value = PERF.on;
      e.preventDefault();
      return;
    }
    if (momentOn.value) {
      endMoment(true);
      e.preventDefault();
      return;
    }
    if (cut.value) {
      if (e.code === 'Escape' || e.code === 'Enter') endCutscene();
      else if (e.code === 'Space') nextCutLine();
      e.preventDefault();
      return;
    }
    // Alt is held for a marker click: left alone, the browser would move the keyboard to its own menu
    if (e.key === 'Alt') {
      e.preventDefault();
      return;
    }
    const t = e.target as HTMLElement | null,
      typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
    if (e.code === 'Enter' && !typing && isNet.value) {
      chatPanel.value?.focus();
      e.preventDefault();
      return;
    }
    if (typing) {
      if (e.code === 'Escape') (t as HTMLElement).blur();
      return;
    }
    if (poiPick.value) {
      // the wheel is open: 1 to 5 choose, anything else closes it
      const n = /^Digit[1-5]$/.test(e.code) ? Number(e.code.slice(5)) : 0;
      if (n && !poiPick.value.poi) choosePoi(POI_KINDS[n - 1].key);
      else poiPick.value = null;
      e.preventDefault();
      return;
    }
    if (result.value) return;
    // Front mode: Tab held shows the strategy view (territory, the front line, supply links)
    if (e.code === 'Tab' && game.front) {
      renderer.strategy = true;
      e.preventDefault();
      return;
    }
    // flying a drone by hand: C switches its camera between auto, plain, thermal and night vision
    if (e.code === 'KeyC' && controller.view.pilot && !e.ctrlKey && !e.metaKey) {
      msg('Camera: ' + renderer.cycleCam());
      e.preventDefault();
      return;
    }
    if (controller.keyDown(e)) e.preventDefault();
  });
  // Tab released outside the window (Alt+Tab away) would leave the strategy view stuck on
  on(window, 'blur', () => (renderer.strategy = false));
  on(window, 'keyup', e => {
    if (e.key === 'Alt') e.preventDefault();
    if (e.code === 'Tab') renderer.strategy = false;
    controller.keyUp(e);
  });
  // a closed tab still gets logged as abandoned: keepalive lets the request outlive the page
  const onHide = () => {
    if (isNet.value || finished || !gameLogId || game.gameOver || auth.offline) return;
    finished = true;
    fetch(`/api/games/${gameLogId}/finish`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth.token },
      body: JSON.stringify({ result: 'abandoned', durationSeconds: Math.round(game.gameTime) }),
    }).catch(() => {});
  };
  window.addEventListener('pagehide', onHide);
  cleanups.push(() => window.removeEventListener('pagehide', onHide));
}

function onToggle(p: Panel) {
  if (p === 'speed') {
    if (!session.canPause) return;
    speed.value = speed.value >= 3 ? 1 : speed.value + 1;
    session.speed = speed.value;
    msg('Speed ' + speed.value + 'x');
    return;
  }
  if (p === 'troops') ctl.value?.selectTroops();
  else if (p === 'tech') showTech.value = !showTech.value;
  else if (p === 'manual') showManual.value = !showManual.value;
  else if (p === 'legend') showLegend.value = !showLegend.value;
  else if (p === 'pause') togglePause();
  else if (p === 'log') showLog.value = !showLog.value;
  else if (p === 'cinema') {
    cinematics.value = !cinematics.value;
    try {
      localStorage.setItem('greyzone.cinema', cinematics.value ? '1' : '0');
    } catch {
      /* ignore */
    }
    msg(cinematics.value ? 'Battle cutscenes on' : 'Battle cutscenes off');
  } else if (p === 'advisor') {
    advisorOn.value = !advisorOn.value;
    try {
      localStorage.setItem('greyzone.advisor', advisorOn.value ? '1' : '0');
    } catch {
      /* ignore */
    }
    msg(advisorOn.value ? 'Advisor on: a suggestion every 45 seconds' : 'Advisor off');
  } else if (p === 'audio') {
    audio.cycle();
    audioMode.value = audio.mode;
    msg('Sound: ' + (audio.mode === 'on' ? 'effects and voice' : audio.mode === 'sfx' ? 'effects only' : 'off'));
  }
}

function togglePause() {
  if (!session.canPause || result.value || cut.value) return;
  session.paused = !session.paused;
  paused.value = session.paused;
}

const gfx = computed(() => settings.gfx);
function cycleGfx() {
  settings.gfx = settings.gfx === 'low' ? 'high' : settings.gfx === 'high' ? 'ultra' : 'low';
}

function cycleBasemap() {
  const modes: BasemapMode[] = ['drawn', 'street', 'satellite'];
  basemap.value = modes[(modes.indexOf(basemap.value) + 1) % modes.length];
  tc.loadBasemap(basemap.value);
}

// ================================================================== the frame loop
let mmT = 0;
const devOn = ref(PERF.on);
function frame(now: number) {
  raf = requestAnimationFrame(frame);
  const t0 = performance.now(),
    interval = now - last;
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  const controller = ctl.value!;
  if (cut.value) advanceCutscene(elapsed);
  director.step(elapsed);
  momentTick(elapsed);
  mark('sim');
  if (!result.value) session.advance(elapsed);
  end('sim');
  mark('audio');
  audio.scan(game, controller.view, now);
  end('audio');
  if (!director.busy) controller.handleCamera(elapsed);
  controller.prune();
  for (const n of game.drainNotices(team.value, mySeat)) msg(n);
  announcePois();
  if (advisorOn.value && !result.value && !paused.value && !cut.value && !props.watch) {
    advisorT -= elapsed;
    if (advisorT <= 0) {
      advisorT = 45;
      const tip = advise(game, team.value);
      if (tip) msg('Advisor: ' + tip);
    }
  }
  if (msgTimer > 0) {
    msgTimer -= elapsed;
    if (msgTimer <= 0) msgShow.value = false;
  }
  runCoach(elapsed, controller);
  if (earnsAchievements && !result.value) {
    achT -= elapsed;
    if (achT <= 0) {
      achT = 1;
      for (const id of checkDuring(game, team.value)) {
        earnedHere.push(id);
        msg('Achievement: ' + titleOf(id));
        audio.blip();
      }
    }
  }
  objT -= elapsed;
  if (objT <= 0) {
    objT = 0.5;
    checkLevel();
  }
  if (game.gameOver && !result.value) onGameOver();
  mark('render');
  visualNow = visualNow ? visualNow + interval * CINEMA.timeScale : now;
  renderer.render(ctx, game, controller.view, visualNow, audio.shake);
  end('render');
  if (renderer.thunder) {
    audio.thunder(renderer.thunder.delay, renderer.thunder.pan);
    renderer.thunder = null;
  }
  // the minimap changes slowly: ten times a second is plenty
  mmT -= elapsed;
  if (mmT <= 0) {
    mmT = 0.1;
    mark('minimap');
    renderer.renderMinimap(mmctx, game, controller.view);
    end('minimap');
  }
  count('units', game.units.length);
  count('effects', game.effects.length);
  count('projectiles', game.projectiles.length);
  // the frame's own script time, and the time between frames the screen really shows
  if (PERF.on) PERF.part.work = (PERF.part.work || 0) + performance.now() - t0;
  frameDone(Math.min(250, interval));
  hudT -= elapsed;
  if (hudT <= 0) {
    hudT = 0.25;
    hudTick.value++;
  }
}

/** a couple of times a second: a hint or field note to show, and closing the one shown after a while */
function runCoach(elapsed: number, controller: Controller) {
  if (!coach) return;
  if (coachCard.value) {
    coachShown += elapsed;
    if (coachShown > (coachCard.value.kind === 'note' ? 24 : 20) || !settings.hints) dismissCoach();
    return;
  }
  coachT -= elapsed;
  if (coachT > 0 || result.value || cut.value || paused.value) return;
  coachT = 0.5;
  const c = coach.check(game, { team: team.value, selection: controller.selection }, 0.5);
  if (c) {
    coachCard.value = c;
    coachShown = 0;
  }
}

// ================================================================== the opening briefing
function startCutscene() {
  const b = briefingFor(game, team.value, level.value);
  cutShots = b.shots;
  cut.value = { title: b.title, lines: b.lines, index: 0 };
  session.paused = true;
  cutT = 0;
  cutDone = 0;
  const first = cutShots[0] || game.hq(team.value) || { x: W / 2, y: H / 2 };
  director.play([
    ...descent(first, b.title, (team.value === UA ? 'Ukrainian Armed Forces' : 'Russian Armed Forces') + ' · briefing'),
    briefingShot(first),
  ]);
  audio.narrate(b.lines[0]);
}

/** slow pan toward this line's map point; the line advances once it has been read out (or read silently) */
function advanceCutscene(elapsed: number) {
  const c = cut.value!;
  cutT += elapsed;
  const line = c.lines[c.index] || '';
  const readTime = 2.5 + line.length * 0.055;
  if (audio.narrating) cutDone = 0;
  else cutDone += elapsed;
  const advance = audio.narrating ? false : audio.narrateSpoke ? cutDone > 1.2 : cutT > readTime;
  if (advance) nextCutLine();
}

function nextCutLine() {
  const c = cut.value;
  if (!c) return;
  if (c.index >= c.lines.length - 1) return endCutscene();
  c.index++;
  cutT = 0;
  cutDone = 0;
  const shot = cutShots[Math.min(c.index, cutShots.length - 1)];
  if (shot) director.play([briefingShot(shot)]);
  audio.narrate(c.lines[c.index]);
}

function endCutscene() {
  if (!cut.value) return;
  cut.value = null;
  audio.cancelSpeech();
  session.paused = paused.value;
  // where the camera ends up (the headquarters, at the normal zoom), eased to by the director
  const controller = ctl.value!,
    cam = controller.view.cam,
    was = { ...cam };
  cam.z = ZOOM.base;
  controller.goHome();
  if (team.value === UA) cam.y -= 60;
  else cam.y += 60;
  controller.clampCam();
  camStart = { x: cam.x, y: cam.y };
  const home = { x: cam.x + controller.view.vw / 2, y: cam.y + controller.view.vh / 2 };
  Object.assign(cam, was);
  director.play([settle(home)]);
  msg(
    level.value
      ? 'Mission started'
      : props.watch
        ? 'Watching: both sides are played by the computer'
        : 'Skirmish started'
  );
}

// ================================================================== moments in battle
/** four times a second, look for a moment; while one plays, slow the game with the pictures */
function momentTick(elapsed: number) {
  if (momentOn.value) {
    if (session instanceof LocalSession) session.speed = baseSpeed * CINEMA.timeScale;
    if (!director.busy) endMoment(false);
    return;
  }
  momentCool -= elapsed;
  momentScan -= elapsed;
  if (momentScan > 0) return;
  momentScan = 0.25;
  const m = moments.scan(game, team.value);
  if (m && canMoment()) playMoment(m.shots);
}

/** only in a solo game being played, with nothing else going on, and not too often */
function canMoment(): boolean {
  const v = ctl.value?.view;
  return (
    !!v &&
    cinematics.value &&
    !isNet.value &&
    !props.replay &&
    !cut.value &&
    !result.value &&
    !paused.value &&
    momentCool <= 0 &&
    !v.pilot &&
    !v.drag &&
    !v.placing &&
    director.idle &&
    !showTech.value &&
    !showManual.value
  );
}

function playMoment(shots: Parameters<Director['play']>[0]) {
  baseSpeed = session.speed;
  momentOn.value = true;
  momentCool = 45;
  audio.blip();
  director.play(shots, { returnHome: true });
}

function endMoment(skip: boolean) {
  if (!momentOn.value) return;
  momentOn.value = false;
  if (skip) director.stop();
  session.speed = baseSpeed;
}

// ================================================================== level objectives
/** twice a second: is the current objective done, and should the bot still hold back? */
function checkLevel() {
  const l = level.value,
    controller = ctl.value;
  if (!l || !controller || result.value || cut.value || director.busy) return;
  game.botPassive = objIdx.value < l.passiveUntil;
  game.noGerans = objIdx.value < l.noGeransUntil;
  if (objIdx.value >= l.objectives.length) return;
  const o = l.objectives[objIdx.value];
  controller.view.marker = o.marker ? o.marker(game) : null;
  const cam = controller.view.cam;
  const ctx = {
    camMoved: Math.abs(cam.x - camStart.x) > 250 || Math.abs(cam.y - camStart.y) > 250 || cam.z !== ZOOM.base,
    selection: controller.selection,
    formation: controller.formationType,
    groups: Object.values(controller.groups).filter(list => list.length > 0).length,
  };
  if (o.done(game, ctx)) advanceObjective();
}

function advanceObjective() {
  const l = level.value!;
  msg('Step done: ' + l.objectives[objIdx.value].title);
  audio.blip();
  objIdx.value++;
  if (objIdx.value < l.objectives.length) l.objectives[objIdx.value].onStart?.(game);
  if (objIdx.value >= l.objectives.length) {
    ctl.value!.view.marker = null;
    showResult(
      true,
      'Level complete',
      l.title + ' finished. The enemy is fully awake from here: keep playing or move on to the next level.'
    );
    api
      .post('/api/progress', { levelId: l.id })
      .then(() => auth.markLevel(l.id))
      .catch(() => {});
    keepCampaign(true);
  }
}

// ================================================================== the end of the game
function showResult(won: boolean, title: string, text: string, counts = true) {
  if (earnsAchievements && counts)
    earnedHere.push(...checkEnd(game, team.value, won, props.mode === 'level' ? level.value?.id : undefined));
  dismissCoach();
  result.value = {
    won,
    title,
    text,
    stats: endScreenStats(game, team.value),
    graph: scoreGraph(game),
    report: endReport(game, team.value),
    highlights: highlights(game, team.value),
    achievements: earnedHere.map(titleOf),
  };
  ctl.value!.view.placing = null;
  ctl.value!.view.bombardMode = false;
  keepReplay();
}

/** a level's outcome goes into the campaign once: the first result counts */
function keepCampaign(won: boolean) {
  if (props.mode !== 'level' || !level.value || props.replay || props.watch || campaignRecorded) return;
  campaignRecorded = true;
  recordCampaign(game, team.value, level.value.id, won);
}

/** keep the finished solo game so it can be watched again */
function keepReplay() {
  if (isNet.value || props.replay || !(session instanceof LocalSession)) return;
  saveReplay({
    seed: seedUsed,
    side: team.value,
    difficulty: props.mode === 'level' ? (level.value?.difficulty ?? 0.7) : (props.difficulty ?? 0.7),
    start: props.mode === 'level' ? level.value?.start : props.start,
    levelId: props.mode === 'level' ? props.levelId : undefined,
    at: Date.now(),
    commands: session.record,
    map: game.map.id,
    weather: props.mode === 'level' ? undefined : props.weather,
  });
}

function onGameOver() {
  const won = game.winner === team.value;
  if (isNet.value) hub.send('ReportResult', props.matchId, game.winner);
  const text = won
    ? 'The enemy command post is gone. ' + TEAMS[team.value].name + ' holds the field.'
    : 'Enemy forces broke through and reached your command post.';
  showResult(won, won ? 'Enemy headquarters destroyed' : 'Headquarters lost', text);
  finishSolo(won ? 'won' : 'lost');
  keepCampaign(won);
}

function onMatchEnded(m: { winnerTeam: number; reason: string; winnerUsername?: string }) {
  auth.refresh();
  if (result.value) return;
  const won = m.winnerTeam === team.value;
  const why =
    m.reason === 'forfeit'
      ? won
        ? 'The other side forfeited.'
        : 'Your side forfeited.'
      : m.reason === 'disconnect'
        ? won
          ? 'The other side dropped and did not return.'
          : 'Your side was disconnected too long.'
        : m.reason === 'timeout'
          ? 'The match was cancelled before every player joined.'
          : won
            ? 'The enemy command post is gone.'
            : 'Your command post fell.';
  showResult(
    won,
    m.winnerTeam < 0 ? 'Match cancelled' : won ? 'Victory' : 'Defeat',
    why + (m.winnerUsername ? ' Winner: ' + m.winnerUsername + '.' : ''),
    m.winnerTeam >= 0
  );
}

/** report a solo game's end to the server once (the log entry may still be on its way) */
function finishSolo(res: 'won' | 'lost' | 'abandoned') {
  if (isNet.value || finished) return;
  finished = true;
  keepReplay();
  if (props.replay) return;
  const send = () =>
    api
      .post(`/api/games/${gameLogId}/finish`, {
        result: res,
        durationSeconds: Math.round(game.gameTime),
        score: Math.round(game.stats.score[team.value]),
        kills: game.stats.kills[team.value],
        losses: game.stats.lost[team.value],
      })
      .catch(() => {});
  if (gameLogId) send();
  else
    setTimeout(() => {
      if (gameLogId) send();
    }, 1500);
}

// ================================================================== markers for the teammate
function choosePoi(what: PoiKind) {
  const p = poiPick.value;
  poiPick.value = null;
  if (p) ctl.value?.setPoi(what, p.x, p.y, p.targetId);
}
function clearPoi() {
  const p = poiPick.value;
  poiPick.value = null;
  if (p?.poi) ctl.value?.clearPoi(p.poi.id);
}
/** a toast and a blip for each marker the teammate has placed since the last frame */
function announcePois() {
  if (!game.pois.length || game.poiN <= poiSeen) {
    poiSeen = Math.max(poiSeen, game.poiN);
    return;
  }
  for (const p of game.pois) {
    if (p.id <= poiSeen || p.team !== team.value || p.seat === mySeat) continue;
    // not for markers replayed while catching up after a reload
    if (game.gameTime - p.at > 3) continue;
    const who = mates.value.find(m => m.seat === p.seat)?.name || 'Your teammate';
    msg(who + ': ' + POI_KINDS.find(k => k.key === p.what)!.label + ' (press / to look)');
    audio.blip();
  }
  poiSeen = game.poiN;
}

function sendChat(text: string, teamOnly: boolean) {
  hub.send(teamOnly ? 'SendTeamChat' : 'SendMatchChat', props.matchId, text);
}

async function leave() {
  if (isNet.value && !result.value && !game.gameOver) {
    const question = allies.value.length
      ? 'Leave the match? ' + allies.value.join(' and ') + ' will play on without you.'
      : 'Leave the match? The other side wins by forfeit.';
    if (!confirm(question)) return;
    try {
      await hub.invoke('LeaveMatch', props.matchId);
    } catch {
      /* ignore */
    }
  }
  finishSolo('abandoned');
  router.push(isNet.value ? '/lobby' : '/');
}

function playAgain() {
  if (isNet.value) router.push('/lobby');
  else
    router.replace({
      path: router.currentRoute.value.path,
      query: { ...router.currentRoute.value.query, r: String(Date.now()) },
    });
}

function continuePlaying() {
  result.value = null;
}
</script>

<template>
  <div id="game-root">
    <div v-if="error" class="page">
      <div class="card">
        <h2>Could not start the game</h2>
        <p class="err">{{ error }}</p>
        <router-link to="/"><button type="button">Back</button></router-link>
      </div>
    </div>
    <template v-else-if="ready">
      <TopBar
        :game="game"
        :team="team"
        :tick="hudTick"
        :paused="paused"
        :can-pause="!isNet"
        :troops="!$props.watch && !$props.replay"
        :speed="speed"
        :basemap="basemap"
        :audio="audioMode"
        :advisor="advisorOn"
        :cinema="isNet ? undefined : cinematics"
        :opponent="opponent || undefined"
        @toggle="onToggle"
        @basemap="cycleBasemap"
        :gfx="gfx"
        @gfx="cycleGfx"
        @leave="leave"
      />
      <div id="stage" ref="stage">
        <canvas id="game" ref="canvas" :class="{ pilot: piloting }" />
        <DevOverlay v-if="devOn" />
        <div id="msg" :class="{ show: msgShow }">{{ msgText }}</div>
        <div id="paused" v-if="paused">Paused</div>
        <div id="coach" v-if="coachCard && !result" :class="coachCard.kind" role="status">
          <div class="kind">{{ coachCard.kind === 'note' ? 'Field note' : 'Hint' }}</div>
          <b>{{ coachCard.title }}</b>
          <p>{{ coachCard.text }}</p>
          <button type="button" @click="dismissCoach">Got it</button>
        </div>
        <div id="netstatus" v-if="netStatus || (isNet && (session as any)?.waiting)">
          {{ netStatus || 'Waiting for the server…' }}
        </div>
        <ObjectivesPanel
          v-if="level && objIdx < level.objectives.length && !cut"
          :level="level"
          :index="objIdx"
          :game="game"
          :team="team"
          :tick="hudTick"
          @skip="advanceObjective"
        />
        <FrontHud v-if="ctl && game.front && !cut && !replay" :ctl="ctl" :tick="hudTick" />
        <CinemaOverlay :hint="momentOn" />
        <Cutscene
          v-if="cut"
          :title="cut.title"
          :side="team"
          :lines="cut.lines"
          :index="cut.index"
          @next="nextCutLine"
          @skip="endCutscene"
        />
        <LegendPanel v-if="showLegend" />
        <BattleLog v-if="showLog" :game="game" :team="team" :tick="hudTick" @close="showLog = false" />
        <BattleLog v-else :game="game" :team="team" :tick="hudTick" feed />
        <TechPanel v-if="showTech && ctl" :ctl="ctl" :tick="hudTick" @close="showTech = false" />
        <ManualPanel v-if="showManual" :map="game.map" @close="showManual = false" />
        <PoiWheel
          v-if="poiPick"
          :pick="poiPick"
          :mate="mates.map(m => m.name).join(' and ') || 'your teammate'"
          :width="stageSize.w"
          :height="stageSize.h"
          @choose="choosePoi"
          @clear="clearPoi"
          @close="poiPick = null"
        />
        <ChatPanel
          v-if="isNet"
          ref="chatPanel"
          :messages="chat"
          :title="chatTitle"
          :team="team"
          :can-choose-audience="allies.length > 0 && foes.length > 0"
          :voice="voice?.state ?? null"
          @send="sendChat"
          @mic="voice?.toggleMic()"
          @talk-to="to => voice?.setTalkTo(to)"
          @mute="(name, muted) => voice?.setMuted(name, muted)"
        />
        <div id="overlay" v-if="result">
          <div class="card">
            <h1>{{ result.title }}</h1>
            <p class="result">{{ result.text }}</p>
            <div class="stats">
              <div v-for="[v, l] in result.stats" :key="l">
                <b>{{ v }}</b
                ><span>{{ l }}</span>
              </div>
            </div>
            <ul class="report" v-if="result.report.length">
              <li v-for="r in result.report" :key="r">{{ r }}</li>
            </ul>
            <div class="highlights">
              <h3>Highlights</h3>
              <div class="earned" v-for="a in result.achievements" :key="a">Achievement earned: {{ a }}</div>
              <ul>
                <li v-for="h in result.highlights" :key="h">{{ h }}</li>
              </ul>
            </div>
            <div class="graph">
              <div class="dim" style="font-size: 12px">
                Score over time · <span class="ua">Ukraine</span> · <span class="ru">Russia</span> · top
                {{ result.graph.max }}
              </div>
              <svg viewBox="0 0 300 80" preserveAspectRatio="none">
                <polyline :points="result.graph.ua" fill="none" :stroke="TEAMS[0].color" stroke-width="2" />
                <polyline :points="result.graph.ru" fill="none" :stroke="TEAMS[1].color" stroke-width="2" />
              </svg>
            </div>
            <div class="row">
              <button type="button" class="primary" @click="playAgain">
                {{ isNet ? 'Back to the lobby' : 'Play again' }}
              </button>
              <button type="button" v-if="!game.gameOver" @click="continuePlaying">Keep playing</button>
              <router-link to="/"><button type="button">Main menu</button></router-link>
            </div>
          </div>
        </div>
      </div>
      <div id="bottom">
        <SelectionPanel v-if="ctl" :ctl="ctl" :tick="hudTick" />
        <CommandPanel v-if="ctl" :ctl="ctl" :tick="hudTick" @tech="showTech = true" />
        <div id="mapwrap"><canvas id="minimap" ref="minimap" :width="MM_W" :height="MM_H" /></div>
      </div>
    </template>
    <div v-else class="page" style="display: flex; align-items: center; justify-content: center">
      <div class="card">
        <h2>{{ isNet ? 'Joining the match…' : 'Preparing the map…' }}</h2>
      </div>
    </div>
  </div>
</template>
