# Santa cam

Turns you into Santa on video calls: a hat with a floppy tail, a beard that
moves when you talk, a Santa suit, falling snow, and a
reindeer that pops in now and then to see how you're doing. A snowman rises
out of a snowdrift and waves at you whenever you send one. Or skip Santa and
become Kuma, Baserow's bear: a cube-headed costume with your face in the bear's
face panel.
Everything runs on your Mac. Nothing is sent anywhere.

## How it works

```
Link 2C ──► OBS camera layer (full quality) ────────────┐
   │                                                     ├──► OBS Virtual Camera ──► Meet / Zoom / Teams
   └──► Santa overlay (browser layer in OBS): tracks ────┘
        face + shoulders, draws Santa on a transparent page
```

- `server.js` serves the pages and keeps the effect settings (`state.json`).
- `public/index.html` is the overlay. It uses MediaPipe face and body
  tracking on the GPU (about 12 ms + 10 ms per frame at 30 fps).
- `public/control/` is the control panel. Changes reach the overlay instantly.

## Everyday use

1. Run `./start.sh`. It starts the server and opens OBS.
   **Always open OBS this way.** OBS's browser layer can only use the camera
   when OBS is launched with the flags in the script.
2. In OBS, click **Start Virtual Camera**.
3. In Meet, Zoom or Teams, choose **OBS Virtual Camera** as your camera.
4. Use the **Santa cam** dock in OBS (or http://127.0.0.1:8765/control) to
   switch effects on and off.

### Control panel

| Control | Keyboard |
|---|---|
| Effects on/off (everything) | `0` |
| Character: Santa or Kuma | `K` |
| Hat | `H` |
| Beard, moustache, brows | `B` |
| Suit | `U` |
| Snow | `S` |
| Outfit colour: red, green, blue, purple, pink, gold | `C` (`Shift+C` goes back) |
| Send a reindeer now | `R` |
| Send a snowman now | `N` |
| Tracking points (debug) | `D` |

**Character** switches between Santa and Kuma. In Kuma mode you wear Kuma's
cube head like a costume: your face shows through his blue bear face panel,
and the cube turns with your head. The Suit switch turns his body on and off;
hat, beard and outfit don't apply.
**Outfit** sets the colour of the hat and suit; red is the default. Snowfall goes from a flurry to a blizzard. Double-click the wind slider to
reset it to calm. **Reindeer visits** sets how often a reindeer drops by on its
own (Never, Rarely ≈ every 2 min, Sometimes ≈ 1 min, Often ≈ 15–30 s); it
appears on the side of the picture away from your face. Settings are
remembered between runs.

### From your phone

Run `./start.sh --lan` instead and open the "From your phone" address it
prints. That address carries a key that changes on every start; without it,
other devices on the network can see the panel but can't change anything.

## Troubleshooting

- **Overlay shows nothing / "Overlay error" in the panel:** OBS was opened
  without the camera flags. Quit OBS and run `./start.sh`.
- **"Live · no face in view":** the tracker can't see your face. Check the
  light and that the Link 2C isn't privacy-closed.
- **Virtual camera missing in the meeting app:** the first time, macOS asks
  you to allow the OBS camera extension in System Settings → General →
  Login Items & Extensions → Camera Extensions. Restart the meeting app after.
- **You can't hear anything, or Bluetooth headphones sound like a phone
  call:** OBS is listening to your microphone, which switches the headphones
  to call mode. OBS doesn't need audio here (the virtual camera is video
  only). In OBS, go to Settings → Audio and set every Desktop Audio and
  Mic/Auxiliary Audio device to **Disabled**.
- **The meeting shows the OBS logo instead of you:** the virtual camera is
  off. Click **Start Virtual Camera** in OBS.
- **Overlay looks offset from your face:** keep the camera and overlay layers
  both filling the 1920×1080 canvas (Edit Transform → Reset in OBS).
- Server log: `server.log` in this folder. Stop the server with
  `pkill -f 'node server.js'`.

## Setup notes (already done on this Mac)

- OBS was installed with `brew install --cask obs`.
- The OBS scene "Scene" has two layers: **Link 2C camera** (video capture) and
  **Santa overlay** (browser source, `http://127.0.0.1:8765/`, 1920×1080).
- The control panel is added as a custom browser dock.
- OBS has no audio sources, so it never takes the microphone.
- MediaPipe (`@mediapipe/tasks-vision`) comes from npm; the face and pose
  models are in `public/models/` (from Google's MediaPipe model storage).
