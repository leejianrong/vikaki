# How to embed the avatar page in a game's page

For a game that frames `/avatar` in an `<iframe>` so its players have faces and voices (first user: Wavelength, VIK-E6). The hub and the avatar page keep the voice, faces and audio; the game page draws nothing of the avatars and plays no sound itself. A game server drives the hub with `vikaki-client`, one driver per seat ([ADR-0017](adr/0017-one-driver-per-seat.md)); the browser never talks to the hub except through this page.

**To see all of this working, run `make demo-embed`.** It builds, starts a hub and a stand-in game page on two different ports (free ones, starting at 8765 and 8787, so it does not clash with another project) and opens the page: the duet layout in a frame with a placeholder dial in the clear band, a box to type a line for either seat, Start sound (the `unlock` message), Cancel, and two logs, one for what the frame posts to the page and one for what the game server's drivers hear. Add `--tts kokoro` through `pnpm --silent vikaki embed-demo` for the real voice after `make install-voice`.

Each section below says which card added it. To pin a version, see "Stability" below.

Your game draws its own panels, dials and captions around the frame: there is no generic overlay message to ask the page to draw them ([ADR-0045](adr/0045-games-draw-their-own-panels-around-the-avatar-page.md)). Use `names=1` and `captions=1` if the page's own plates and transcript are enough, and the speech events below to follow who is speaking.

## Stability: what a game can rely on (VIK-132)

The embed surface is the URL parameters in the table below and the `postMessage` messages in "Sound" and "A human's speech" (`audio_locked`, `audio_unlocked`, `unlock`, `audio_status`, `speech_started`, `speech_finished`, `speech_interrupted`, `human_utterance`) with their fields.

- **Additive only within a major version.** A new message, a new optional field or a new URL parameter may appear in any release. A message type is never renamed or removed, a field never changes meaning, and a parameter's default does not change. A change that would break a game waits for the next major version (`protocol_version` 2) and is announced in the release notes first.
- **So ignore what you do not know.** Your listener should skip a `type` it does not recognise and a field it did not expect; the page does the same for your messages (an unknown `type` is dropped, extra fields on a known one are fine).
- **How a game checks the version.** Pin the image tag (`ghcr.io/leejianrong/vikaki:0.2`), and have your game server, which is a driver, read `protocol_version` from the hub's `welcome` (every message carries it; it is `1` today) and refuse to start a game on a number it does not know. The embedded page and the hub are one build, so the page's messages follow the hub's version; there is no separate embed version to keep in step.
- **Pinned by tests.** `EMBED_TO_PARENT` and `EMBED_FROM_PARENT` in `packages/engine/src/embed-bridge.ts` list the messages and a unit test fails if one is renamed or removed, or if one is missing from this file. Changing the list means changing this section too.

## The URL

```html
<iframe src="http://127.0.0.1:8787/avatar?seats=2&embed=1&hud=0" allow="autoplay"
        style="border:0;width:100%;height:100%"></iframe>
```

| Parameter | What it does |
| --- | --- |
| `seats=N` or `seats=north:ada,south:ben` | The table page: one avatar per seat ([personas.md](personas.md)). Without it, the page shows one avatar, `persona=` picks which. |
| `embed=1` | Avatars only (VIK-64). See below. |
| `bg=00b140` | A solid background, six hex digits. Without it the background is transparent. |
| `layout=duet` | Two seats facing each other round a clear central band (VIK-68). See below. |
| `parent=<origin>` | The origin of the page that frames this one, such as `http://127.0.0.1:8765`: a bare `http(s)` origin, no path, never `*`. Turns on the messages in "Sound" below. Without it the page sends and obeys nothing. |
| `names=1`, `captions=1` | In embed mode, bring back the name plates under the avatars and the transcript strip. Off by default. |
| `hud=1` | In embed mode, show the small status line in the corner. Off by default (it is on outside embed mode). |

## `embed=1`

Draws the avatars and nothing else: no pot or board strip, no name plates, no transcript, no status line, no side panel, dock or controls. The background is transparent, so the host page shows through; `&bg=` paints a solid colour instead.

Things to know:

- The page drops its own `color-scheme`. A framed document is only see-through when its colour scheme matches the page around it; with `light dark` a dark-mode visitor on a light page would get a grey box.
- The canvas fills the frame and is sized by the stylesheet, so size the iframe, not the canvas.
- Without `embed=1` nothing changes.

## `layout=duet`

For a two-player game that draws its own board between the players. Needs `seats=2` (any other number is an error on the page). Works with `embed=1`.

