# Publishing the extension to the Chrome Web Store (VIK-152)

The extension is also attached to each GitHub release as a zip ([release.md](release.md#the-browser-extension)). This page is everything the Chrome Web Store form asks for, so a submission is copy and paste. The privacy policy is [privacy.md](privacy.md).

**Before you submit:** the real-call checks are done for Meet, Teams web and Zoom web (2026-12-07); keep the listing's "Works on" line to what you tested (below). Review looks hard at an extension that replaces the camera on other sites' pages.

## 1. The package

Use `vikaki-extension-<version>.zip` from the GitHub release. It has `manifest.json` at its root, as the store needs. Check it before uploading: `unzip -l vikaki-extension-<version>.zip | head` must show `manifest.json`, `bridge.js`, `main-world.js`, `icons/` and `assets/` with no wrapping folder. Each new upload needs a higher manifest `version` than the last (the release does this from the tag).

## 2. Developer dashboard, new item

Open <https://chrome.google.com/webstore/devconsole>, **New item**, upload the zip.

## 3. Store listing

| Field | Value |
| --- | --- |
| Name | Vikaki Avatar Camera |
| Summary (132 characters at most) | Be a cartoon avatar in Google Meet, Teams and Zoom on the web. It lip-syncs to your mic and never opens your camera. |
| Category | Communication (or Productivity) |
| Language | English |
| Icon | 128 px: `packages/extension/icons/icon-128.png` (the Vikaki logo from the landing page card) |
| Official URL / Support URL | <https://github.com/leejianrong/vikaki> and <https://github.com/leejianrong/vikaki/issues> |
| Screenshots | At least one, 1280x800 (or 640x400), JPEG or 24-bit PNG. Capture them yourself on real calls: Meet, Teams and Zoom. Show the camera picker with **Vikaki Avatar** chosen, and the avatar in the call. |
| Small promo tile | 440x280: `packages/extension/store/promo-tile-440x280.jpg` (the Vikaki logo on cream; `node scripts/make-store-tile.mjs` remakes it) |

### Description (paste as is, then edit the "Works on" line to match what you tested)

> Show up as a friendly cartoon avatar instead of your camera feed.
>
> Vikaki Avatar Camera adds a camera called "Vikaki Avatar" to browser meetings. Choose it in the meeting's camera settings and everyone sees a cartoon character whose mouth moves with your voice, with a little blinking and swaying.
>
> • Your real camera is never opened, so it works where the camera is blocked.
> • Your microphone still goes to the call as normal. Its sound is analysed on your computer, only to move the mouth. Nothing is recorded or uploaded, and the extension makes no network requests.
> • No account, no tracking, no settings to fill in.
>
> Works on: Google Meet, Microsoft Teams (web) and Zoom (web client). The desktop Zoom and Teams apps are not covered.
>
> Open source (Apache-2.0): https://github.com/leejianrong/vikaki

## 4. Privacy tab

| Field | Answer |
| --- | --- |
| Single purpose | Replace the camera in browser meetings (Google Meet, Teams web, Zoom web) with a cartoon avatar that lip-syncs to the user's microphone. |
| Permission justification: host access (`meet.google.com`, `teams.microsoft.com`, `teams.live.com`, `teams.cloud.microsoft`, `zoom.us/wc`, `app.zoom.us/wc`) | The extension injects scripts on these meeting sites at document start to offer a virtual camera: it answers the page's camera request with the avatar and lists "Vikaki Avatar" as a camera. It does not run anywhere else. |
| Other permissions | None requested (no `permissions` or `host_permissions`; the manifest has a test for this). |
| Remote code | No. All code is in the package. |
| Data collection | Tick none of the data types. It collects nothing. |
| Certifications | Tick all three: no sale of data, no use unrelated to the single purpose, no creditworthiness use. |
| Privacy policy URL | <https://github.com/leejianrong/vikaki/blob/main/docs/privacy.md> |

## 5. Submit, and what to expect

Distribution: Public (or Unlisted while you test). Submit for review. The first review often takes several days, and a rejection with a question about the camera override is likely: reply with the single-purpose line above and the privacy policy. A rejected item can be fixed and resubmitted.

## 6. Updates

Tag a release (`docs/release.md`), download its zip, upload it as a new package version in the dashboard, submit. A publish step in the release workflow using the store's API would remove the manual part; it needs an API credential kept as a repository secret, so it is a separate decision.
