# The AI trial: the report before any download (task EA2c)

The owner's words (EA1 answer 1, 2026-12-03): "Before making large downloads, provide the expected storage
requirements, dependencies, hardware requirements, licensing conditions and proposed evaluation method. Select the
production method for each asset category based on comparative results." This file is that report. Nothing in it has been
downloaded or run. It updates docs/ENVIRONMENT_ART.md part 4.4 with sources read on 2026-12-03.

## The owner's answer (2026-12-03)

Asked whether to download the AI model maker and try it on the great tree (about 20 GB, about a day, a free account the
owner makes): **"Yes, try it"**. The downloads wait for the owner's Hugging Face account and their acceptance of the
DINOv3 licence on the website (section 3).

## Status (2026-12-03, later): parked

The owner's DINOv3 access request is pending at Meta, and the owner does not want to give real personal details to the
form. The trial is parked, not cancelled. The great tree's method stays the Blender script (section 4, step 1). Already
done and kept: the port is built and the TRELLIS.2 weights (about 15 GB) are downloaded in
`/Users/kajanthkumar/Projects/vibecode/ea2c-ai-trial`; the crops are made. Missing: DINOv3 (1.2 GB). If Meta approves the
request, the trial resumes at section 4 step 3. The other candidates stay out for the reasons in section 2.

## 1. What the trial answers

Can an AI image-to-3D model give the great tree (trunk and canopy) a better base than the Blender script, once both are
reduced, re-faceted and recoloured to the kit's rules and seen at the game's cameras? The roots, the den and the root
arch are not in the trial: they are drawn on the shape system's parts (EA2d), so an AI root mass could not be used as it
is.

## 2. The candidates

