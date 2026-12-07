# vikaki

*video + kaki (Malay for "friend")*

A cartoon avatar that talks. Give it a microphone or some text and a friendly 3D (VRM) character lip-syncs, blinks and speaks it, in a browser meeting, on a local page, or driven by an LLM over MCP. Open source, Apache-2.0.

[![The speech demo: text is typed, the avatar says it, the words light up as it speaks (15 s video)](docs/media/vikaki-demo.jpg)](docs/media/vikaki-demo.mp4)

*Click for the 15 s demo: type a line, the avatar says it with the real voice (Kokoro), and the timeline shows what was heard.*

```mermaid
flowchart LR
  A["Mic"] --> P
  B["vikaki say / a game / an LLM over MCP"] --> H["vikaki serve<br/>hub + speech engine"] --> P["Avatar page<br/>(browser)"]
  P --> M["Browser meeting<br/>(extension)"]
```

More detail: [docs/architecture.md](docs/architecture.md).

## Quick start

Needs Node 24 and pnpm 11 (`corepack enable`).

```bash
pnpm install --frozen-lockfile
make demo          # builds, serves on a free port and opens the demo page
```

On WSL, open the printed `http://127.0.0.1` address in your Windows browser. `make doctor` checks your setup and prints the exact fix for anything missing.

## Use it

**Say something.** `make demo-speech` opens the speech demo: type text, press Speak, and the avatar says it. It installs the real voice first (Kokoro, about 410 MB; `make install-voice` does only that). Without it you get a steady test tone and the page says so. See [docs/tts.md](docs/tts.md).

**Drive it from a terminal.** With `pnpm serve` running and the page open:

```bash
pnpm --silent vikaki say "Oh, you really think so?" --emotion smug --think 1.5   # a moment of thinking, then the line; waits until it is spoken
pnpm --silent vikaki cancel                                                       # stops it mid-sentence, even if another program is driving
```

Seven emotions (`neutral`, `happy`, `smug`, `worried`, `surprised`, `sad`, `angry`) show as a pose plus a small cartoon mark beside the head, and a `turn_started` shows a thinking pose ([ADR-0015](docs/adr/0015-emotions-as-pose-and-manga-symbols.md)).

**Let an LLM drive it.** `vikaki mcp` is an MCP server with `say`, `set_emotion`, `set_persona` and `cancel`:

```bash
claude mcp add vikaki -- pnpm --silent --dir /path/to/vikaki vikaki mcp --port 8787
```

Setup and the tools: [docs/mcp.md](docs/mcp.md). Any program can also speak the WebSocket protocol directly: [docs/protocol.md](docs/protocol.md), and every message and field in [docs/protocol-reference.md](docs/protocol-reference.md).

**Watch a whole table.** `/avatar?seats=3` puts three avatars side by side, one per seat, and each LLM at the table can be its own driver (`vikaki mcp --seat seat-2:ben`, or the [Python client](clients/python/README.md) with `seats=`). `make demo-table`, then `make table-hand` in another terminal, plays a scripted hand of poker, and [examples/poker](examples/poker/README.md) seats LLMs at the table to play real hands and talk (a scripted stand-in without a key, OpenRouter models with one). See [docs/mcp.md](docs/mcp.md) and [docs/personas.md](docs/personas.md).

**Give it a character, or two.** A personas file names each character's avatar, voice and default emotion. With `pnpm serve --personas personas.example.yaml`, open `/avatar?persona=ada` in one tab and `?persona=ben` in another (a gingerbread man and a snowman) and they take turns as a driver sends lines for each. `?render=off` is an audio-only page: heard, not drawn. See [docs/personas.md](docs/personas.md).

**Show it with no one at a screen.** `vikaki stream` renders the avatar in a hidden browser and publishes it as a video feed that VLC, ffplay or a browser can open (`http://127.0.0.1:8787/stream.mjpg`); `serve --headless` renders for CI. Both need `make install-renderer` once (Chromium, about 170 MB). See [docs/stream.md](docs/stream.md) and [docs/headless.md](docs/headless.md).

