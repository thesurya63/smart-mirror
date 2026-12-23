# Smart mirror

A 2 minute 9 second 3D film made in code with [Three.js](https://threejs.org) and [Vite](https://vite.dev). On the 15th floor, a young man talks with his smart mirror while he cleans the shelves and works at his desk. Then he touches the glass and the film goes inside it.

## Watch it live

You need Node.js 20.19 or newer.

```
npm install
npm run dev
```

Open the address it prints and press **Play film**. It draws everything as it plays, so a computer with a graphics card helps.

## Make the video

You also need `ffmpeg` and Playwright with Chromium (`npm i -D playwright && npx playwright install chromium`).

```
node tools/export.mjs 0 128.875 1280 out/smart-mirror-film.mp4
```

The numbers are the start and end in seconds, and the width in pixels. This can take an hour or more without a graphics card.

## Where things are

| Path | What it does |
| --- | --- |
| `src/script.json` | Every spoken line |
| `src/timeline.js` | Turns the script and voice lengths into film time |
| `src/person.js` | Walking, cleaning, typing, touching and looking |
| `src/cloth.js` | The cleaning cloth, a small fabric simulation |
| `src/speech.js`, `src/attention.js` | Face, lips, reactions, and where he looks |
| `src/room.js`, `src/desk.js`, `src/mac.js` | The apartment, desk and dashboard |
| `src/mirror.js`, `src/screen.js`, `src/inside.js` | The mirror, its screen and what is inside |
| `src/camera.js` | Every shot and cut |
| `public/` | Models, textures, baked light, voices and the sound mix |
| `tools/` | Exporting, baking light, sound mixing and checks |

Everything on screen depends only on film time, so any moment can be drawn on its own.

Names, meetings, health numbers and finance figures are invented for the film. See [CREDITS.md](CREDITS.md) for models, movements, voices and sounds, and [PLAN.md](PLAN.md) for the design.
