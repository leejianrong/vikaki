import { Clock, Vector3 } from "three";
import { VrmAvatar } from "./vrm-avatar.ts";
import { startCapture, toBase64 } from "./av-capture.ts";
import { RealisticAvatar } from "./realistic-avatar.ts";
import { rigNamed } from "./realistic-rigs.ts";
import type { SceneAvatar, SeatPose } from "./renderer.ts";
import { AudioSession } from "./audio-session.ts";
import { mountDemoPanel } from "./demo-panel.ts";
import { SpeechPlayer, type LiveState } from "./speech-player.ts";
import { DriverConsole } from "./driver-console.ts";
import { mountSpeechDemo } from "./speech-demo.ts";
import { createStage, frameAvatar, frameBand, Puppet } from "./stage.ts";
import { ProsodyTracker } from "@vikaki/audio";
import { EmotionSymbols } from "./symbols.ts";
import { poseFor, type EmotionPose } from "./emotion.ts";
import { FirstFrameTimer } from "./first-frame.ts";
import { MicTimeline } from "./mic-timeline.ts";
import { TimelineRecorder } from "./timeline.ts";
import type { TimelineUi } from "./timeline-ui.ts";
import type { VisemeWeights } from "./renderer.ts";
import { makeTransparent, parseEmbed } from "./embed.ts";
import { mountEmbedAudio } from "./embed-audio.ts";
import { PhonemeTrack } from "./phoneme-track.ts";
import { DEFAULT_ARTICULATION, DEFAULT_LEAD, DEFAULT_MOUTH_MODE, parseMouthMode, PhonemeMouth } from "./phoneme-mouth.ts";

const params = new URLSearchParams(location.search);
const embedOpts = parseEmbed(params);
if (embedOpts.embed) makeTransparent(document);
const hud = document.getElementById("hud");
if (hud && !embedOpts.hud) hud.hidden = true;
const say = (text: string) => {
  if (hud) hud.textContent = text;
};

const canvas = document.getElementById("stage") as HTMLCanvasElement;
const { renderer, scene, camera, resize } = createStage(canvas);
new ResizeObserver(() => resize()).observe(canvas);

