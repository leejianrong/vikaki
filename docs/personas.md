# Personas

A persona is a named character: which avatar it looks like, which voice it speaks with, how it usually feels, and a note on its manner. They live in a YAML file you pass to the server, and drivers refer to them by name, so a game or an LLM never holds voice or avatar details (PLAN.md, S7).

```yaml
personas:
  ada:
    avatar: packages/engine/public/avatars/cookieman.vrm   # required: a .vrm file, relative to this file
    voice: af_heart       # a voice id for the speech engine (Kokoro voice names)
    emotion: happy        # used for lines that name no emotion of their own
    style: warm, quick-witted, a little teasing   # a note for whoever writes the lines; never spoken
    pose: { arms: { forward: 1.0, down: 1.0, elbow: 0.9 }, hip_drop: 0.45 }   # optional: how it sits in the 3D table view (ADR-0019)
```

```bash
pnpm serve --personas personas.example.yaml
pnpm --silent vikaki say --persona ada "Good morning everyone."
```

## A realistic character (ADR-0052, VIK-168/169)

A persona can name a rigged realistic character instead of a VRM: an `.fbx`, `.glb` or `.gltf` with ARKit-style morph targets and a Biped-style skeleton.

```yaml
personas:
  guest:
    avatar: guest/Business_Female_01_facial.fbx   # .vrm, .fbx, .glb or .gltf
    rig: rocketbox                                # which rig description (bone and morph names); the default is the first
    textures: guest/tex                           # a folder; an FBX carries texture paths, not pixels (a glTF needs none)
    voice: af_heart
```

- The hub serves the model at `/avatar/personas/<name>.<ext>` and each texture at `/avatar/personas/<name>/textures/<file>`: files directly in that folder, by name, nothing else. `personas.json` adds `kind: "realistic"`, `rig` and `texturesUrl` for such a persona; a VRM persona's entry is unchanged. All additive: the format `version` stays 1.
- Put every texture the FBX names in the folder. The rig uses the colour, normal and opacity maps; the `*_specular` maps are asked for and ignored, so a missing one is a harmless 404 in the console.
- The avatar page takes two optional parameters: `seat=1` seats the avatar with the persona's `pose` (ADR-0019), and `frame=bust|body` frames to the waist or the whole body (the default frames the head).
  `http://127.0.0.1:8787/avatar?persona=guest&seat=1&frame=body`

  ![The Rocketbox guest through the engine page, seated, full body, mouth open](img/realistic-guest.png)
- A realistic character is alive without a driver asking: it breathes, its eyes rest on the listener with small movements and now and then glance away (up while it thinks), it blinks, and its brows, cheeks and mouth show the emotion a line names. `?still=1` holds the chest and eyes at rest so pictures can be compared. The cartoon marks (a bang, sparkles) are not drawn on a realistic face. Neutral, happy, surprised, sad, worried and angry:

  ![Six emotions on the realistic guest](img/realistic-emotions.png)

  Known tuning: in "happy" one eyelid sits a little lower than the other.
