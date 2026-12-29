# Astra

Double-click **index.html** and open it with a WebGL 2 browser. This is the whole game, including models, textures and sound. It runs offline without a server or Blender. The standalone file is about 105 MiB, so the initial load takes a few seconds. Reload an already open copy to pick up changes.

## A first drive

Use **W** or the right trigger to accelerate. Neon Harbor starts in the left carriageway. Each direction has six 3.6-meter lanes. Stay left for the Quay or use the median opening at 30?102 meters to reach the covered Arcade. Arrows on that side point in the opposite direction. The city repeats this choice every 540 meters along a sequence of different curves. The three snow routes are available from **Esc → Route → Start**.

For a drift, enter a bend at around 80–100 km/h. Turn, tap the handbrake, release it, then countersteer as the rear steps out. Look for a drift distance on the HUD. For a better sense of suspension movement try the close chase camera, then compare it with the high chase and hood-height views.

| Action | Keyboard and mouse | Xbox-style controller |
| --- | --- | --- |
| Accelerate | W or Up | RT |
| Brake, hold at a stop to reverse | S or Down | LT |
| Steer | A / D or Left / Right | Left stick |
| Handbrake | Space | A |
| Boost | Shift | B |
| Look around | Drag on the road | Right stick |
| Recenter | V or double-click | Press right stick |
| Rear view | Drag around the car | Hold RB |
| Chase zoom | Scroll wheel | |
| Change camera | C | Y |
| Toggle Prism in Neon Harbor | T | LB |
| Restart | R | X |
| Pause and resume | Esc or P | Menu |
| Navigate menu | Mouse | D-pad, A to select, B to resume |
| Graphics, sound, HUD, performance | G, M, H, F3 | Graphics via pause menu |

Connect the controller and press a button while the game has focus. Click once in the window if the browser has muted audio. Check the controller status and select rumble strength in the pause menu. Actual vibration depends on what the browser, operating system and controller expose through the [Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/GamepadHapticActuator/playEffect). Grip rumble works independently of trigger support. Steering response and assist are adjustable. Set assist to Off to remove the road-following correction.

Prism defaults on unless reduced motion is requested by the OS. It adds moving arches, saturated neon colors and speed-dependent image distortion. Disable it with **T**. Change graphics quality with **G**. The reflection switch controls both the alpine lake and wet street. F3 shows the render size, frame rate, triangle and draw counts, and JavaScript heap when available.

## Rendering options

Press **J** or open **G** to toggle 2? frame generation. It is off initially. WebGL uses depth and the vehicle and camera transforms to reconstruct an intermediate frame, with inputs and physics still sampled each refresh. F3 shows display and render rates separately. This adds about one display interval of latency. You may see artifacts at silhouettes and in reflections. The display rate is limited by browser scheduling.

Extreme targets up to 8.29 million pixels with 4? MSAA in native mode, 6144-pixel shadows, a 3200?1800 street mirror and 1024-pixel cube faces. With frame generation, the renderer uses single-sample depth for reprojection. RTX 5090 adapters detected by the browser start on Extreme. Other desktop GPUs start on Ultra.

Volume and vibration start at maximum and can be lowered separately from Esc. Controller vertical look is inverted relative to the earlier build.

## Simulation scope

- The four wheels have individual loads, steering, slip, spring travel and rotation. Chassis pitch, roll and heave respond to forces. The detailed mesh uses grouped rigid assemblies. Streetlights pivot on impact and building boundaries use simplified colliders. The map is an endless driving route with branching sections.
- Wet streets and lakes use planar reflections. The car uses a moving cubemap, filtered highlights and environment lighting. Snow uses a moving 32-meter simulation area with 2,097,152 GPU grain states. Snowflake shadow tests use simplified obstacles. These are real-time approximations in WebGL 2. The distant skylines and peaks are textured backdrops. Trees use 3D trunks and layered textured branch meshes. Streetlights are modeled in 3D. Loose gravel reacts to passing tires.
- Full asset credits are in [CREDITS.md](CREDITS.md). Model and sound attributions are also accessible in the pause menu.

## Development

The complete game is already built. To modify it, edit `src/`, then run `npm run build` in the project folder. Use `npm ci` first if the local dependencies are missing. The build uses the converted GLB and baked textures in `assets/`. Regenerating them is optional.

Run `npm test` with Chrome installed. This exercises the offline build, checks WebGL errors, tests a simulated controller and records screenshots under `tools/`. The handling script prints steering and slide measurements.

Run `npm run benchmark` or `node tools/benchmark.mjs --snow` on Windows with Chrome, NVIDIA drivers and the Windows GPU counters available. Each run holds throttle in a 1920×1080 headless Chrome window. See `benchmark.json` and `benchmark-snow.json`. Browser RAM is summed private allocation in MiB, browser VRAM is dedicated GPU allocation in MiB, and CPU is averaged across logical processors. GPU and total VRAM from nvidia-smi include other apps. The Windows 3D-engine sample only covers the busiest measured browser engine. Results depend on other GPU activity, power settings and browser scheduling.
