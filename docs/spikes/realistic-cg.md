# Spike: a realistic female seated CG guest in Three.js (VIK-161)

Status: first pass, 2026-12-25. Question: can a licensed, realistic, seated female character be driven by our mouth shapes in Three.js, and does it look like "a real woman" (ADR-0052, the podcast plan)? Code: `spikes/realistic-cg/` (a Three.js page and a Playwright runner, software WebGL, no GPU needed). Nothing here is in the product yet.

## What was tried

[Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), `Business_Female_01` with the facial rig (`_facial.fbx` plus its TGA textures, about 70 MB, kept out of git).

- **Licence:** MIT (`LICENSE.md`, "Copyright (c) 2020 Microsoft"; the repository moved to MIT in December 2020). Commercial use and redistribution are allowed with the notice kept. Nothing from the library is committed, so no ASSETS.md row yet.
- **Rig:** a Biped skeleton of 81 bones with fingers, and one mesh with 175 morph targets: the **full ARKit 52 set** (`AK_*`), FACS action units (`AU_*`), Oculus-style visemes (`VI_*`) and more. So the face rig is far better than the look.

## Findings

1. **The pipeline works.** The FBX loads in Three.js with `FBXLoader`, the morph targets are addressable by name, and our five mouth shapes (aa, ih, ou, ee, oh) map onto ARKit morphs with no new rig (`VIS` in `index.html`). `AK_25_JawOpen` plus the lower-lip morphs opens the mouth ([image](realistic-cg/rocketbox-face-aa.png)). The same phoneme stream Vikaki already makes could drive it.
2. **The seated pose works through the bones.** Rotating the thigh and calf bones puts her in a seat ([image](realistic-cg/rocketbox-seated.png)). The arm bones are not tuned yet (they stick out sideways), and there is no chair or desk.
3. **It does not look like a real woman.** The head is a low-poly mask with flat skin, black holes where the eyes should be, hair as a textured shell, and a texture seam on the neck. Some of that is my material mapping (the eyes and one texture layer are not wired), but the mesh itself is a game-grade character from about 2015; no texture work makes it pass "as realistic as possible". It answers the licence and the rigging question, and fails the look.
4. **Rendering cost is low.** One skinned mesh renders in software WebGL in seconds for a still; a live frame rate is a question for the pod spike (VIK-162).

## Verdict

Rocketbox is a good free test asset for the driver (ARKit morphs, seat, phonemes), and the wrong asset for the podcast guest. A believable guest needs a modern high-detail character with the same ARKit 52 morphs, in glTF/GLB or FBX that Three.js can load, and a licence that allows use outside its own engine.

## Candidates for the real asset (not checked beyond a search; licences unverified)

- Paid, with ARKit 52 morphs: Thornessa on CGTrader (about 80 USD, listed royalty-free), Lena on RenderHub, Riya on CGTrader (listed free, "Royalty Free No AI License", which needs reading before use).
- Free sources not yet searched: Sketchfab (filter CC0/CC-BY, glTF), Ready Player Me-style and Character Creator exports.

Buying an asset costs money, so it needs Jian's OK. Each licence must be read in full for: redistribution of the file, use in a published video, use with AI-driven animation, and AI-training clauses.

## Next

- Jian looks at the two stills and says whether to go on with a paid asset or keep searching free ones.
- Fix the seated arms and wire the eyes and opacity layers, so a better asset drops into the same page.
- Then the 30 s clip (needs the audio and the phoneme timing) and VIK-162 (the pod).
