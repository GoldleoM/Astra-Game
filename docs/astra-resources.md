# Astra graphics and asset workflow

The [shared Threads post](https://www.threads.com/@joyus22/post/DhjtswVkRy1) and the author's replies about [assets](https://www.threads.com/@joyus22/post/DhjuJ4RmHxk), [materials](https://www.threads.com/@joyus22/post/DhjuKVQGJi5), [lighting](https://www.threads.com/@joyus22/post/DhjuKw_mBGI) and [characters](https://www.threads.com/@joyus22/post/DhjuLGsmIUi) publicly list items 1–16. The headline mentions 20. Several URLs were truncated, so the links below use the matching GitHub projects.

## What runs in this release

Astra loads the reviewed files in `assets/` and `assets/studio/`. This works in both the standalone HTML and Firebase builds. The original SVJ, city, weather and physics systems stay in place. Four projects from the thread contributed directly to the shipped files. The other twelve have offline import paths. Their applications and AI models have not been run here.

| Project | Use in the current build |
| --- | --- |
| [Blender MCP](https://github.com/ahujasid/mcp-for-blender) | Its Poly Haven provider ran inside Blender to import Timothy3D’s overhead crane. Astra animates the winch separately. |
| [Material Maker](https://github.com/RodZill4/material-maker) | The offline WebGL bake loads the value noise and Voronoi shaders from Material Maker 1.8 and the parameters in [finish.ptex](../tools/finish.ptex). The 2K result controls paint grain, road film and rain beads. |
| [Three Geospatial](https://github.com/takram-design-engineering/three-geospatial) | The WGS84 frame at the waterfront converts the Moon’s Earth-fixed direction to local coordinates. The light and sky use the result for the same night in every race. |
| [Filament](https://github.com/google/filament) | Filament’s cmgen integrated the HDR panorama into nine RGB spherical harmonics coefficients. A Three.js light probe applies the result to lit surfaces. |

### Rebuilding the released art

These steps are optional. `npm ci`, `npm run build` and `npm run web` use the checked-in art. Run offline tools from the project root. Sources and intermediates live in the ignored `tools/.studio/` directory. See [credits](../CREDITS.md) for the original artists and licenses.

1. Run `node tools/scan-sources.mjs` to download the 4K Poly Haven sources and verify their checksums. Run `npm run studio:surfaces` to pack the scans. The road uses a 2048² map. The sidewalk and facade use 1536² maps. Green stores grain adjusted by roughness. Red and blue store tangent-space slopes.
2. Extract `bin/cmgen.exe` from [Filament 1.82.0](https://github.com/google/filament/releases/tag/v1.82.0) to the cache, or set `CMGEN` to the executable path. Run `npm run studio:lighting` for the 4096×2048 panorama and `lighting.json`. The bake uses a fixed time of 2026-12-24 10:30 UTC.
3. Download [Blender MCP addon.py at the pinned commit](https://github.com/ahujasid/mcp-for-blender/blob/b4b723bbe1f26c3c24ac14802c31eabddc50b0d9/addon.py) as `tools/.studio/mcp_blender.py`. Run `blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/docks.py` with Blender 5.3. This checks its SHA-256 and uses the provider without starting a server. Then run `npm run studio -- hoist tools/.studio/hoist.glb`.
4. Extract [Material Maker 1.8](https://github.com/RodZill4/material-maker/releases/tag/1.8) and run `npm run studio:finish -- path/to/nodes`. This graph adapter supports the two node types used in Astra’s finish. It renders them in Chrome with a local seed function. Material Maker’s Windows command-line export crashed on this machine.

## Other offline inputs

The adapters consume exported files. They do not install generators, run inference or add pedestrians. Check licensing, material detail, repetition, scale and night lighting before committing any asset. A successful import alone cannot establish visual quality.

| Source | Authoring path |
| --- | --- |
| [Infinigen](https://github.com/princeton-vl/infinigen) | Select a textured, baked environment in Blender and run the `infinigen` stage. Its backdrop spans up to 225 m across the bay. |
| [Blosm](https://github.com/vvoovv/blosm) | Select a textured district in Blender, clear the map origin offset and run `blosm`. The skyline slot fits the selection into 140 m. Check the underlying geographic data license. |
| [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) | Supply the PBR `sample.glb` with embedded WebP via `npm run studio -- trellis sample.glb`. The reference model requires a Linux system with at least 24 GB GPU memory. |
| [TripoSG](https://github.com/VAST-AI-Research/TripoSG) | Finish the generated GLB with UVs, normals and painted PBR maps in Blender. Export the selection using `triposg`. The reference inference setup specifies 8 GB VRAM. |
| [PartCrafter](https://github.com/wgsxm/PartCrafter) | Use `partcrafter --file path/to/manifest.json` to assemble the numbered parts in the same coordinate system. Paint the staged `parts.blend`, select the set and rerun `partcrafter` without the file flag. The reference model specifies 8 GB VRAM. |
| [ArmorPaint / Armory](https://github.com/armory3d/armory) | For ArmorPaint exports use `npm run studio:surfaces -- panels baseColor.png normalGL.png roughness.png` with square 2K or larger images. Other slots are `aggregate` and `pavement`. Painted objects can also use the GLB path. |
| [Dream Textures](https://github.com/carson-katri/dream-textures) | Use `dream --image NameOfImage` to export a 2:1 Blender image for the elevated sign. |
| [Open MoonRay](https://github.com/OpenMoonRay/openmoonray) | Run `npm run studio:lighting -- panorama.exr` on a 4K+ linear lat-long RGB or RGBA beauty render in linear sRGB. Prepare the color transform and flatten any multichannel EXR first. |
| [Humanoit](https://github.com/azakhary/humanoit) | Stage a rigged GLB in a lit Blender scene with `humanoit --file driver.glb` for a billboard still. |
| [MPFB2](https://github.com/makehumancommunity/mpfb2) | Select an MPFB2 rig in a prepared Blender scene and run `mpfb2` to render a campaign still. |
| [Kimodo](https://github.com/nv-tlabs/kimodo) | For a SOMA BVH pose, add `--motion clip.bvh --bones map.json --frame 12` to a driver stage. Map target names to source names with matching local rest axes. This applies local rotations only. |
| [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app) | Stage the animated GLB using `mesh2motion --file driver.glb --frame 30`. The billboard uses one frame from the active clip. |

For a prepared scene use `blender --background --disable-autoexec scene.blend --python-exit-code 1 --python tools/stage.py -- blosm`, replacing the last argument with the stage and its options. Use an empty factory scene when assembling PartCrafter parts. Check the output in `tools/.studio/` before packing.

- Run `npm run studio -- blosm tools/.studio/blosm.glb` with the appropriate slot and file. The importer checks embedded buffers, finite attributes, bounds, materials and triangle counts. Each set has a budget of 180,000 triangles and 32 draws. It packs geometry with meshoptimizer and converts textures to WebP.
- Run `npm run studio -- marquee tools/.studio/marquee.png` for a reviewed 2:1 sign at 2048 pixels wide or larger.
- Rebuild and use `node tools/harbor.mjs review` for reproducible views. This is a scripted camera check. Use `npm run benchmark` for native 1080p timing.

The Blender stages were smoke-tested with local fixture geometry, a test armature and a BVH sample. These fixtures are excluded from both builds. Actual outputs from the twelve external applications still need validation before release.

## Separate game development thread

The author's [other game development list](https://www.threads.com/@joyus22/post/DhhPvTFkdr9) mentions [glTF Transform](https://github.com/donmccurdy/glTF-Transform), [Three.js](https://github.com/mrdoob/three.js) and [Playwright](https://github.com/microsoft/playwright), already used by Astra. [Three Quarks](https://github.com/Alchemist0823/three.quarks) and [Rapier](https://github.com/dimforge/rapier/tree/master/typescript) are separate suggestions.