/** Test and driver hook. */
declare global {
  interface Window {
    __vikaki?: {
      ready: boolean;
      avatar?: unknown;
      /** Which renderer is showing the avatar: `vrm` (cartoon) or `realistic` (a rigged character, VIK-168). */
      avatarKind?: "vrm" | "realistic";
      /** "idle" until a mic is requested, then "listening" or "error". */
      mic: "idle" | "listening" | "error";
      /** The mouth weights applied on the last frame. */
      visemes: VisemeWeights;
      /** What the avatar actually displayed for each mouth shape on the last frame (see `appliedVisemes`). */
      applied: VisemeWeights;
      /** The phonemes of the lines heard, with when each is spoken, when the hub sends them (`--phonemes`, VIK-50). Empty otherwise. */
      phonemes?: PhonemeTrack;
      /** Which mouth is on this page: `audio`, `phoneme` or `hybrid` (`?mouth=`). */
      mouthMode?: "audio" | "phoneme" | "hybrid";
      /** What the page recorded on one clock: frames, events, speech pieces and audio. Only with the speech demo or `?timeline=1`. */
      timeline?: TimelineRecorder;
      /** The timeline dock (speech demo): which view is showing, switching it, and exporting what it shows. */
      timelineUi?: TimelineUi;
      /** Show an emotion now (what the driver's `emotion` and `intensity` do). Unknown names are neutral. */
      setEmotion(emotion: string | undefined, intensity?: number): void;
      /** Start or end the thinking pose, as `turn_started` and `turn_ended` do. */
      setThinking(on: boolean): void;
      /** What the preset for `emotion` at `intensity` says. For tests to compare against `emotionPose`. */
      presetPose?: (emotion: string, intensity: number) => EmotionPose;
      /** The emotion on show after the last frame, and the symbol drawn for it. */
      emotionPose?: EmotionPose;
      /** In mic mode: the voice cues found so far (stress, rising ending, pause), and the head pose applied on the last frame. */
      prosody?: { cues: { cue: string; t: number }[] };
      head?: { pitch: number; yaw: number; roll: number };
      /** The part of the head pose that came from voice gestures (a nod, a lift), without the idle sway, and the largest of each seen on any frame so far. */
      gesture?: { pitch: number; roll: number };
      gesturePeak?: { pitch: number; roll: number };
      /** The persona this page shows (`?persona=`) and the avatar file it loaded. */
      persona?: string;
      /** True on the audio-only page (`?render=off`), which draws nothing. */
      audioOnly?: boolean;
      avatarUrl?: string;
      /** Eyelid closure applied on the last frame, and how many blinks have started. */
      blink: number;
      blinks: number;
      setVisemes(w: VisemeWeights): void;
      /** Set when the page is connected to a hub (`?live=1`). `events` lists what it reported to the driver. */
      live?: { state: LiveState; soundBlocked: boolean; events: string[] };
      /** The audio context's state, how many buffers have gone to the speakers, and the audio clock (it only runs while the state is "running"). */
      audio?: { state: string; played: number; time: number | undefined; /** The table voices' level, and the gain node's value once one exists (VIK-109). */ voice?: { volume: number; muted: boolean; gain: number | undefined } };
      /** True if the avatar has eye bones; false means eye level is estimated. */
      eyeBones?: boolean;
      /** On the table page (`?seats=`) only: one entry per seat, left to right. `symbol` is the mark over the head ("dots" while thinking), or null. */
      table?: { seats: { seat: string; persona?: string; avatarUrl: string; x: number; visemes: VisemeWeights; symbol: string | null; /** Where the head is turned to look at the speaker, and the whole head pose now, in radians. */ look: number; /** The thing in the room being looked at now, if any (VIK-102). */ glance?: string; /** The fidget running now (VIK-103). */ fidget?: string; yaw: number; pitch: number; roll: number; /** In the 3D view: metres the knees are ahead of the hips toward the table (positive: the legs run under it). */ kneeReach?: number; /** Since the last `resetPeaks()`, over every frame drawn. */ peak: { yawMin: number; yawMax: number; mouth: number; symbols: Set<string>; /** The seat was told it is thinking, whether or not a frame drew the dots. */ thought: boolean; /** The names of the things in the den this seat glanced at (VIK-102). */ glances: Set<string>; /** The kinds of fidget this seat has done (VIK-103). */ fidgets: Set<string> } }[]; /** Seats whose mouth was the widest (over 0.3), in order, one entry per change. */ spoke: number[]; resetPeaks(): void; /** `table` when the seats sit round a 3D table (`?view=table`), else `row`. */ view: "row" | "table"; /** `?layout=duet`: the band the host draws over (CSS pixels, nothing of the avatars is in it), whether the avatars are stacked above it (a narrow canvas), each avatar's brightness (the speaker's is 1, the other's less) and halo strength, and the seat in the light, or null. */ duet?: { band: { left: number; top: number; width: number; height: number }; stacked: boolean; lit: number[]; halo: number[]; speaker: string | null }; /** In the 3D view: what `table_state` has put on the table, for tests. */ props?: { /** Whether each seat's chips are being riffled (VIK-105). */ restacking: boolean[]; /** How far each seat's cards are lifted in a peek (VIK-104). */ peeked: number[]; boardCards: number; seatCards: number[]; chips: number; dealer: string | undefined; pot: string | undefined; handsFaceUp: boolean }; /** Sound effects (VIK-122): the cues asked for while unmuted, sounding or not; the level and mute. */ sfx?: { cues: string[]; volume: number; muted: boolean }; /** Playback (VIK-135): the game can be paused, is paused, the page is reviewing an older state, and where. */ transport?: { available: boolean; paused: boolean; reviewing: boolean; position: number; length: number }; /** Decisions acted by the hands or, where the arms cannot, a nod (VIK-137). */ acted: { seat: string; act: string; how: "arms" | "nod" }[]; /** Whose thoughts the table voices now (VIK-98). */ listen: { mode: "seat" | "all" | "off"; seat?: string }; /** The camera (VIK-95): the shot on, whether it is gliding, and where it is. */ camera?: { shot: string; director: boolean; moving: boolean; position: number[]; /** The POV grid (VIK-100): how often it is drawn (every this many frames) and the viewpoint of each tile. */ grid?: { every: number; tiles: { seat: string; position: number[]; fov: number }[] } }; /** What the last single-shot frame cost (VIK-107): draw calls and triangles (the same on every machine) and a smoothed frame time in ms (not, it depends on the machine). */ den?: { triangles: number; targets: string[] }; render?: { calls: number; triangles: number; frameMs: number }; /** Freeze a seat's arms mid-act, or let go with `undefined`, to look at the pose in a picture. */ /** Hold a seat's glance at a named thing in the den, or let go with `undefined` (VIK-102); false when it cannot look there. */ /** Hold a seat's peek at the cards at this amount from 0 to 1, or let go with `undefined` (VIK-104). */ /** Hold a seat's chip restack at this phase from 0 to 1, or let go with `undefined` (VIK-105). */ /** Hold a seat in an idle extra (`tap`, `lean`, `stretch` or `scratch`) at a phase from 0 to 1, or let go with no kind (VIK-106). */ holdExtra(seat: number, kind: string | undefined, phase: number): void; holdRestack(seat: number, phase: number | undefined): void; holdPeek(seat: number, amount: number | undefined): void; holdGlance(seat: number, target: string | undefined): boolean; holdAct(seat: number, act: string | undefined, phase?: number): void; };
    };
  }
}
const api: NonNullable<Window["__vikaki"]> = { ready: false, mic: "idle", visemes: {}, applied: {}, blink: 0, blinks: 0, setVisemes: () => {}, setEmotion: () => {}, setThinking: () => {} };
window.__vikaki = api;

