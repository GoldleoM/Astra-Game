# Astra graphics and gameplay resources

The [shared Threads post](https://www.threads.com/@joyus22/post/DhjtswVkRy1) and the author's replies about [assets](https://www.threads.com/@joyus22/post/DhjuJ4RmHxk), [materials](https://www.threads.com/@joyus22/post/DhjuKVQGJi5), [lighting](https://www.threads.com/@joyus22/post/DhjuKw_mBGI) and [characters](https://www.threads.com/@joyus22/post/DhjuLGsmIUi) publicly list items 1–16. The headline mentions 20. Several URLs were truncated, so the links below use the matching GitHub projects.

## Implementation in Astra

The harbor update uses Blender to bake an original terminal and gantry, plus glTF Transform with meshoptimizer for vehicle compression. Astra's own Three.js shaders handle the pavement, finish and cloud volume. The existing particle system and rigid-body solver handle spray and contact response. The remaining repositories below are references for future work.

## Initial experiment plan

1. **Wet asphalt.** Keep the live reflection and rain ripples in [city.js](../src/city.js). The shader uses the red channel of the aggregate texture for brightness and the green and blue channels for distortion. Pack the new Material Maker output to match. Use a separate mask for long tire-polished strips and repaired pavement. Compare the same streetlamp at rest, at speed and during a turn.
2. **Distinct neighborhoods.** Use Blosm as a layout reference. Build one original harbor block in Blender with recessed shops, loading bays and rooftop equipment. Reuse the existing [instanced architecture](../src/architecture.js) and keep the current drivable lanes clear. Check source data permissions before shipping imported geometry or textures.
3. **Storm depth.** Compare the Three Geospatial cloud layer against [Astra’s sky](../src/graphics.js) in a lightning flash. Check both the view above the towers and the reflections below. Keep a lightweight phone fallback.

## Links from the shared thread

| # | Project | Potential use in Astra |
|---|---|---|
| 1 | [Blender MCP](https://github.com/ahujasid/mcp-for-blender) | Automate Blender scene prep. Astra already runs Blender Python scripts, so try this only if interactive edits would help. |
| 2 | [Infinigen](https://github.com/princeton-vl/infinigen) | Generate background scenery offline. Bake and simplify before export. |
| 3 | [Blosm](https://github.com/vvoovv/blosm) | Import street and building references into Blender. Use a few blocks to study realistic setbacks, service lanes and skyline shapes. |
| 4 | [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) | Generate assets offline. The reference setup calls for Linux and at least 24 GB of NVIDIA GPU memory. Skip local inference on the RTX 3050. |
| 5 | [TripoSG](https://github.com/VAST-AI-Research/TripoSG) | Prototype props from images, then inspect topology and scale in Blender. |
| 6 | [PartCrafter](https://github.com/wgsxm/PartCrafter) | Explore separate parts for props. Check wheel pivots and moving parts manually before using any generated car. |
| 7 | [Material Maker](https://github.com/RodZill4/material-maker) | First visual experiment. Make tileable asphalt, patch repairs and variations in wetness. Export maps for the existing shader. |
| 8 | [ArmorPaint / Armory](https://github.com/armory3d/armory) | Hand-paint panel seams, wheel grime and small wear marks. This project now lives in the Armory repository. |
| 9 | [Dream Textures](https://github.com/carson-katri/dream-textures) | Explore texture concepts offline. Inspect seam quality before use. |
| 10 | [Three Geospatial](https://github.com/takram-design-engineering/three-geospatial) | Try cloud depth and atmospheric scattering on the highest graphics preset. Profile the beta cloud package against the current sky. |
| 11 | [Filament](https://github.com/google/filament) | Study physically based rendering. Replacing Astra’s Three.js renderer would also require porting custom effects. |
| 12 | [Open MoonRay](https://github.com/OpenMoonRay/openmoonray) | Use as an offline lighting reference for polished paint and wet asphalt. |
| 13 | [Humanoit](https://github.com/azakhary/humanoit) | Character authoring. Low priority while pedestrians are disabled. |
| 14 | [MPFB2](https://github.com/makehumancommunity/mpfb2) | Blender character creation. Low priority for the current game. |
| 15 | [Kimodo](https://github.com/nv-tlabs/kimodo) | Character motion. Revisit if animated drivers become a feature. |
| 16 | [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app) | Rigging and animation. Lower priority than improving the driving environment. |

## From the author's separate [game development list](https://www.threads.com/@joyus22/post/DhhPvTFkdr9)

- **[glTF Transform](https://github.com/donmccurdy/glTF-Transform)** can help inspect and optimize the SVJ. The local web build at `f063a51` references 26 assets totaling 31.13 MB. The packed SVJ accounts for 11.03 MB and the traffic fleet for 9.84 MB, together 67.1%. These are on-disk asset sizes before HTTP transfer, excluding JavaScript, CSS and HTML. The fleet already uses a custom meshoptimizer format. [The SVJ loader](../src/svj.js) indexes baked shadows by vertex order. Preserve that order or rebake shadows after optimization.
- **[Three Quarks](https://github.com/Alchemist0823/three.quarks)** could add fine tire spray and a wider mist plume behind traffic. Test heavy traffic in rain and watch GPU frame time.
- **[Rapier](https://github.com/dimforge/rapier/tree/master/typescript)** could be evaluated for vehicle impacts. Test glancing collisions and steering recovery alongside the current contact solver. Keep the existing tire and drift model during comparison.
- Astra already uses [Three.js](https://github.com/mrdoob/three.js) and [Playwright](https://github.com/microsoft/playwright). Reuse the existing camera, mobile and benchmark tests to compare changes one at a time.
