# Local train prototype

## Start

Requires Node 22.12+ (tested with 22.22.3).

```sh
cd "$HOME/Desktop/Bass Connection/PresenceLab-Train"
npm ci
npm run dev
```

Open the Local URL printed by Vite (normally http://127.0.0.1:5173; it chooses the next free port).
Click the scene to lock the mouse; move the mouse to look without dragging. Escape releases it. WASD walks forward/backward and strafes relative to horizontal camera direction; diagonals are normalized. Scroll to zoom. The ＋ button toggles the crosshair. `Face window` restores the safe starting point facing the active window. Aim at the Chapel window and click to visit Chapel (a direct window click also works while unlocked). Movement requires pointer lock; desktop Chrome or Firefox is recommended, since some embedded browsers do not expose this API. Enable audio with a click; use headphones to hear HRTF direction changes. Back to Train pauses sound and restores the train position, direction, and zoom. Reload resets the visit.

```sh
npm run build
npm run preview
```

Builds include the GLB copied from `exports/` once. Do not open index.html directly as a file. Ctrl+C stops a server.

## Replace the final panorama

**Replace `public/assets/duke-chapel.jpg` with the final Insta360 exported equirectangular JPG.** Use a stitched 2:1 image, not raw dual fisheye. The application needs no code change for this replacement. Alternatively change `chapel.panorama` in `src/scenes.json` to another public URL; remove obsolete assets only after reviewing them. A file under public/assets/example.jpg has URL /assets/example.jpg.

All scene settings live in `src/scenes.json`:

- `chapel.orientation`: degrees for panorama yaw, pitch, roll (Three.js YXZ Euler order). Start at zero for Insta360; change yaw to align the chapel, pitch/roll to level the horizon. These rotate the image independently of the sound and camera.
- `chapel.initialDirection`: yaw/pitch in degrees. Yaw 0 looks +X, -90 looks -Z; positive pitch looks up. The current -105/20 view points toward the tower in the existing photo.
- `chapel.audio.position`: world XYZ meters, Y up. Current position is 10 m toward the tower in that initial direction. After changing panorama orientation, independently adjust sound position to the visible chapel. For yaw a, pitch b, distance r use `[r*cos(b)*cos(a), r*sin(b), r*cos(b)*sin(a)]` with radians for this formula.
- `chapel.audio.url`, `volume`, `refDistance`: audio source and playback settings.
- Train model path and named window, portal size, and starting view are also configured here. Portal position comes from the actual GLB `Window_Left_03` world transform (-0.8, 1.52, -1.4), rather than Blender's Z-up extras.

The current panorama is an existing partial photographic sphere. Missing charcoal regions are preserved, not generated. The single 8192×4096 JPEG is copied byte-for-byte from viewer 2; the mobile duplicate is not included. GPUs need 8192px texture support; unsupported GPUs receive an error instead of silently reducing image resolution. Very large future exports must fit the browser/GPU texture limit; choose any resizing explicitly.

## Architecture and audio

React + React Three Fiber + Three.js on Vite, adapted from viewer 2's panorama background and drag/zoom controls. `Scenes.jsx` owns train/panorama/audio; `LookControls.jsx` owns desktop input and walking; `collision.js` derives grounded collision from the GLB; `PortalWindow.jsx` owns each masked window and its interaction; `portalGeometry.js` creates its aperture, shallow curved screen, and fixed panorama projection; `main.jsx` owns transitions and UI. Cached GLB resources and per-scene view refs avoid re-downloading the model and preserve train camera state. Imported lighting intensities are capped in memory for browser rendering; original model/material files remain unchanged.

A camera-attached Three.js AudioListener follows rotation. One world-fixed PositionalAudio uses HRTF, loops, and pauses outside Chapel. The source M4A works in the tested browser and is retained unchanged; no conversion or additional audio duplicate is needed. Decoded channels are averaged to mono in memory for a point source. This recording is treated as one localized sound, not a decoded ambisonic soundfield. Enable/mute is user initiated; audio stays off until enabled. See the project's supplied workshop reference: https://docs.dahvc.org/workshops/spatial-audio.html.

Desktop camera updates skip when XR is presenting; renderer.xr is enabled and scene/input modules are separate. No VR entry UI, headset testing, controller interactions, or six-degree movement are implemented.

## Assets and Git

New runtime assets: one ~2.5 MB JPEG and one ~3.1 MB M4A. Existing GLB is ~4 MB and reused from exports. No new asset needs LFS at these sizes. Original audio remains on Desktop as well. Keep source, package-lock, and these runtime assets; node_modules, dist, caches, and test artifacts are ignored. Teammate modeling files are preserved. No commit/push is part of setup.

For a future image approaching GitHub's 100 MiB file limit (or repeated large revisions), use Git LFS or externally hosted assets and update the config URL. Do not commit duplicate exports or silently lower image quality. Existing `.gitattributes` marks formal modeling assets as ordinary binary; changing those to LFS requires an intentional team decision.

## Geometry and walking collision

Inspected the actual GLB with Three.js GLTFLoader and compared it with the teammate's Blender generator and validation report. GLB coordinates are X length, Y up, Z width (the Blender extras describe Z-up authoring, not exported coordinates).

- `Floor_Main`: world bounds X [-5.6, 5.6], Z [-1.4, 1.4], top Y=0. The actual floor is flat and continuous; five downward triangle support rays check the player's footprint. Bounds are read at runtime, not hardcoded.
- Twenty-four named `Seat_*` assemblies include cushions, plinths, backs, and aisle arms. Twelve `Table_*` assemblies include tops, feet, and pedestals. Their individual world-space mesh boxes are solid.
- `Wall_*`, `Vestibule_*`, `End_Wall_*`, `Door_Front`, `Door_Rear`, window frames, and low fixtures also contribute boxes. Floor seams and overhead fixtures above the body are excluded by measured Y bounds. There are 468 collision boxes in the current GLB.
- The nominal center aisle is 1 m wide; furniture and armrests stay outside it. The player can also walk into accessible open floor gaps and wider end vestibules. Radius .20 m and 1.65 m eye height are configured under `train.controller`. Body clearance extends to 1.80 m. Doors remain closed and solid; windows are blocked by the wall/base and player clearance.

The controller uses a grounded vertical cylinder projected to a circle in XZ, mesh-derived AABBs, and floor support rays. This is appropriate for this single-level carriage: no jumping, gravity, stairs, or vertical stepping. Substeps of at most 3.5 cm prevent tunnelling; axis sliding permits travel along obstacles. Keyboard release, Escape, and focus loss clear velocity so the player does not drift. No physics dependency was added.

Collision boxes are deliberately conservative around curved trim/arms: very small gaps may be impassable. The current model provides reliable floor and solid boundaries; no guessed collision walls need manual placement. If a future GLB renames `Floor_Main`, changes floor elevation, adds stairs, or opens doors, review `collision.js` and rerun the geometry tests. The floor-support checks intentionally refuse unsupported areas.

## One reusable PortalWindow

Only `train.portals[0]` is configured, targeting the original `Window_Left_03`. The global train skybox and its custom render pass are removed. The other eleven openings retain their dark/empty appearance. The actual GLB window frames and materials were not edited. The Chapel 360 scene still uses its original full panorama background after entering the portal.

`PortalWindow.jsx` is reusable: each definition names a GLB mesh, destination/location, unique id and stencil reference, aperture, placement, and screen geometry. `Scenes.jsx` registers the instances and selects the nearest visible portal for crosshair/click interaction. `main.jsx` preserves separate visit cameras per destination and passes each location's panorama/audio settings to the existing scene components. Only one location/window is instantiated now.

### Placement, masking, and image

The selected frame center is (-0.8, 1.52, -1.4). Its clear opening was checked with nine rays through the actual GLB; no opaque pane blocks it. A rounded, invisible aperture sits 3.5 cm behind the frame. It writes a dedicated stencil value only where visible after the train's depth pass. The panorama screen renders only where that stencil matches, with normal depth testing. Thus it cannot leak into neighboring or opposite windows, or paint over walls/furniture. The renderer requests a stencil buffer and automatically clears it each frame. Other windows have no mask or image component.

The physical screen is 1.5 m behind the aperture. Its shallow cylinder has a 25 m curvature radius (about 18 cm sag across its 6 m width) and vertical straight generators. The 64 horizontal segments add only 128 triangles. The broad screen is clipped to the one aperture; its large bounds do not make it visible elsewhere. The player camera remains unchanged. Movement changes the real perspective onto this stationary surface, giving a restrained screen/diorama effect. This is not reconstructed Chapel depth or true 3D geometry.

A fixed rectilinear projector samples the original 8192×4096 equirectangular asset. It is independent of the moving camera. Both image axes use the same scale; vertical lines stay vertical. Yaw aligns the source and lens shift frames the tower/plaza without rotating the panorama upward. No arbitrary image roll, camera-driven UV offsets, or shearing is used. Missing source coverage remains dark.

### Configuration (`src/scenes.json`)

`train.portals` contains exactly one definition:

| Setting | Current value | Meaning |
| --- | --- | --- |
| `meshName` | `Window_Left_03` | Actual GLB frame used as the anchor |
| `destination` | `chapel` | Location settings object and click destination |
| `stencilRef` | `1` | Unique stencil value, 1..255, for this window |
| `positionOffset` | `[0,0,-0.035]` | World XYZ offset from the named frame center |
| `rotationDegrees` | `[0,0,0]` | Screen/aperture rotation; default normal +Z faces this train interior |
| `aperture` | `1.25 × 1.04 m`, corner radius `0.12 m` | Fits inside the actual clear opening |
| `surface.depth` | `1.5` | Metres behind the aperture along local -Z |
| `surface.width`, `height` | `6`, `4` | Screen dimensions; masking limits visibility to the aperture |
| `surface.curvatureRadius` | `25` | Shallow cylinder radius in metres; **0 gives a stable flat fallback** |
| `surface.scale` | `2` | Uniform angular framing scale; larger reveals a wider source composition |
| `surface.yawDegrees` | `-102` | Equirectangular source heading facing the Chapel |
| `surface.lensShiftY` | `0.7` | Vertical composition shift without source pitch/roll |
| `surface.referencePosition` | `[0,0.13,1.65]` | Fixed projector position relative to the aperture; not updated with the player |

The destination resolves the image path and leveling orientation from `chapel.panorama` and `chapel.orientation`. Replace **`public/assets/duke-chapel.jpg`** with the final stitched 2:1 Insta360 JPG as before. Adjust that location's orientation only to level/align the source, then tune the portal's scale/yaw/lens shift for composition. Keep source pitch/roll zero when the capture is already level. Camera initial direction and spatial audio remain independent.

For a future second portal, add another location object like `chapel` (title, panorama, orientation, initialDirection, audio, optional partial flag), then a `train.portals` entry with its destination key, different meshName/id/stencilRef, and placement/framing. No extra entry has been added now. The component uses standard Three.js depth/stencil geometry and does not replace headset projection; WebXR/headset testing is still future work.

Development-only review controls are available at `/?window-review` on your Vite URL. Front/Left/Right check standing viewpoints. Opposite side and Along aisle help check isolation. These controls are absent from normal URLs and production builds.

## Validation

```sh
node scripts/test_navigation.mjs
node scripts/test_window.mjs
npm run build
git diff --check
```

Navigation tests load the real GLB and check camera-relative directions, equal diagonal speed, seat/table/window/door blocking, vestibule access, fixed eye height, tunnelling, and 8,000 randomized collision steps. Window tests check exactly one configuration, nine unobstructed opening rays, curved-screen coverage from three collision-safe viewpoints, exclusion of the other eleven window centers from the aperture, shallow curvature, vertical generators, and the flat fallback.

Browser checks confirmed upright front/left/right compositions, dark neighboring/opposite windows, no wall/image leakage in those views, click entry, audio decoding/enable/mute, and Back to Train. No console errors were observed. The embedded browser does not expose Pointer Lock; real locked mouse/WASD use still needs desktop Chrome/Firefox testing, as documented previously. Navigation collision math is tested independently. Headphone localization and headset behavior require human/headset evaluation.
