# Younes Zarou, a fan site

An unofficial, fan-made site about the creator [@youneszarou](https://www.tiktok.com/@youneszarou). It is not run by or affiliated with him. The photos and videos are his and come from his public profiles.

Made by [eroxii.space](https://eroxii.space).

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5199. Follower counts, new videos and news refresh when it starts and every 30 minutes after that. `npm run update` refreshes them by hand.

## Publish it

`.github/workflows/update.yml` can publish the site to GitHub Pages and refresh it every three hours. It is off by default; the steps to turn it on are at the top of that file.

Text, trip stops and links live in `src/data.js`.