- A rig is data in `packages/engine/src/realistic-rigs.ts`. Only `rocketbox` exists today ([Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT). The character is not bundled: it is about 70 MB, so mount it (the image's `/data`) or point at it on disk.

## What a game can rely on (VIK-131)

A game that runs a released Vikaki image and brings its own characters depends on these, and they stay put across minor versions:

- **The file.** `VIKAKI_PERSONAS` (or `--personas`) names a YAML file. In the image, mount your folder at **`/data`** (`-v $PWD:/data`, read-only is fine) and set `VIKAKI_PERSONAS=/data/personas.yaml`. An `avatar` is resolved against the file's folder, so `avatar: mine.vrm` finds `/data/mine.vrm`; an absolute path is used as written.
- **The bundled avatars** are at **`/app/avatars/<name>.vrm`**: `cactusboy`, `cookieman`, `froggy`, `lilbro`, `mushy`, `snowy`, `wambo` (licences in `packages/engine/ASSETS.md`). `/app/personas.example.yaml` is an example only: copy it, do not depend on it.
- **The format.** The top-level keys are `version` (optional, `1`) and `personas`; each persona takes `avatar` (required), `voice`, `emotion`, `style` and `pose`, as above. Format version **1** is what this build reads. Within a version, changes are additive: new optional fields, never a renamed or removed one, and a field's meaning does not change. A file with another `version` is refused at start with a message that says which version this build reads; a misspelled field is refused too, so a file never half works. A change that breaks a file would be a new `version`, announced in the release notes, with the old one still read for at least one minor release.
- **What the hub serves** for pages and drivers: `/avatar/personas.json` and `/avatar/personas/<name>.vrm`, and `welcome.personas` (the names).

`PERSONAS_FORMAT_VERSION` in `packages/server/src/personas.ts` is the number a test pins; a docker test starts the image with a mounted file naming both a bundled avatar and its own.

## What a persona does

- **Voice.** A line naming `ada` is spoken with ada's voice. A persona with no `voice` uses the engine's own default. (Without a personas file, the persona name itself is passed as the voice id, as before.)
- **Default emotion.** A line that names a persona but no `emotion` gets the persona's. An explicit `emotion` on the line wins.
- **Look.** `/avatar/personas.json` lists the personas (name, avatar URL, voice, emotion, style, pose) and `/avatar/personas/<name>.vrm` serves each avatar by name, never by path, so only the avatars the file names can be fetched. A page that shows one persona uses these (V3.5).
- **Pose.** Only the 3D table view reads `pose` (ADR-0019). `arms` is `hang` (leave them at the sides: for stick-armed models) or `forward`, `down` and `elbow` in radians; `hip_drop` is 0 to 1 of the hips' standing height. Leave it out for the defaults, which suit Cookieman.
- **Unknown names.** With a personas file, a line naming a persona that is not in it is refused with `error` `unknown_persona` (the message lists the known names), nothing is spoken or shown, and the rest of a streamed line is ignored without a second error. The hub stays usable. `welcome` carries `personas` (the names) so a driver can check first. The MCP `set_persona` tool does that over HTTP, keeps the previous persona on a mistake, and returns the persona's `style` on success.

## One page per persona

Open an avatar page with `?persona=ada` (for example `http://127.0.0.1:8787/avatar?persona=ada&live=1`) and it loads ada's avatar from the hub and shows only ada: it plays only the lines that name `ada`, shows only the turns that name `ada`, and tells the hub which persona it shows in `hello`. Open `?persona=ben` in another tab and the two avatars take turns as a driver sends lines for each, with their own look and voice. A page with no `?persona=` still shows every line (one avatar for everyone, as before).

- The hub keeps time for a line itself, and tells the driver `speech_started` and `speech_finished` on schedule, when no open page shows that line's persona, so a driver never waits on a page that is not there.
- `turn_started` and `turn_ended` take an optional `persona` so the right page thinks; `vikaki say --persona ben --think 2` sets it.
- A `?persona=` the hub does not have shows an error in the corner of the page listing the ones it does.
- The second avatar in `personas.example.yaml` terms is Snowy (`packages/engine/public/avatars/snowy.vrm`, CC0, see `ASSETS.md`).

## One page for a whole table: `?seats=`

`http://127.0.0.1:8787/avatar?seats=3` puts three avatars side by side in one scene, one per seat, for watching a table of LLM players on one screen ([ADR-0017](adr/0017-one-driver-per-seat.md)). The page shows every line, plays each on the avatar of the seat it names, and gives that avatar the lip sync, the line's emotion and its turns' thinking pose; the others blink and sway.

- `seats=3`: seats `seat-1` to `seat-3`, taking the hub's personas in order (reused in turn if there are fewer).
- `seats=ada,ben,cy`: bare names are personas for `seat-1`, `seat-2`, `seat-3`.
- `seats=north:ada,south:ben`: seat ids named, each with its persona.
- `view=table` (VIK-62, [ADR-0019](adr/0019-seated-pose-on-scene-avatar.md)): seat them round an oval felt table (VIK-87: 2.9 m by 1.6 m, so three players sit well apart, and the layout goes round the whole table for five to eight) instead of in a row, hands on the table, heads turning to the speaker. The table's height comes from where the avatars' hands rest, and each persona's `pose` can tune its arms and hips. `table_state` is drawn on the felt: the board and each seat's cards (a folded seat's go), chip stacks and bets (one column per colour: black 100, blue 25, red 5, white 1, each at most ten high, so it is for the eye, not for counting), the pot in the middle, and the dealer button. The plates then say only name, stack and bet. An avatar that cannot sit keeps the page on the row, and the HUD says so.
- Up to 8 seats. A persona the hub lacks shows an error in the corner, listing the ones it has. With no personas file the seats alternate the two bundled looks.
- A line finds its avatar by its `seat_id`, else by its `persona`. A seat driver (`hello` with `seats`) gets its seat's persona filled in, so a line needs to name only its seat.
- The avatars let their arms hang so neighbours do not cross, and the camera backs off until the whole row fits, again when the window changes shape. The canvas size stays in CSS, as on every page.
- **Looking at the speaker** (VIK-58). While a line is heard, every seat but the speaker turns its head toward the speaker (a seat that is thinking draws the glance when nobody is talking), more for one further away and never past about 25 degrees, and looks ahead again when the line ends. It needs no message: the page works it out from where the avatars stand.
- **Silent reactions** (VIK-58). A `react` event ([protocol.md](protocol.md)) gives one seat a feeling for a moment and a nod, shake or tilt, with no speech. It is ignored while that seat is speaking or thinking. The same event works on a one-persona page (`?persona=`).
- **The overlay** (VIK-59). The page draws the game's `table_state` ([protocol.md](protocol.md)) over the scene, and holds no game logic: what it shows is what the game sent. At the top, a region named *Table* with the pot, the street and the board. Under each avatar, a plate named for the seat's persona with its stack and bet, its cards (face down when the game sends `back`), a *D* badge for the dealer, and a coloured border and `aria-current` on the seat whose turn it is; a folded seat is dimmed. At the bottom, a log named *Transcript* with the last three lines said, as they arrive. Until a `table_state` arrives the plates show names only.
- **The 3D table's props** (VIK-84, [poker-table.png](img/poker-table.png)). Cartoon-sized cards you can read from the camera: five outlined places for the flop, turn and river, the board leaning toward you; each seat's two cards face down in front of it until the showdown turns them over (the panel shows them meanwhile); chip stacks in four colours by each seat and a pot pile with a label ("Pot 14") in front of the board; a dealer button marked D. The camera sits a little higher than the row view's so the felt shows.
- **The spectator panel** (VIK-83). In the 3D view (`view=table`) a side sheet shows the pot, the street and the board, then one card per seat: its two cards, its hand in words ("pair of kings"), its chance to win as a bar, its stack and bet, and what it did last. `hand`, `win` and `action` are optional fields of a seat in `table_state`; the game works them out (the page does no poker) and sends the first two only when the cards may be seen. It is on by default in the 3D view, off in the row and when embedded; `panel=1` or `panel=0` decides. On a narrow screen it goes under the table. Drag its left edge to resize it (or focus the handle, `Resize panel`, and use the arrow keys, Shift for big steps, Home and End, double-click to reset); the width is remembered, and from 640 px the pot and hands sit on the left and the chat and thoughts on the right (VIK-111).
- `make demo-table` serves a table of three with `personas.table.example.yaml`, and `make table-hand` (`vikaki table-demo`) plays a scripted hand of poker on it with one driver per seat.
- The hub speaks one line at a time, so one seat's mouth moves at once. `window.__vikaki.table.seats` lists each seat's persona, avatar, position, mouth and symbol for tests.

## Heard but not seen: `?render=off`

`http://127.0.0.1:8787/avatar?render=off&persona=ada&live=1` is an **audio-only page**: it plays ada's lines through the speakers and reports `speech_started` / `speech_finished` to the driver exactly like an avatar page, but loads no Three.js scene, no VRM and no lip-sync code, creates no WebGL context and draws nothing (the page entry picks the audio-only chunk, about a kilobyte). A seat nobody is looking at costs almost nothing, yet can still be heard. Its timing report has `audio_ms` and no `frame_ms`. When no page at all shows a persona, the hub keeps time itself and nothing is heard.

## The file is checked at start

`vikaki serve` refuses to start, naming the persona and the problem, if: the file is not valid YAML; there is no `personas:` map or it is empty; a persona is not a map; a persona has no `avatar`, or its `.vrm` file does not exist; `emotion` is not one of the seven; a name is longer than 64 characters; or a field is misspelled (`voise:`), so a typo is never silently ignored.