// `?bg=00b140` paints the page a solid colour: video cannot be transparent, so a feed picks one (or a green for chroma keying).
const bg = params.get("bg");
if (bg && /^[0-9a-f]{6}$/i.test(bg)) document.body.style.background = `#${bg}`;

const baseUrl = import.meta.env.BASE_URL;
const persona = params.get("persona") ?? undefined;
let avatarUrl = params.get("avatar") ?? `${baseUrl}avatars/cookieman.vrm`;
/** One line of the hub's `personas.json`. No `kind` means a VRM. */
interface PersonaEntry { name: string; avatarUrl: string; kind?: "realistic"; rig?: string; texturesUrl?: string; pose?: SeatPose }
let entry: PersonaEntry | undefined;
const demo = params.get("demo") === "1";
const seed = Number(params.get("seed") ?? Date.now());
// The mouth follows the audio (`audio`), the phonemes the voice spoke (`phoneme`), or the phonemes' shapes opened by the audio's loudness (`hybrid`): VIK-51, ADR-0048.
const phonemes = new PhonemeTrack();
api.phonemes = phonemes;
const mouthMode = parseMouthMode(params.get("mouth"), DEFAULT_MOUTH_MODE);
api.mouthMode = mouthMode;
const session = new AudioSession(`${baseUrl}profiles/default.bin`, {
  wrapMouth: mouthMode === "audio" ? undefined : (d) => new PhonemeMouth(d, phonemes, { mode: mouthMode, articulation: Number(params.get("articulation") ?? DEFAULT_ARTICULATION), lead: Number(params.get("lead") ?? DEFAULT_LEAD) / 1000 }),
});
api.audio = { get state() { return session.state; }, get played() { return session.played; }, get time() { return session.time; } };
const embedAudio = mountEmbedAudio({ session, embed: embedOpts, params }); // embed mode only: the "click for sound" button and the messages to the host (VIK-66)

