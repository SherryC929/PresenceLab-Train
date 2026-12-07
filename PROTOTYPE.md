# Presence Lab Train

The stationary Duke Chapel stop follows this route: train → Chapel exterior → Chapel interior. Both Chapel views have a back control. Returning restores the previous view and train position. The exterior video also keeps its playback position and paused state.

## Run locally

Use the repository root and Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Click the canvas once to lock the mouse. Look around with the mouse, walk in the train with WASD or the arrow keys, and press Esc to release the mouse for the footer controls. Aim the center crosshair through a train window or at the ring by the Chapel door and click when the crosshair highlights. In the two video scenes the camera can turn and zoom with the scroll wheel.

`npm run build` and `npm run preview` use the same local media through a directory link in `dist`. For static hosting, mount the media at `/local-media/` alongside the built files. For a standalone copy of the build, resolve the link when staging the media on the host.

## Local media

`public/local-media/` is ignored by Git. Keep the originals in the sibling `Photo/` and `Video/` folders. From the repository root, use the following commands to prepare the browser videos once. The full-resolution photo is already tracked in `public/assets/`. FFmpeg is a preparation tool and is only needed to create the MP4 files.

```sh
mkdir -p public/local-media
for scene in Outside Inside; do
  name=$(printf '%s' "$scene" | tr '[:upper:]' '[:lower:]')
  ffmpeg -n -i "../Video/Duke Chapel $scene.mp4" -map 0:v:0 -map 0:a:0 \
    -vf 'fps=30,scale=4096:2048:flags=lanczos,setsar=1' \
    -c:v libx264 -preset superfast -crf 19 -pix_fmt yuv420p -profile:v high \
    -level:v 5.1 -maxrate 55M -bufsize 110M -c:a copy -movflags +faststart \
    "public/local-media/chapel-$name-web.mp4"
done
```

| Capture | Web asset | Details |
| --- | --- | --- |
| `Duke Chapel Outside 2.JPG` | `public/assets/chapel-outside-2.jpg` | Original 15520 × 7760 JPEG. The app selects the 8192 × 4096 compatibility copy on GPUs with an 8192 px texture limit. |
| `Duke Chapel Outside.mp4` | `chapel-outside-web.mp4` | Plaza and Chapel façade, 120.4 s. |
| `Duke Chapel Inside.mp4` | `chapel-inside-web.mp4` | Chapel nave, 30 s. |

The camera exports are monoscopic equirectangular HEVC Main 10 at 7680 × 3840 and 60 fps. The web versions are H.264 at 4096 × 2048 and 30 fps for browser compatibility. Both preserve the captured 48 kHz stereo AAC. Both clips loop. Scene entry attempts to play the video's stereo track at the configured initial volume. If the browser blocks the attempt, use **Play with sound**. Each video keeps its own mute and volume settings between visits. Exiting a scene pauses its video and track together. Inside the chapel, the original `duke-chapel.m4a` loops alongside the video’s captured sound. The same playback, mute and volume controls apply to both. Set `chapelInside.music.gain` to adjust the music relative to the recording.

## Scene settings

Edit `src/scenes.json`. `orientation.yawDegrees` turns the panorama around vertical. `initialDirection` determines where the visitor first looks. World yaw 0° points along +X, 90° along +Z, and positive pitch looks up. The train photo is a shared full-resolution equirectangular panorama on a fixed inward-facing sphere. `photoSphere.center` is the world position in meters and `photoSphere.radius` sets the uniform radius. At the default 128 m, walking can change the viewing angle slightly. All features are on the same shell, so the photo provides approximate parallax. The default standing point is just inside the aisle edge. The Chapel tower reaches about 31° above the capture horizon. The train and player are offset upward by `train.elevation` (34 m by default) relative to the sphere. This brings the tip below the physical window header at the default viewpoint, while also lowering the apparent horizon. Since the photograph maps all features to one shell, this elevation is a composition setting and does not correspond to a real train height. Set `photoExposureEV` to adjust the train photo alone. The `glass` settings set tint, opacity, grazing opacity, and the pane fit to the model openings.

`chapelOutside.entrance.direction` is the world yaw and pitch of the door marker. Its `diameter` and `distance` control its angular size together. The sampled exterior frames show a fixed view of the door. If an alternate clip moves, `timeRange` can limit marker visibility to a stable interval in seconds. When changing the panorama yaw, shift the marker yaw by the same amount. Scene links are defined by `windowDestination`, `entrance.target`, and `back.target`.

Run the GLB-based interaction and movement checks with:

```sh
node scripts/test_window.mjs
node scripts/test_navigation.mjs
```

## GitHub Pages

The **Deploy Presence Lab Train** workflow builds the project and stages the two
browser-ready MP4 files from the repository's `chapel-media-v1` GitHub Release.
Attach `chapel-outside-web.mp4` and `chapel-inside-web.mp4` to that release.
Set **Settings → Pages → Source** to **GitHub Actions**. The workflow runs
on pushes to `main` and can also be run manually from the Actions tab. To
build locally with the same `/PresenceLab-Train/` base, run
`npm run build -- --mode pages`. The workflow publishes the photo, videos and app together
and does not add the videos to Git history.
