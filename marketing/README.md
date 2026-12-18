# OwlFly launch media — I'll Fly

Run **OwlFly launch media** in GitHub Actions or merge a change to this folder. The workflow rebuilds the exact checked-out game, checks the committed bundle, runs the gameplay tests, captures the real mobile browser game with scripted normal input and produces four 24-second vertical MP4s plus contact sheets. No game code is changed, no signed Android package is generated or uploaded, and no ads or public posts are created.

- **Famous Last Words** — “I'll fly.” Actual first collision; “I never said well.” Actual next round.
- **Flight Cancelled** — “All flights cancelled.” “All of them?” Gameplay.
- **Airplane Mode** — “Airplane mode. Minus the airplane.” Gameplay.
- **Instinct** — “Fight or flight?” “I'll fly.” Gameplay.

All share the I’LL FLY → OWLFLY animated reveal, approved icon, owlfly.app, and an original instrumental trailer bed. They are caption-led first cuts, not voice-performed spots, and the generated audio is not a recording of the in-game music. The browser images are real captures of the current web game, not native Android screen captures; they are a visual reference for the store listing, not a substitute for validation against a physical device running the selected signed Play build. The existing Android store-review job remains independent.

## Reproduce

```sh
npm ci
npm run build
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
python3 -m pip install Pillow==11.3.0 numpy==2.3.2
node marketing/capture.cjs launch-media web
python3 marketing/render.py launch-media
```

FFmpeg/ffprobe and DejaVu fonts must be available. Download the successful Actions artifact and inspect every clip's contact sheet, actual playback and audio before public use. Evidence records the checked-out commit, capture timing, peak score, actual footage duration, clip codecs and dimensions, and hashes. Keep the underlying gameplay capture if custom editing is needed. Do not claim release availability until Play confirms it.

Rollback: revert the marketing-only PR. No native package or production website is changed.