try {
  if (persona && !params.has("avatar")) {
    // A page that shows one persona looks like it: the hub's personas file says which avatar that is.
    const res = await fetch(`${baseUrl}personas.json`);
    const known = res.ok ? ((await res.json()) as PersonaEntry[]) : [];
    const found = known.find((p) => p.name === persona);
    if (!found) throw new Error(`no persona "${persona}" on this hub${known.length ? ` (known: ${known.map((p) => p.name).join(", ")})` : " (it has no personas file)"}`);
    avatarUrl = found.avatarUrl;
    entry = found;
  }
  api.persona = persona;
  api.avatarUrl = avatarUrl;
  const realistic = entry?.kind === "realistic" || /\.(fbx|glb|gltf)(\?|$)/i.test(avatarUrl);
  const avatar: SceneAvatar = realistic ? await RealisticAvatar.load(avatarUrl, rigNamed(entry?.rig), entry?.texturesUrl) : await VrmAvatar.load(avatarUrl);
  api.avatarKind = realistic ? "realistic" : "vrm";
  if (params.get("capture") === "1") {
    // Recorded with sound for `vikaki stream --webm` (VIK-171): the renderer's collector takes each chunk, in order.
    const collect = (window as unknown as { __vikakiChunk?: (base64: string) => unknown }).__vikakiChunk;
    if (collect) {
      await session.prepare();
      let queue: Promise<unknown> = Promise.resolve();
      startCapture({
        canvas,
        audio: session.captureStream(),
        fps: Number(params.get("capfps") ?? 30),
        onChunk: (blob) => {
          queue = queue.then(async () => collect(toBase64(new Uint8Array(await blob.arrayBuffer()))));
        },
      });
    } else console.warn("capture=1 needs a collector (vikaki stream --webm); nothing is recorded");
  }
  scene.add(avatar.scene);
  if (params.get("seat") === "1") avatar.seat?.(entry?.pose); // seated, as the persona's `pose` says (ADR-0019), so a camera can see the body
  const shot = params.get("frame"); // head (default), bust (to the waist) or body
  api.eyeBones = (shot === "bust" || shot === "body" ? frameBand(camera, avatar, shot === "bust" ? 0.55 : undefined) : frameAvatar(camera, avatar)).eyeBones;

  let manual: VisemeWeights = {};
  api.avatar = avatar;
  api.setVisemes = (w) => {
    manual = w;
  };

  const puppet = new Puppet(avatar, seed, params.get("still") !== "1");
  const { head, top } = avatar.framing();
  const symbols = new EmotionSymbols(new Vector3(head.x, (head.y + top) / 2, head.z + 0.05), (top - head.y) * 1.2);
  if (!realistic) scene.add(symbols.group); // the manga marks (a bang, sparkles) suit a cartoon, not a realistic face
  api.setEmotion = (e, i) => puppet.emotion.set(e, i);
  api.setThinking = (on) => puppet.emotion.think(on);
  api.presetPose = poseFor;
  if (params.has("emotion")) puppet.emotion.set(params.get("emotion")!, params.has("intensity") ? Number(params.get("intensity")) : 1);

  /** Start the mic. A failure leaves the avatar idle with a visible error, never a frozen frame. */
  async function startMic(): Promise<void> {
    try {
      await session.startMic();
      api.mic = "listening";
      say(session.state === "running" ? "vikaki · mic on" : "vikaki · click the page to start the mic");
      panel?.setMic(true);
      panel?.status("");
    } catch (err) {
      api.mic = "error";
      console.error(err);
      say(`mic error: ${(err as Error).message}`);
      panel?.setMic(false);
      panel?.status(`Mic error: ${(err as Error).message}`);
    }
  }
  function stopMic(): void {
    session.stopMic();
    api.mic = "idle";
    say("vikaki");
    panel?.setMic(false);
  }

  const panel = demo
    ? await mountDemoPanel({
        hold: (w) => (manual = w),
        blink: () => puppet.triggerBlink(),
        toggleMic: async () => (session.listening ? stopMic() : startMic()),
        playFile: async (f) => {
          panel?.status(`Playing ${f.name}…`);
          api.mic = "idle";
          panel?.setMic(false);
          try {
            await session.playFile(f);
            panel?.status("");
          } catch (err) {
            panel?.status(`Could not play that file: ${(err as Error).message}`);
          }
        },
      })
    : undefined;

  const speechDemo = params.get("demo") === "speech";
  const firstFrame = new FirstFrameTimer();
  const timeline = speechDemo || params.get("timeline") === "1" ? (api.timeline = new TimelineRecorder()) : undefined;
  const micTimeline = timeline ? new MicTimeline(timeline) : undefined; // in mic mode, the microphone's phrases go on the timeline too
  if (timeline && !speechDemo && params.get("dock") === "1") {
    // The dock outside the speech demo (the demo mounts its own): `?mode=mic&timeline=1&dock=1` shows the microphone's phrases.
    await (await import("./ui/material.ts")).loadMaterial();
    api.timelineUi = (await import("./timeline-ui.ts")).mountTimeline(timeline);
  }
  if (params.get("live") === "1" || speechDemo) {
    const live = { state: "connecting" as LiveState, soundBlocked: true, events: [] as string[] };
    api.live = live;
    const url = new URL("/ws", location.href);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    let lineOn = false; // a line is being heard: a silent reaction would talk over its feeling
    const player = new SpeechPlayer({
      url: url.href,
      persona,
      timer: firstFrame,
      // The face follows the line: its emotion while it is heard, then a moment's lingering before relaxing.
      onTurn: (thinking) => puppet.emotion.think(thinking),
      onEmotion: (e, i, phase) => {
        lineOn = phase === "start";
        if (phase === "start") puppet.emotion.set(e, i);
        else puppet.emotion.release(0.7);
      },
      onReact: (r) => {
        if (lineOn || puppet.emotion.thinking) return; // a line's own feeling and a turn's thinking pose win over a silent reaction
        if (r.emotion !== undefined) puppet.emotion.react(r.emotion, r.intensity, r.seconds);
        if (r.gesture) puppet.reaction.play(r.gesture);
      },
      session,
      sessionId: params.get("session") ?? undefined,
      onLifecycle: (e) => embedAudio?.bridge.send(e), // embed mode: tell the framing page (ADR-0020), if it named itself
      onReport: (what) => {
        live.events.push(what);
        const [kind, ...id] = what.split(":");
        timeline?.event(kind!, id.join(":"));
        if (kind === "interrupted") phonemes.clear(id.join(":"));
        phonemes.prune(performance.now());
      },
      onScheduled: (slice) => {
        timeline?.scheduled(slice);
        if (slice.phonemes) phonemes.add(slice.utteranceId, slice.startPerfMs, slice.phonemes);
      },
      onSentence: (s) => timeline?.sentence(s.utteranceId, s.index, s.text, s.samples, s.sampleRate),
      onState: (state, soundBlocked) => {
        live.state = state;
        live.soundBlocked = soundBlocked;
        hud();
      },
    });
    const who = persona ? ` · ${persona}` : "";
    const hud = () => say(live.state !== "connected" ? `vikaki${who} · ${live.state}` : live.soundBlocked ? `vikaki${who} · click the page to hear the avatar` : `vikaki${who} · live`);
    const unblock = () =>
      void session.resume().then(() => {
        live.soundBlocked = !session.running;
        hud();
      });
    window.addEventListener("pointerdown", unblock);
    window.addEventListener("keydown", unblock);
    if (embedAudio) embedAudio.onHumanUtterance = (speech) => void player.sendHumanUtterance(speech); // a human's speech from the framing page, for the seat's driver (VIK-69)
    player.start();

    if (speechDemo) {
      // This page is also the driver, so you can type text and watch the whole round trip.
      const driver = new DriverConsole(url.href, {
        state: (state, info) => ui.onState(state, info),
        message: (message) => ui.onMessage(message),
      });
      const ui = await mountSpeechDemo({ driver, timeline, unlockSound: unblock, soundBlocked: () => !session.running, mouthMode, phonemesSeen: () => phonemes.added });
      if (timeline) api.timelineUi = (await import("./timeline-ui.ts")).mountTimeline(timeline);
      driver.connect();
    }
  }

  api.ready = true;
  say(params.get("live") === "1" ? "vikaki · connecting" : "vikaki");

  const clock = new Clock();
  let lastBlinks = 0;
  const prosody = new ProsodyTracker();
  api.prosody = { cues: [] };
  let frame = 0;
  renderer.setAnimationLoop(() => {
    const mouth = Object.keys(manual).length > 0 ? manual : (session.lipsync?.weights ?? {});
    const dt = clock.getDelta();
    // In mic mode, answer the way the voice goes: read it every other frame (pitch needs little more than 30 times a second).
    if (session.listening && ++frame % 2 === 0) {
      const w = session.micWindow();
      if (w) {
        micTimeline?.push(w.samples, w.sampleRate, performance.now());
        for (const e of prosody.push(w.samples, w.sampleRate, performance.now() / 1000)) {
          puppet.gestures.cue(e.cue);
          api.prosody!.cues.push({ cue: e.cue, t: e.t });
          if (api.prosody!.cues.length > 500) api.prosody!.cues.shift();
        }
      }
    }
    puppet.update(dt, mouth);
    api.head = puppet.head;
    api.gesture = puppet.gesture;
    api.gesturePeak ??= { pitch: 0, roll: 0 };
    api.gesturePeak.pitch = Math.max(api.gesturePeak.pitch, puppet.gesture.pitch);
    api.gesturePeak.roll = Math.max(api.gesturePeak.roll, Math.abs(puppet.gesture.roll));
    symbols.update(dt, puppet.emotion.pose);
    api.emotionPose = puppet.emotion.pose;
    api.visemes = puppet.visemes;
    api.applied = puppet.applied;
    firstFrame.frame(performance.now(), Object.values(mouth).reduce((a, w) => a + (w ?? 0), 0)); // what lip sync asked for, not the resting smile
    if (timeline) {
      timeline.frame(mouth, puppet.applied, session.lipsync?.volume ?? 0, puppet.blink);
      if (puppet.blinks !== lastBlinks) timeline.event("blink");
      lastBlinks = puppet.blinks;
    }
    api.blink = puppet.blink;
    api.blinks = puppet.blinks;
    renderer.render(scene, camera);
    panel?.update({ visemes: api.visemes, blink: api.blink, volume: session.lipsync?.volume ?? 0 });
  });

  if (params.get("mode") === "mic") {
    const resume = () => void session.resume(); // a click may be needed before audio starts
    window.addEventListener("pointerdown", resume, { once: true });
    await startMic();
  }
} catch (err) {
  console.error(err);
  say(`error: ${(err as Error).message}`);
}