- **Wide canvas (772 px or more):** the left seat on the left, the right seat on the right, each turned about 30 degrees toward the other, and a **band 440 px wide, centred, full height** with nothing of the avatars in it. Draw your dial there. The avatars hug the band and are as big as the height and the room beside the band allow.
- **Narrow canvas (under 772 px, a phone):** the avatars stand side by side above a **full-width band** at the bottom, as tall as a half-circle dial (half the width plus 32 px, at most 60% of the canvas height). The avatars are cut off at the band's top edge.
- **The speaker is marked:** the avatar whose line is heard is at full brightness with a warm halo behind the head; the other is dimmed to about 60%, and glances toward the speaker. While someone is thinking (`turn_started`) the same marks follow the thinker. With nobody speaking both are normal. The halo and the dimming ease in and out over about a quarter of a second.
- Size the iframe to the canvas you want; the page measures itself, so the band is always centred in the frame (or at its bottom).
- `names=1` puts the name plates along the bottom of the frame, which in duet is inside the band: leave it off and draw names yourself.

A test samples the band while a seat speaks and fails on any pixel of the page in it, at 1280x720, 960x540 and 390x844 (`packages/e2e/test/embed.e2e.test.ts`).

| Desktop 1280x720 | Small laptop 960x540 | Phone 390x844 |
| --- | --- | --- |
| ![](img/duet-desktop.png) | ![](img/duet-laptop.png) | ![](img/duet-phone.png) |

(The dashed outline marks the band and is drawn by the screenshot script, not by the page. The seat on the left is speaking.)

## Sound: `audio_locked` and `unlock`

A browser keeps the avatar page silent until the person has clicked on it, and a click on your page does not count: it is another origin. So the first lines would be mute. In embed mode the page tells you, and you can unlock it from your own click. ([ADR-0020](adr/0020-audio-unlock-handshake-for-embedded-pages.md) has the evidence.)

```html
<iframe id="avatar" allow="autoplay"
        src="http://127.0.0.1:8787/avatar?seats=2&embed=1&layout=duet&hud=0&parent=http%3A%2F%2F127.0.0.1%3A8765"></iframe>
<button id="start">Start</button>

<script>
  const frame = document.getElementById("avatar");
  const HUB = "http://127.0.0.1:8787"; // the origin of the hub that serves the page
  addEventListener("message", (e) => {
    if (e.origin !== HUB || e.source !== frame.contentWindow) return; // ignore everyone else
    if (e.data.type === "audio_locked") showStartButton();
    if (e.data.type === "audio_unlocked") hideStartButton();
  });
  document.getElementById("start").addEventListener("click", () => {
    frame.contentWindow.postMessage({ type: "unlock" }, HUB); // from the click handler, to the hub's origin, never "*"
  });
</script>
```