**Run it in Docker.** Three images: a small one (hub, page, test-tone speech), one with the real voice, and one with a browser for `stream`:

```bash
make docker-build
docker run --rm -p 127.0.0.1:8787:8787 vikaki                        # then open http://localhost:8787/ (every demo is a link there)
docker run --rm -p 127.0.0.1:8787:8787 vikaki-render stream --host 0.0.0.0 --port 8787
```

`make docker-build` also builds `vikaki-kokoro`, the small image with the real voice baked in (about 1.3 GB; built locally, never published, because Kokoro's runtime carries GPL-3.0 eSpeak NG). Configuration is by environment variables (`VIKAKI_TOKEN`, `VIKAKI_TTS`, ...), and a compose file with a game beside the hub is in [examples/compose](examples/compose/README.md). See [docs/docker.md](docs/docker.md).

**Be your camera in a meeting.** From a release, download `vikaki-extension-<version>.zip` from the [releases page](https://github.com/leejianrong/vikaki/releases), unzip it into a new folder and load that folder the same way ([docs/release.md](docs/release.md#the-browser-extension)); to build it yourself, `make extension` builds a browser extension that replaces your camera in Google Meet (and Teams or Zoom web) with the avatar, lip-synced to your microphone. In Chrome or Edge open `chrome://extensions`, turn on Developer mode, **Load unpacked**, choose `packages/extension/dist` (from Windows, browse to the folder in WSL through `\\wsl.localhost\<distro>\...`). Its [README](packages/extension/README.md) has the details. Tried by hand on real Meet, Teams web and Zoom web calls; not yet tried with the camera blocked by policy, nor inside OBS (the video feed is tested against ffplay and `ffprobe`).

## Versions and what stays stable

A release is a git tag, `vMAJOR.MINOR.PATCH`, and it publishes the image (`ghcr.io/leejianrong/vikaki:<version>`, `:<major.minor>`, `:latest`) and the Python client (`vikaki-client`) at the same version ([docs/release.md](docs/release.md), which also says how to verify the signature and read the SBOM). Notes for each release are in [docs/releases](docs/releases).

**The promise:** `protocol_version` is `1`, and it only grows by adding: a new message, a new optional field, a new URL parameter or a new setting may appear in any release; nothing is renamed, removed or changed in meaning within a major version. That covers the [WebSocket protocol](docs/protocol.md), the [embed messages and URL parameters](docs/embed.md#stability-what-a-game-can-rely-on-vik-132), the [personas file format and paths](docs/personas.md#what-a-game-can-rely-on-vik-131) and the environment variables in [docs/docker.md](docs/docker.md). A breaking change waits for the next major version and is announced in the release notes first. Before 1.0 the *engine's* internals (the poker example, the page's look, anything not named above) can change in any minor release.

## Status

Early development, all open source and all running locally. Built and tested: the avatar and mic lip sync, speech from text, the CLI, MCP, emotions, personas and two looks, mic gestures, headless rendering, the video feed, Docker images, a timeline for seeing what was said, a multi-avatar table with one driver per seat, and a Python client. **Not yet verified:** the meeting extension with the physical camera blocked by policy (VIK-7), the feed inside OBS (VIK-9), and the real voice inside Docker. Details: [docs/STATUS.md](docs/STATUS.md).

## More

[How the pieces fit](docs/architecture.md), [plan](docs/PLAN.md), [build order](docs/SLICES.md), [open questions](docs/QUESTIONS.md), [decisions](docs/adr), [testing strategy](docs/testing.md). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

Apache-2.0. See [LICENSE](LICENSE). Third-party avatars and voices and their licences: [packages/engine/ASSETS.md](packages/engine/ASSETS.md), [docs/tts.md](docs/tts.md).
