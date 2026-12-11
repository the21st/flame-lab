# 🔥 Flame Lab

A safe fire game for iPad. It has 10 levels plus Free Play. Fire spreads with a simple heat model: small dry things catch fire fast, and logs need a lot of heat first.

| # | Level | What you do |
|---|-------|-------------|
| 1 | First Flame | Strike a match and light a candle |
| 2 | Birthday Cake | Light 6 candles, then blow them out |
| 3 | Cozy Fireplace | Build a fire: paper, then twigs, then logs |
| 4 | Flint & Steel | Make sparks on dry grass, then make a campfire |
| 5 | Marshmallows | Toast one golden (and do not burn it!) |
| 6 | Popcorn Party | Heat a pan until 20 kernels pop |
| 7 | Burn or Not? | Science lab: what burns, what melts, what does not burn |
| 8 | Big Bonfire | Make the fire meter full |
| 9 | Fireworks Show | Light the fuses and launch 5 rockets |
| 10 | Wooden Castle | Burn a wooden castle with a blow torch |
| ∞ | Free Play | All tools and 27 items, no rules |

Tools: hand (drag and throw), match, lighter, flint & steel, blow torch, blow (it makes a fire bigger and blows out candles), water, magnifying glass.

## Play it on your computer

```bash
node serve.mjs
```

Then open http://localhost:8123.

## Install it on the iPad as an app (PWA)

An iPad installs a web app only from an **https** address. Put this folder on any static host, for example:

- **Netlify Drop**: drag the folder onto https://app.netlify.com/drop. You get an https link at once.
- **GitHub Pages**: push the folder to a repo, then turn on Pages in the repo settings.
- **Cloudflare Pages** or **Vercel**: these work the same way.

On the iPad:
1. Open the https link in **Safari**.
2. Tap **Share** (the square with the arrow), then tap **Add to Home Screen**.
3. Open **Flame Lab** from the Home Screen. It opens full screen and works offline.

Hold the iPad in landscape. To hear sound, turn off the silent switch or Focus mode.

## Files

- `index.html`, `style.css`, `game.js`: the game (no libraries, no build step)
- `manifest.webmanifest`, `sw.js`, `icons/`: the PWA install and offline files
- `gen-icons.mjs`: makes the icons again (`node gen-icons.mjs`)
- `serve.mjs`: a small local web server
- `tests/helpers.js`: browser-console helpers that I used to test each level
