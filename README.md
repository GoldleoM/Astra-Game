# Astra

[Drive on Firebase](https://astra-drive-goldleom.web.app/). For offline play, run `npm ci` and `npm run build` in a fresh checkout. Double-click **index.html** and open it with a WebGL 2 browser. The standalone file is about 66 MiB, including models, textures and sound. It runs offline without a server or Blender. Reload an already open copy to pick up changes.

See [the graphics and asset workflow](docs/astra-resources.md) for source files, offline tools and optional import formats.

## Choose a drive

On an Xbox controller use the left stick or D-pad to navigate, **A** to select and **B** to go back. Move left or right to change a setting. **A** skips the finish camera. On the results screen move left or right between Race again, Free drive and Main menu, then press **A**. **B** goes straight to the main menu.

**Start race** puts five cars on the grid. Choose 4, 6, 8 or 12 km. Hold the throttle through the countdown. Both roads count toward the finish. The first race at each distance has four CPU opponents. Choose Easy, Medium (default) or Hard in **Settings** before a race. Traffic stays at Light or above and police are disabled.

Each distance keeps your four fastest runs. Only the fastest appears as the cyan **Best Ghost** with a diamond on the progress bar. It can pass through cars. The remaining three slots are physical CPU drivers. As you save more runs, these drivers use your recorded speed, lane choices and nitro as a guide. The drivers labeled Run 02 through Run 04 can still pass, collide and lose time. The clock stops at the stripe before the finish camera plays. Press **R** to restart a race or pause to return to free drive.

Rivals check all six lanes for passing opportunities and react immediately to cut-ins. On **Hard**, drivers follow saved routes across median openings when the receiving lane is clear. They use nitro at launch, on corner exits and near the finish. Traffic, blocked turns and contact can change how they drive. Run `node tools/hard.mjs` to test passing and compare Hard and Medium on a repeatable 4 km route.

The finish cuts from a trackside flyby to a slow-motion rear close-up and a front tracking shot. Press **Enter**, **Space** or **Escape** to skip to results. A reduced-motion system preference keeps your driving view instead. The leaderboard shows all five drivers, cars, finish times and gaps to the winner. CPU drivers still on course finish in a fast-forward simulation with existing traffic continuing in its lanes.

**Customize vehicle** lets you drag to orbit your car, pick body paint and set the neon underlights. Colors and ghosts are saved locally in this browser. Clearing site data removes them. The public and offline copies have separate records.

Drift to charge nitro beyond 100%. The cyan reserve lets you bank up to 200% total. Passive recharge fills the first tank only.

## Race a friend

Choose **Start race**, select the distance and open **Race a friend**. Sign in with Google on the hosted game or use email and password. Enter a driver name and press **Save**. Use 2–12 letters, numbers, spaces, underscores or hyphens. You can also tap your own nameplate in the lobby to edit it. The new name appears in the lineup and on your friends' lists. Solo play still works offline without an account.

- **Share best ghost** publishes your fastest local recording for the selected distance. Your friend signs in and pastes the G- code. Sharing again replaces your last invite. **Unshare my ghost** revokes future access. Recipients can keep copies of recordings they already downloaded.
- In **Friends**, copy your F- ID or paste another driver's ID and choose **Add friend**. The other driver can accept or decline. Accepted friends can receive an invite in the Race tab.
- **Host live race** opens a private lineup with six platforms, including the host's. Each driver brings their current paint and underglow. Select **+** or **Invite drivers** to invite friends, copy a join link or copy the R- code. Opening the link joins the room after sign-in. The host has ten minutes to start.
- Tap another driver's name above their car to send a friend request. A bright green check beside a name means you can tap to accept their request. A check on a dark background marks an existing friend.
- Guests choose **Ready** and can change their minds before the start. Once one to five guests have joined and all are ready, the host can press **Start race** for a shared countdown. The small ping measures a round trip to Firebase. The clock keeps running through a pause. Leaving or losing the connection can end your run.
- Choose **Return to lobby** on the results screen. The room reopens when the host returns and everyone has finished or left. Guests who selected Return earlier rejoin automatically. The link and distance stay the same. Ready up again for each rematch. To stop a race early and regroup, the host can pause and choose **Restart race in lobby**.
- Remote rivals are non-contact and traffic is simulated locally. Live races use light traffic and send positions up to ten times per second. Times are reported by the clients and are intended for friendly competition. The four fastest solo recordings stay in the current browser.

Firebase Auth handles sign-in. Database records use driver names and account IDs, without email addresses. Treat invite codes as private. The realtime database stores friends, requests, invites, the shared recording, lobby, latest pose and result. Deploy database rules separately from Hosting with `firebase deploy --only database`.

Run `npm run web`, then start `firebase emulators:start --only auth,database --project demo-astra`. With the emulators running, use `node tools/friendRules.mjs` for authorization checks and `node tools/friends.mjs` for the two-browser race test. The latter uses port 4173 on loopback.

## Endless

Use **W** or the right trigger to accelerate. Neon Harbor starts in the left carriageway. Each direction has six 3.6-meter lanes. Stay left for the Quay or use the median opening at 30 to 102 meters to reach the covered Arcade. Arrows on that side point in the opposite direction. The city repeats this choice every 540 meters along a sequence of different curves.

Traffic responds to braking and predicted lane changes. Hit three different vehicles while moving to trigger a two-car pursuit. Pull 800 metres ahead of both units for ten seconds to escape. Police within 10 metres for ten continuous seconds will bust you at any speed. Pull outside that radius to reset the countdown. Patrol cars slow down for bends, leave a safety gap behind traffic and yield to merging cars. The drive continues either way.

Thunderstorm is the default. Select Rain or Clear from the pause menu to turn off lightning. The game respects reduced motion for lightning and police strobes. On touch devices, use the fullscreen button. On iPhone, add the game to the Home Screen from Safari and open it as a web app. Phone vibration requires browser support.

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
| Rear view | Hold B | Hold RB |
| Sport, City or Crawl pace | Q | D-pad down |
| Chase zoom | Scroll wheel | |
| Change camera | C | Y |
| Toggle Prism in Neon Harbor | T | LB |
| Restart | R | X |
| Pause and resume | Esc or P | Menu |
| Navigate menu | Mouse | D-pad, A to select, B to resume |
| Graphics, sound, HUD, performance | G, M, H, F3 | Graphics via pause menu |

Connect the controller and press a button while the game has focus. Click once in the window if the browser has muted audio. Check the controller status and select rumble strength in the pause menu. Actual vibration depends on what the browser, operating system and controller expose through the [Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/GamepadHapticActuator/playEffect). Grip rumble works independently of trigger support. Steering response and assist are adjustable. Set assist to Off to remove the road-following correction.

Prism defaults on unless reduced motion is requested by the OS. It adds moving arches, saturated neon colors and speed-dependent image distortion. Disable it with **T**. Change graphics quality with **G**. Street reflections use the wet pavement as a live mirror. F3 shows the render size, frame rate, triangle and draw counts, and JavaScript heap when available.

## Harbor Sprint

Drive in Sport on the left carriageway with traffic enabled. A gold challenger can pull alongside at random after 11–26 seconds of driving above 47 km/h. Follow within 39 metres under throttle for two seconds to take the challenge, or ease off to let it pass. Race to the gold finish gate on either carriageway. Sprints range from 900 to 1,300 metres. A police pursuit interrupts the race.

## Rendering options

After eight seconds parked without input, Idle cinema hides the HUD and cycles through widescreen car, traffic and city shots. Move the mouse, tap, press a key or use the controller to return to your driving view. It stays off during pursuits and pauses. Toggle **Idle cinema** in Graphics. It defaults off if reduced motion is requested.

Open **G** to choose upscaling and frame generation. Extreme defaults to Quality upscaling and 4x frame generation. **J** toggles generation. The in-browser renderer uses depth and camera and vehicle transforms to interpolate one or three frames per rendered interval. F3 shows display and render rates separately. Interpolation can add latency or leave artifacts at moving edges. It is a WebGL implementation independent of DLSS.

The motion blur switch controls speed, steering, collision and boost blur. Volume and vibration start at maximum and can be lowered separately from Esc. Vertical look is inverted on controllers.

## Simulation scope

- The four wheels have individual loads, steering, slip, spring travel and rotation. Chassis pitch, roll and heave respond to forces. The detailed mesh uses grouped rigid assemblies. Streetlights pivot on impact and building boundaries use simplified colliders. The map is an endless driving route with branching sections.
- Wet streets use planar reflections. Nearby traffic and the player share a moving reflection probe. The skyline beyond the streamed buildings is a textured backdrop. Individual vehicles have a mass and yaw response, with simplified rectangular collision shapes. Traffic wheel motion and body lean are visual approximations.
- Full asset credits are in [CREDITS.md](CREDITS.md). Model and sound attributions are also accessible in the pause menu.

## Development

Ultra and Extreme integrate storm lighting through a 3D density field. High and Performance use lighter cloud shading. Select Rain or Thunderstorm for tire spray. On the left waterfront, use the orbit camera to inspect the ferry terminal near the starting line and the cargo cranes along the first split.

The static harbor models are generated by `blender --background --factory-startup --python tools/quay.py`. Run `python tools/weather.py` with NumPy, SciPy and the project's Node dependencies available to rebake asphalt masks and cloud density. Both commands run from the repository root. Both game builds use glTF Transform and meshoptimizer for the SVJ and check that decoded vertex data still matches the baked shadows.

`node tools/contact.mjs` checks impulse and mass response. After an offline build, `node tools/harbor.mjs review` traces a 1280 × 720 drive with frame generation off, prints draw and frame statistics, and captures the road and waterfront under `tools/`. These figures describe the scripted render workload on the local machine.

The complete game is already built. To modify it, edit `src/`, then run `npm run build` in the project folder. Use `npm ci` first if the local dependencies are missing. The build uses the converted GLB and baked textures in `assets/`. Regenerating them is optional.

Run `npm test` with Chrome installed. This exercises the offline build, checks WebGL errors, tests a simulated controller and records screenshots under `tools/`. The handling script prints steering and slide measurements.

Run `npm run web` to build the hosted files in `dist/`. Pushes to main publish the game through Firebase Hosting. Use `node tools/hosted.mjs` to verify the local hosted build or pass the deployed URL as its first argument.

Run `npm run benchmark` after building. Chrome drives for 15 seconds after warmup on Extreme, with upscaling and frame generation disabled. The test checks the actual 1920×1080 scene target, four MSAA samples, output buffer and number of main scene renders. Results go to `benchmark-native.json`. Use `npm run benchmark -- --headed` for a visible window. F3 in game reports the rolling 1% low from the slowest 1% of up to 900 scene intervals.

Run `npm run benchmark:system` on Windows for the separate resource test with NVIDIA drivers and Windows GPU counters. See `benchmark.json`. Browser RAM is summed private allocation in MiB, browser VRAM is dedicated GPU allocation in MiB, and CPU is averaged across logical processors. GPU and total VRAM from nvidia-smi include other apps. The Windows 3D-engine sample only covers the busiest measured browser engine. Results depend on other GPU activity, power settings and browser scheduling.