| Tool | Runs on this Mac | Licence | In the trial |
|---|---|---|---|
| TRELLIS.2-4B (Microsoft), through the community Metal port `trellis2-metal` | yes: macOS 26 and the Command Line Tools, no Xcode (the port's README) | weights MIT (model card); port code Apache-2.0 | **yes, the only one** |
| Hunyuan3D 2.x (Tencent) | through an MLX port | Tencent community licence: not valid in the EU, the UK or South Korea; a separate licence above 1 million monthly users | no: a licence that restricts use is a stop condition of the brief |
| Step1X-3D (StepFun) | no: CUDA only (its README) | Apache-2.0 | no: does not run here |
| TripoSG (VAST) | no: CUDA only (its README) | code MIT; part of its inference code is reported to carry Tencent's regional licence | no: does not run here |
| Cloud services (Meshy, Tripo, Rodin) | cloud | paid, about US $20–30 a month | no: paid services need approval, and none is recommended |

## 3. TRELLIS.2 on this Mac

**Hardware here:** Apple M3 Max, 48 GB unified memory, macOS 26.5.1, 260 GB free on the disk, the Command Line Tools
(no full Xcode).

**Storage (to download):**

| Item | Size | Source |
|---|---|---|
| TRELLIS.2-4B weights | 16.2 GB | the Hugging Face repository's header |
| DINOv3 ViT-L/16 image encoder | 1.21 GB | its Hugging Face files tab |
| The sparse-structure decoder from TRELLIS-image-large | not stated; under 1 GB expected (one checkpoint) | `trellis2-metal` README names it |
| A one-time Python environment with PyTorch (setup only, to extract Metal kernels) | about 2–3 GB (estimate, not stated) | `trellis2-metal` README |
| The port's own build | under 0.1 GB (estimate) | — |
| **Total** | **about 20–21 GB**, all outside the repository (the Hugging Face cache and a folder beside the repository) | |

Nothing of it enters the repository, the build or the game. After the trial it can be deleted (about 20 GB freed).

**Dependencies:** the port's own build (Swift/Metal, Command Line Tools), a Python 3 environment used once at setup,
`huggingface_hub` for the downloads. A free Hugging Face account is needed: DINOv3 is a gated model, and its licence must
be accepted on the website before the download.

**Memory:** 16–19 GB at the 512 resolution with every model resident; 35–49 GB for the 1024 cascade (the port's
README). The trial uses 512, which fits in 48 GB with room to spare. 1024 is tried only if 512 is too coarse, with the
port's low-memory option.

**Time:** the port measured about 33 s per object at 512 and 75–436 s at 1024 on an M5 Pro (its README). No M3 Max
figure is published; expect the same order. Setup and the downloads: about one to two hours. The whole trial, with the
cleanup in Blender and the frames: about one working day.

**Output:** a textured `.glb` of about one million triangles (the port's default decimation target). The textures are
not used: the kit's assets are vertex-coloured from the palette (Q23.6 forbids textures on world surfaces).

**Licences in detail:**
- TRELLIS.2 weights: MIT (model card: "This model is released under the MIT License").
- `trellis2-metal`: Apache-2.0; vendored xatlas MIT, libwebp BSD-3-Clause.
- DINOv3: the "DINOv3 License" (Meta, 19 August 2025): worldwide, royalty-free; no non-commercial clause and no
  territory bar; it forbids military, nuclear, espionage and weapons uses and reverse engineering; it applies to
  redistributing the weights, which the game never does. It does not say whether a mesh made with it as an encoder is a
  "derivative work". Section 5a gives ownership of derivative works made by the user to the user. This is a reading of the
  text, not legal advice.
- The port does not use a background remover (it needs an input image whose background is already transparent), so no
  RMBG model is downloaded.

## 4. The evaluation method

1. **The Blender version first.** The great tree's trunk and canopy by Blender script, to the kit's rules (the faceted
   trunk with its flare, leaf-cluster canopy, baked occlusion, the palette), within its triangle budget.
2. **The input.** Two crops of the great tree from the concept pictures, each with its background removed by a
   hand-drawn polygon mask (the port needs a transparent background): `tools/ea2c_aicrop.py`. *Changed 2026-12-03,
   before any run:* picture 03 (the basin from above) replaces 09 as the main input, because it shows the trunk, the
   buttresses and most of the crown, where 02 and 09 cut the tree at the frame's edge; 02 stays the second input. The
   mask is rough at the crown's edge, where background trees touch it in 03. The model invents the hidden side; this is
   part of what the trial measures.
3. **The AI version.** TRELLIS.2 at 512, one run per crop, with two seeds each (four meshes). The best one is chosen by
   its silhouette against the crop before any cleanup, and the choice is recorded.
4. **The same cleanup rules as the Blender version**, by a Blender script: decimate to the same triangle budget, re-facet
   (flat faces), remove the texture, recolour by height and facing from the palette, bake occlusion, write EAM1.
5. **The comparison**, on the art bench, both trees at the same place, at the gameplay cameras of a small, a medium and a
   large Pokémon, and from the concept's own angle:
   - a contact sheet of the two versions beside the concept crops, for the owner's judgement (the verdict);
   - supporting numbers: triangles; the cleanup's steps and minutes; time per asset; file size; the silhouette's overlap
     with the crop (intersection over union) at the concept's angle; whether variants can be made (the script: by seed;
     the AI: by re-rolling); reproducibility (the script: the same file from the same seed; the AI: keep the file).
6. **The method per family** is then chosen from the comparison, as the owner asked. If the AI version wins on the
   great tree, the same test is offered for the other one-off organic pieces (the root bridge, the den's mass) when
   EA2d draws them.

## 5. What it costs and what can go wrong

- About 20–21 GB of downloads and a free Hugging Face account; about one working day.
- The model may give a mass that the cleanup cannot bring to the concept's faceted shape language; that is a valid
  result ("the script stays the method").
- Concept 02 shows the tree cut by the frame's edge; the model's invented back side may not match the concept.
- A community port, not Microsoft's own code: it may fail to build on this Mac. Then the trial stops and reports, and the
  cloud services are not used without a new approval.

## Sources (read 2026-12-03)

- [TRELLIS.2-4B model card](https://huggingface.co/microsoft/TRELLIS.2-4B) and [its files](https://huggingface.co/microsoft/TRELLIS.2-4B/tree/main)
- [trellis2-metal](https://github.com/suvadityamuk/trellis2-metal), [trellis2-mlx](https://github.com/gtrg55/trellis2-mlx), [trellis2-apple](https://github.com/pedronaugusto/trellis2-apple)
- [DINOv3 model page](https://huggingface.co/facebook/dinov3-vitl16-pretrain-lvd1689m) and [the DINOv3 License](https://github.com/facebookresearch/dinov3/blob/main/LICENSE.md)
- [TripoSG](https://github.com/VAST-AI-Research/TripoSG), [Step1X-3D](https://github.com/stepfun-ai/Step1X-3D)
- [Hunyuan3D 2.1](https://huggingface.co/tencent/Hunyuan3D-2.1); a [licence comparison](https://www.cmarix.com/blog/top-open-source-ai-models-for-3d-image-generation/) (secondary)