| Direction | Message | Meaning |
| --- | --- | --- |
| page to host | `{ "type": "audio_locked" }` | The browser is blocking sound. Sent once the page knows, and again if it becomes locked. |
| page to host | `{ "type": "audio_unlocked" }` | Sound is allowed now. |
| host to page | `{ "type": "unlock" }` | Send it from a click handler on your page. The page resumes its audio. |
| page to host | `{ "type": "speech_started" \| "speech_finished" \| "speech_interrupted", "utterance_id", "seat_id", "reason"? }` | How a line is going, to light up who is speaking or to wait for the end ([protocol.md](protocol.md#messages-to-the-page-that-frames-the-avatar-page)). `reason` only on an interruption. |
| host to page | `{ "type": "human_utterance", "seat_id", "text", "final"? }` | What a person said for a seat, from your recogniser (VIK-69). The page sends it to the hub, and the hub gives it to that seat's driver. See "A human's speech" below. |
| host to page | `{ "type": "audio_status" }` | Ask the page to say again which of the two it is (if your listener started after the frame loaded). |

Rules, all of them tested:

- **`allow="autoplay"` on the iframe is required.** Without it the browser refuses, and neither your click nor `unlock` changes anything.
- **`?parent=` must be your page's origin.** The page posts only to that origin and accepts only messages whose `source` is the parent window and whose `origin` is that one. With no `?parent=` (or a wrong one) it posts nothing and ignores `unlock`.
- **Send `unlock` from your click handler.** A click on your page alone does nothing: the page has to be told.
- **A small "Click for sound" button** shows in the frame's top-left corner while the browser blocks sound. A click on it always works, with or without the handshake. Keep the frame visible and clickable (no overlay on top of it) so that this way out stays open.
- The speech events need no unlock: the page keeps time silently while locked and reports on schedule. A line cancelled before any audio exists is not reported here (the page never heard of it); your game server, as a driver, gets that one.
- A line spoken while locked is **silent, not delayed**: it is shown (its mouth moves) and gone. Show your "start" button before the first line.
- The page also writes a note to the browser console when it finds sound blocked, saying what to do.

Tested in Chromium. Firefox and Safari were not tested: check your target browser once by hand (open your page, do not touch the frame, press your start button, speak a line). If `unlock` does not work there, the in-frame button is the fallback.

## A human's speech

A game that lets a person speak (Wavelength's clue) brings its own speech-to-text, such as the browser's, and posts each result to the frame ([ADR-0024](adr/0024-a-humans-speech-is-text-from-the-page-to-the-seats-driver.md), VIK-69):

```js
frame.contentWindow.postMessage({ type: "human_utterance", seat_id: "seat-1", text: "ocean waves", final: true }, HUB);
```

- `final: false` is a partial transcript still being recognised; leave `final` out (or send `true`) for the finished line.
- The same rules as `unlock`: send it to the hub's origin, never `"*"`; the page accepts it only from the parent window and only when `?parent=` names your origin. A message that is not well formed (no `seat_id`, empty `text`) is dropped.
- The hub gives it to the driver of that seat (the whole table's driver gets every seat's), as a `human_utterance` message. In the Python client it comes through `events()` and `on_event`. It goes to no other seat's driver and no other viewer.
- It is not spoken back and does not interrupt a line being played. To answer, the driver sends an `utterance`.
- The page must be connected to the hub (`?live=1`, and `?seats=` pages always are) for the message to go anywhere.

## Who may embed it, and the Host and token rules

```bash
vikaki serve --port 8787 --frame-ancestors http://127.0.0.1:8765        # your game page's origin (a bare origin, exactly as the browser shows it)
vikaki serve --frame-ancestors http://127.0.0.1:8765,https://game.example   # several
vikaki serve --frame-ancestors none                                      # nobody (the page itself still may)
```

([ADR-0021](adr/0021-who-may-frame-the-avatar-page.md).)

- **Default: localhost on any port.** With no flag, pages on `http://127.0.0.1:<any port>` and `http://localhost:<any port>` may frame `/avatar`. Pages anywhere else may not.
- **A list replaces the default.** If you list `https://game.example`, localhost pages stop working until you list them too.
- **Exact origins, no wildcards.** `http://127.0.0.1:8765` is an origin: scheme, host, port. No path, no trailing slash, no `*`. The hub refuses to start on anything else and says what is wrong.
- **The browser enforces it.** `/avatar` is served with `Content-Security-Policy: frame-ancestors 'self' <your list>`. A page not on the list gets the browser's error page in its frame (Chrome's console says `Framing '...' violates the following Content Security Policy directive: "frame-ancestors ..."`), and nothing connects to the hub.
- **`?parent=` must be on the list.** The hub answers 403 for a page URL whose `parent` is not an allowed origin, and says which flag to add. That is the origin you named in the Sound section above, so one value serves both.
- **The hub's WebSocket rules do not change, and need nothing from you.** The framed page is the hub's own page, so its connection has the right `Origin`. Your game page never opens the socket (the hub refuses browser origins it does not know, on purpose: do not ask it to loosen that). The hub also refuses a `Host` header that is not `127.0.0.1`, `localhost` or `[::1]` (DNS rebinding), so reach it by one of those names, not by a machine name or an IP such as `192.168...`.
- **Tokens.** `--token` (or `VIKAKI_TOKEN`) is for drivers: your game server sends it in `hello` (`vikaki-client` takes `token=`). The avatar page is a viewer and needs none, so **do not put the token in the iframe URL**: your page's scripts can read it. The MJPEG feed is the one URL that takes `?token=`; embedding does not use it.
- **Your game server is not a browser.** A Python driver sends no `Origin` and is let in by the token alone, from any address that reaches the hub.

### WSL users (hub in WSL, browser in Windows)

- Open everything as **`http://localhost:<port>`** (or `http://127.0.0.1:<port>`) in the Windows browser: both are in the default list, both pass the Host check, and WSL forwards `localhost` ports to Windows. Do **not** use the WSL machine's own address (`172.x.x.x`, or the name `wsl.localhost`): the hub refuses that `Host`, and the page would load but never connect (the corner says `connecting`).
- The hub binds `127.0.0.1` inside WSL by default, which is what you want. If Windows cannot reach it, turn on mirrored networking (`networkingMode=mirrored` under `[wsl2]` in `%UserProfile%\.wslconfig`, then `wsl --shutdown`), rather than binding `--host 0.0.0.0`.
- Your game page may be served from WSL or from Windows: what matters is the origin the browser shows. If you reach it as `http://localhost:8765`, that is the origin to list (with a list, `http://localhost:8765` and `http://127.0.0.1:8765` are different origins).
- The Python game server runs in WSL next to the hub and uses `ws://127.0.0.1:8787/ws`: nothing to configure.
