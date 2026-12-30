# Astra credits

## Models

The models below are used under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). They were obtained through [Objaverse](https://huggingface.co/datasets/allenai/objaverse) by Deitke et al. The [database license](https://opendatacommons.org/licenses/by/1-0/) and individual asset licenses apply independently. The artists and vehicle manufacturer have no affiliation with this game.

- [Lamborghini Aventador SVJ SDC ( FREE )](https://sketchfab.com/3d-models/lamborghini-aventador-svj-sdc-free-784e4656aca649cca55d6b18740a19b2) by SDC PERFORMANCE. The Blender conversion in `tools/prepare_car.py` prepared separate wheel and brake assemblies and the body. Astra supplies materials, light effects, wheel animation and suspension. The original carbon weave is retained in `assets/svj-weave.jpeg`. Blender baked the vertex shading in `assets/svj-occlusion.bin` via `tools/bake_occlusion.py`. The converted model is in `assets/svj.glb`.

### Neon Harbor traffic

The following Objaverse vehicles are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Astra rescaled them, simplified the meshes for three distances, replaced their materials and packed the results into `assets/fleet.bin`. The numbers correspond to the `astra-traffic-N.glb` input names in `tools/fleet.mjs`.

- 23 · [2019 Honda Accord](https://sketchfab.com/3d-models/2019-honda-accord-aad70ad7eae3467e99c71ef0c7150138) by David_Holiday
- 26 · [Tesla Model S](https://sketchfab.com/3d-models/tesla-model-s-05fc567cc4e644d5bd3098cb521ab609) by Sengchor
- 30 - [BMW 4](https://sketchfab.com/3d-models/bmw-4-e2b5c8cdee764e1cadca5a7d6b1f4126) by Astral

## Waterfront assets

These [Poly Haven assets](https://polyhaven.com/license) are CC0. Astra uses the following adaptations.

- [Overhead Crane](https://polyhaven.com/a/overhead_crane) by Timothy3D. Blender MCP imported the artist's 2K glTF. Astra compresses its mesh and maps, animates the winch and adds the pier and steel frame.
- [Asphalt 02](https://polyhaven.com/a/asphalt_02) and [Concrete](https://polyhaven.com/a/concrete) by Rob Tuytel, plus [Concrete Pavement 03](https://polyhaven.com/a/concrete_pavement_03) by Charlotte Baglioni. The wet road, facade and paver shaders use packed maps from the 4K color, OpenGL normal and roughness images.
- [Shanghai Bund](https://polyhaven.com/a/shanghai_bund) by Greg Zaal. The light bake uses the 4K HDRI for spherical harmonics, specular reflections and the distant waterfront. [Filament](https://github.com/google/filament) provides cmgen. [Three Geospatial](https://github.com/takram-design-engineering/three-geospatial) and [Astronomy Engine](https://github.com/cosinekitty/astronomy) provide the moon position for a fixed night.

## Textures and lighting

The water and repair masks are generated offline. The 2K paint finish was baked with [Material Maker](https://github.com/RodZill4/material-maker) nodes including the Voronoi implementation based on work by Inigo Quilez. The following art was made with built-in OpenAI image generation. The prompt descriptions summarize the intended appearance.

| File | Art direction |
| --- | --- |
| `assets/shops.png` | Panoramic texture atlas of adjoining night storefronts, detailed glass interiors and illuminated signage. |
| `assets/night.png` | Wide midnight skyline seen across a bay with layered Asian waterfront towers, cyan haze and magenta tower lighting. |
| `assets/tower.png` | Six floors of a glass office building, with illuminated desks and blinds. |
| `assets/homes.png` | Apartment windows, recessed balconies and evening household lighting. |
| `assets/retail.png` | Six nighttime storefronts, including a grill, hotel and jazz lounge. |

The [architecture prompts](assets/architecture-prompts.md) document the three additional textures. The 3D structures and shaders are built in `src/architecture.js` and `src/city.js`.

## Sound effects

The crash, thunder, rain, nitro ignition, braking and police siren effects were generated with OpenAI Sound. They were trimmed, resampled and mixed in Web Audio, with crossfades for looping effects.

- [Performance Cars](https://muted.io/performance-cars/) by muted.io, CC0. Seven stereo loops were cut from the field recording preview, pitch-stabilized, filtered and crossfaded with `tools/motor.py`. The layers respond to RPM, throttle, gear shifts and overrun. [Car engine start 01](https://opengameart.org/content/car-engine-start-01) by looneybits, CC0.
- [Car Tire Squeal Skid Loop](https://opengameart.org/content/car-tire-squeal-skid-loop) by qubodup, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Pitch and level vary with slip and speed.
- Ignition and skid files sourced via the [OpenGameArt mirror and attribution list](https://huggingface.co/datasets/harpreetsahota/grand-theft-gpu-assets/blob/main/audio-opengameart/ATTRIBUTION.md).
- Wind noise is synthesized locally with Web Audio.

## Software and design references

The HTML build includes the Three.js and Barlow font license notices. The camera and handling were informed by the [Godot community discussion](https://www.reddit.com/r/godot/comments/1tby81v/), [VDrift](https://github.com/VDrift/vdrift/blob/master/src/camera_chase.cpp), [SuperTuxKart](https://github.com/supertuxkart/stk-code/blob/master/src/graphics/camera/camera_normal.cpp), the [GTA V handling glossary](https://gtacars.net/gta5/glossary) and a [Rockstar developer interview](https://www.restart.run/articles/exclusive-rockstar-games-developers-discuss-gta-vi). Astra uses its own camera and simulation code. The [reference reel](https://www.instagram.com/reel/DhbFapateJF/) informed the graphics controls. No game or reel footage is bundled.
