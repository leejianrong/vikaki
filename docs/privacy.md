# Privacy policy: Vikaki Avatar Camera

Last updated 2026-12-06. This covers the **Vikaki Avatar Camera** browser extension (`packages/extension`).

**The extension collects no personal data and sends nothing anywhere.** It has no server, no account, no analytics and no tracking.

What it does, and what that means for your data:

- **Camera.** It never opens your physical camera. It answers a meeting page's camera request with a video stream drawn from a cartoon avatar, inside the page.
- **Microphone.** Your microphone still goes to the call as it normally would. The extension also analyses that audio inside the page, on your computer, to move the avatar's mouth. The audio is not recorded, stored or uploaded by the extension.
- **Storage.** It stores nothing: no cookies, no local storage, no settings.
- **Network.** It makes no network requests of its own. The avatar model and the lip-sync profile are files inside the extension package.
- **Where it runs.** Only on Google Meet (`meet.google.com`), Microsoft Teams web (`teams.microsoft.com`, `teams.live.com`, `teams.cloud.microsoft`) and Zoom web (`zoom.us/wc`, `app.zoom.us/wc`). It asks for access to those sites so it can replace the camera there; it asks for no other browser permission.
- **Third parties.** None receive data from the extension. The meeting service you use receives the avatar video and your microphone audio, as it would from any camera and microphone, under that service's own policy.

The source is open (Apache-2.0) at <https://github.com/leejianrong/vikaki>, so each statement above can be checked in `packages/extension`. Questions or concerns: open an issue at <https://github.com/leejianrong/vikaki/issues>.

If this policy changes, the change will be made in this file and dated above.
