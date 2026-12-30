# Spike: a realistic female seated CG guest in Three.js (VIK-161)

Status: second pass, 2026-12-30 (the first pass blamed the asset for a texture-flip bug of mine). Question: can a licensed, realistic, seated female character be driven by our mouth shapes in Three.js, and does it look like "a real woman" (ADR-0052, the podcast plan)? Code: `spikes/realistic-cg/` (a Three.js page and a Playwright runner, software WebGL, no GPU needed). Nothing here is in the product yet.

## What was tried

[Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), `Business_Female_01` with the facial rig (`_facial.fbx` plus its TGA textures, about 70 MB, kept out of git).

- **Licence:** MIT (`LICENSE.md`, "Copyright (c) 2020 Microsoft"; the repository moved to MIT in December 2020). Commercial use and redistribution are allowed with the notice kept. Nothing from the library is committed, so no ASSETS.md row yet.
- **Rig:** a Biped skeleton of 81 bones with fingers, and one mesh with 175 morph targets: the **full ARKit 52 set** (`AK_*`), FACS action units (`AU_*`), Oculus-style visemes (`VI_*`) and more. So the face rig is far better than the look.

## Findings

1. **The pipeline works.** The FBX loads in Three.js with `FBXLoader`, the morph targets are addressable by name, and our five mouth shapes (aa, ih, ou, ee, oh) map onto ARKit morphs with no new rig (`VIS` in `index.html`). `AK_25_JawOpen` plus the lower-lip morphs opens the mouth ([image](realistic-cg/rocketbox-face-aa.png)); blink works too ([image](realistic-cg/rocketbox-face-blink.png)). The same phoneme stream Vikaki already makes could drive it.
2. **The seated pose works through the bones.** Thighs forward, calves down, the root lowered by 0.42 m, upper arms down about Y and forearms forward about Z give a seated woman with her hands in her lap ([image](realistic-cg/rocketbox-seated.png)). The knees sit too far apart and there is no chair or desk yet.
3. **It looks like a real woman, at game quality.** The first pass of this spike said otherwise: a low-poly mask with black eye holes and a seam on the neck. That was **my bug**: the TGA textures were loaded with `flipY = false`, which is right for glTF but wrong for FBX UVs. Fixed, the eyes, lashes, brows, hair and shirt all render. Still true: the mesh is a game character from about 2015 (smooth skin, no pores up close, hair is a shell, the "ou" pucker is weak). Whether that clears "as realistic as possible" is Jian's call from the stills.
4. **Rendering cost is low.** One skinned mesh renders in software WebGL in seconds for a still; a live frame rate is a question for the pod spike (VIK-162).

## Verdict

Rocketbox is good enough to build and demo the whole podcast chain on: it is MIT, already rigged with the full ARKit 52, and it seats and speaks. Buying a modern asset is no longer a blocker; it is an upgrade to make later if the stills are not convincing on video, and it would drop into the same page because the page only needs ARKit morph names and Biped-style bones (or a small mapping).

## Candidates for an upgrade (not checked beyond a search; licences unverified)

- Paid, with ARKit 52 morphs: Thornessa on CGTrader (about 80 USD, listed royalty-free), Lena on RenderHub, Riya on CGTrader (listed free, "Royalty Free No AI License", which needs reading before use).
- Free sources not yet searched: Sketchfab (filter CC0/CC-BY, glTF), Ready Player Me-style and Character Creator exports.

Buying an asset costs money, so it needs Jian's OK. Each licence must be read in full for: redistribution of the file, use in a published video, use with AI-driven animation, and AI-training clauses.

## Next

- Jian looks at the three stills: keep Rocketbox for the first episodes, or buy an upgrade.
- Tune: knees together, a firmer "ou", a chair and desk, head and hand motion.
- Then the 30 s clip (needs the audio and the phoneme timing) and VIK-162 (the pod).
- Run it: `ROCKETBOX_DIR=<dir with the fbx and tga> node spikes/realistic-cg/run.mjs <outdir> "seat=1&shot=full"`; `pose={"upper":1,"fore":-0.9,"drop":0.42}` and `flip=0` are tunable in the query.
