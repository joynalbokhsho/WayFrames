# WayFrames

[![Latest release](https://img.shields.io/github/v/release/joynalbokhsho/WayFrames?label=latest%20release&labelColor=10201d&color=bdff91)](https://github.com/joynalbokhsho/WayFrames/releases/latest)
[![GitHub stars](https://img.shields.io/github/stars/joynalbokhsho/WayFrames?style=flat&labelColor=10201d&color=bdff91)](https://github.com/joynalbokhsho/WayFrames/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/joynalbokhsho/WayFrames?style=flat&labelColor=10201d&color=62c6af)](https://github.com/joynalbokhsho/WayFrames/forks)
[![License AGPL-3.0-only](https://img.shields.io/badge/license-AGPL--3.0--only-62c6af?labelColor=10201d)](LICENSE)
![Repository View](https://komarev.com/ghpvc/?username=joynalbokhsho-WayFrames&label=Repository%20View&color=62c6af&style=flat)

**Turn your Google Maps Timeline into a travel film, an interactive map, and a set of shareable reports.** WayFrames is an open-source browser app. Choose a trip, a year, or your entire history, then watch your route unfold on a satellite map.

[Open WayFrames](https://wayframes.fun/) · [Wiki](https://github.com/joynalbokhsho/WayFrames/wiki) · [Get your Timeline](https://wayframes.fun/#guide) · [Privacy Policy](https://wayframes.fun/privacy/) · [Terms and Conditions](https://wayframes.fun/terms/) · [AGPL-3.0-only](LICENSE)

[![Video export presets from 720p at 24 fps to 1080p at 60 fps, with four aspect ratios](docs/export.svg)](#video-export)
[![App source snapshot by bytes at 563488f, TypeScript 81.6%, HTML 9.3%, CSS 9.1%](docs/languages.svg)](app/)

Try the **Bangladesh border demo** on the homepage before opening a personal file. You can pause playback and scrub through the route without creating an account.

> **Before you import:** Your browser reads the Timeline file and renders your exports locally. It requests map imagery and labels from EOX and OpenFreeMap. Tile requests can reveal approximate travel areas. [Read how data is handled](#privacy-and-data-flow).

**New in [v1.3.0](https://github.com/joynalbokhsho/WayFrames/releases/tag/v1.3.0)** · Longer films can now follow local trips more closely. Choose from five [Camera detail settings](https://github.com/joynalbokhsho/WayFrames/wiki/Camera-and-music#camera-detail) or leave **Auto** on to adapt framing to the film length.

## Screenshots

![WayFrames homepage with the Bangladesh demo map](docs/wayframes-hero.jpeg)

| Film editor | Travel statistics |
| :---: | :---: |
| [![Film editor](docs/wayframes-editor.jpeg)](docs/wayframes-editor.jpeg) | [![Travel statistics](docs/wayframes-travel-stats.jpeg)](docs/wayframes-travel-stats.jpeg) |
| Travel heatmap and recorded places | Travel profile |
| [![Travel heatmap and recorded places](docs/wayframes-heatmap.jpeg)](docs/wayframes-heatmap.jpeg) | [![Travel profile](docs/wayframes-travel-profile.jpeg)](docs/wayframes-travel-profile.jpeg) |

## Contents

- [Make your first film](#make-your-first-film)
- [Supported files](#supported-files)
- [Camera, route, and audio controls](#camera-route-and-audio-controls)
- [Video export](#video-export)
- [Personal statistics and downloads](#personal-statistics-and-downloads)
- [Privacy and data flow](#privacy-and-data-flow)
- [Run locally](#run-locally)
- [Configuration and deployment](#configuration-and-deployment)
- [How it works](#how-it-works)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

## Make your first film

1. **Export your location history.** Use the phone that recorded your trips. The [illustrated guide](https://wayframes.fun/#guide) has separate Android and iPhone instructions. Save the JSON somewhere you can find it.
2. **Choose your file.** Open WayFrames and select **Choose Timeline file**, or drag JSON files onto the upload area. The editor opens the most recent recorded year.
3. **Select a travel period.** Pick a year, **All time**, or **Custom** for an inclusive start and end date. This selection drives the video, personal statistics, and downloads.
4. **Preview the journey.** Set a title, duration, and aspect ratio. Use the scrubber, jump to a date, or select a recorded day in the travel calendar. Check the opening and ending for private locations.
5. **Save your work.** Choose **Download video** for an animated film, or scroll to **Save & share your journey** for images and reports. Keep the tab open until your download finishes.

### Example: one year in 60 seconds

Choose a year, set **Seconds** to **60**, and use **9:16** for a vertical story. In **Map and video settings**, set **Camera** and **Pacing** to **Cinematic**, **Route history** to **Last 7 days**, and **Bottom counter** to **Monthly**. The film covers the whole year. Older lines fade as the week moves forward, while the lower distance counter accumulates throughout each calendar month and resets at the next one.

| Setting | What it changes | Choices |
| --- | --- | --- |
| Travel period | Which records the project includes | A year, all time, or custom dates |
| Route history | How much of the past route remains visible | All routes, current day, last 7 days, last 30 days |
| Bottom counter | When the animated distance subtotal resets | Daily, weekly, monthly |
| Pacing | How the film moves through the selected distance | Cinematic, Reference or Even |

## Supported files

WayFrames accepts one or more JSON files. Extract any Takeout ZIP archive first. Google has used several formats over time, so coverage depends on the records inside the file.

| Input | What the importer looks for |
| --- | --- |
| Phone Timeline export | `semanticSegments` containing `timelinePath` points and timestamps |
| Legacy Records.json | A `locations` array with timestamps and coordinates in E7 units |
| Monthly Takeout files | `timelineObjects` with activity segments, endpoints, or simplified paths |
| Segment arrays | A top-level array of supported Timeline segments |

The importer sorts points by timestamp. Within a file, recorded Timeline paths take priority over activity endpoints. A file containing only visits may lack enough movement to draw a route.

<details>
<summary>Try a small synthetic input without using personal data</summary>

Save this example as `sample.json` and select it in the studio. It contains three illustrative points in London. Map providers will receive requests for that area.

```json
{
  "locations": [
    { "latitudeE7": 515074000, "longitudeE7": -1278000, "timestamp": "2026-05-01T09:00:00Z" },
    { "latitudeE7": 515050000, "longitudeE7": -1180000, "timestamp": "2026-05-01T09:12:00Z" },
    { "latitudeE7": 515060000, "longitudeE7": -1000000, "timestamp": "2026-05-01T09:30:00Z" }
  ]
}
```

E7 coordinates are decimal degrees multiplied by 10,000,000. This example has no transport labels, so its movement appears as unclassified.

</details>

## Camera, route, and audio controls

Open **Map and video settings** after importing a Timeline. Choose the aspect ratio first. **Camera** controls what fits in the frame. **Pacing** controls how much of the journey plays each second. You can change either independently.

| Camera | How it frames the journey | Try it for |
| --- | --- | --- |
| **Cinematic** (default) | Tracks nearby movement closely, widens for long trips and eases back in on arrival. The point can move within the frame to smooth out turns. | A year with local trips and long journeys |
| **Classic** | Uses the previous Follow camera. Pair it with Reference pacing for the earlier timing. | Matching an older film |
| **Centered** | Keeps the moving point in the middle as the map moves underneath. | Following a single route |
| **Custom** | Drag the preview or use the Horizontal and Vertical sliders to position the point in the exported film. | Leaving room for captions |
| **Overview** | Fits the whole selected route into a fixed view while the line advances. | Comparing distant destinations |

| Pacing | How it allocates time |
| --- | --- |
| **Cinematic** (default) | Balances distance, days with movement and geographic spread. Gives changes in map scale more time. |
| **Reference** | Uses the original WayFrames timing curve. |
| **Even** | Covers equal distances in equal time during the travel portion. |

### Camera detail

In **Map and video settings**, set **Camera** to **Cinematic** to reveal **Camera detail**. The same framing applies to the preview and downloaded video.

| Camera detail | When to use it |
| --- | --- |
| **Auto** (default) | Start here for mixed trips. Short films show more context. Longer films can follow individual streets and local trips more closely. |
| **Wide** | Keep more of the surrounding area visible than Auto, especially on intercity trips. |
| **Balanced** | Keep the original 60-second Cinematic framing at any duration. |
| **Close** | Follow the point more closely than Auto when exploring a city or commute. |
| **Ultra close** | Request the tightest framing for fine route details. The camera can still widen during fast travel. |

**Try it with the same journey.** Start at 60 seconds, pause on a local trip, then change **Seconds** to 300 and revisit the same date. Auto can now show a smaller area around the point. Switch to Balanced to compare the previous framing. Keep the aspect ratio and pacing the same for a fair comparison.

### Route, counters and recap

- **Route history** starts on **All routes**. Choose **Current day**, **Last 7 days** or **Last 30 days** to reduce overlapping lines. Older lines fade as the trail advances. The selected travel period still determines the film and reports.
- **Bottom counter** starts on **Monthly**. Choose **Daily**, **Weekly** or **Monthly** to reset the animated subtotal at the start of each day, Monday or month. The overall distance keeps accumulating.
- **Video insights → Final travel summary** is on by default. With Cinematic, the recap shows estimated cities and towns or recorded days, the longest day's distance when Distance is on, and active months. Turn it off for a simpler ending.

- **Map and route:** Choose Satellite, Dark, or Light. Pick Multi, Lime, Cyan, Gold, Orange, or Pink for the route. Reduce Line width and Glow on busy routes or turn off Place names to hide nearby labels.
- **Video insights:** Add available city and country information, travel mode and distance milestones. You can also show the date, switch to miles, or include a social handle in the outro.
- **Music:** Adventure is enabled by default. Choose Cinematic, Emotional, Horizon, Relaxing, or a custom audio file your browser can decode. Adjust the volume or turn music off. Short tracks crossfade when they repeat, and the film has opening and closing fades.
- **Playback:** Preview speed and zoom help you inspect the route. Set **Seconds** to change the exported duration. Moving the preview offscreen or leaving the tab pauses the preview and music. Returning resumes playback only if it was playing before.

## Video export

The default film is **60 seconds, 9:16, 1080p, 30 fps**. The editor accepts durations from 5 to 1,000 seconds.

| Preset | Resolution | Frame rate | Suggested use |
| --- | --- | --- | --- |
| Fast | 720p | 24 fps | Check framing and timing on a short export |
| Balanced | 1080p | 30 fps | Everyday sharing |
| Maximum | 1080p | 60 fps | Smoother motion on capable devices |

| Aspect ratio | 720p dimensions | 1080p dimensions |
| --- | --- | --- |
| 9:16 portrait | 720 × 1280 | 1080 × 1920 |
| 16:9 landscape | 1280 × 720 | 1920 × 1080 |
| 1:1 square | 720 × 720 | 1080 × 1080 |
| 4:5 portrait | 720 × 900 | 1080 × 1350 |

WayFrames checks browser encoding support. MP4 uses H.264 with AAC when music is enabled. The fallback is WebM with VP9 and optional Opus audio. Available codecs vary by browser and device. For the first export, try a recent desktop Chrome or Edge browser.

Rendering runs independently of preview playback. You can scroll or switch tabs while the export runs, although browsers can throttle or suspend background work. For films longer than 180 seconds, supported browsers can write directly to a file you choose. Otherwise, the completed file is buffered in memory. Long films at high resolution can need substantial memory and disk space.

## Personal statistics and downloads

Explore monthly distances, longest travel days, weekday and weekend totals, streaks, and year-by-year comparisons. Select a calendar day to replay it. The interactive map offers density, route, and coverage views. Use the month selector to explore a smaller part of the selected period.

### Reading the statistics

**Distance and activity.** The summary shows total and monthly distance, longest travel days, the weekday/weekend split, recorded days, active days, streaks, top week and month, and location points. The daily average uses recorded days; active days and streaks require more than 1 km of movement. Weeks begin on Monday.

**Heatmap and places.** Switch between Density, Routes, and Coverage, and use the month selector to narrow the map. Brighter density means more recorded points. Most recorded places ranks nearby towns and cities by distinct days, including pass-throughs; expand the list and the country, district, and town summary for more detail.

**Calendar and travel mode.** Brighter calendar squares indicate greater distance; empty squares have no records. Select a day to replay it. How you travelled uses Timeline activity labels, and unmatched segments remain unclassified.

**Travel profile and insights.** The profile highlights achievements from the imported records. Additional cards show the longest continuous route, matched travel time, longest place streak, first-recorded places, possible overnight stays, and the farthest place from the frequent area. These depend on the records available and are estimates, not a complete trip log.


### Share gallery

| Collection | Designs |
| --- | --- |
| Maps | Travel map, Heatmap, Route art |
| Travel patterns | Statistics, Calendar, Monthly report, Transport |
| Places and milestones | City explorer, Travel passport, Achievements |
| Stories and covers | Travel Wrapped, Video thumbnail |

Open a design for a live preview. Choose a title, one of four aspect ratios, and a Dark, Light, Neon, Minimal, or Satellite theme. PNG quality options are HD, Full HD, and 4K. The 4K option applies to still images. Travel Wrapped includes six slides, available separately or together. Compatible devices can also open the native share menu.

- **PDF** includes highlights, transport, nearby places, and monthly and yearly totals.
- **CSV** includes each recorded date, distance in the chosen unit, and active-day status.
- **Download all** bundles 17 images plus the PDF and CSV. If you hide locations, dates, or distance, the ZIP contains images only.

Image privacy controls apply to the gallery. Hiding locations substitutes charts for mapped routes and masks place names. Check custom titles, direct PDF and CSV downloads, and video settings separately before sharing.

### Interpreting the numbers

Distances are estimates from recorded points. GPS gaps, sparse recordings, and filtering can change totals. Gaps of two hours or more and very high speeds can break a route. Active days require more than 1 km of movement. A weekly subtotal begins on Monday.

Place matching uses nearby settlements and geographic boundaries. A city may be somewhere you passed through. Overnight stays are inferred from observations, and travel time depends on matched activity intervals. First visits are checked against earlier records in the imported history. These statistics are best used for personal storytelling.

## Privacy and data flow

On `wayframes.fun`, Google Analytics loads only after a visitor chooses **Allow**. It measures page views, engagement and completed renders (`video_render_complete`). Change this choice through **Analytics settings** in the footer. This is independent of the Redis counters. Other hosts and local builds skip the Google tag.

| Data | Where it goes |
| --- | --- |
| Timeline files, custom audio, titles, and handles | Processed in your browser. WayFrames reads the full file before you choose a period. |
| Satellite imagery and place labels | Your browser requests tiles from EOX and OpenFreeMap. Providers can see your IP address, tile coordinates, and request timing. Preloading can include nearby areas. |
| Town, district, and country lookup | Geographic datasets are downloaded from the site. Matching happens locally. |
| Cached imagery | IndexedDB stores export tiles by default. Tile keys can reveal map areas. Use **Map and video settings → Clear export tile cache** to remove them. |
| Public counters | When enabled, the studio sends a random browser ID for visits and a separate random event ID for completed renders. The event payloads exclude travel data. |
| Saved or shared media | Files go to your selected destination. A share target or cloud backup service may retain a copy. |

If an area must stay private from map providers, remove it from a copy of the file **before importing**. Hiding labels or clearing the cache cannot undo earlier network requests. For retention periods, browser storage, and contact details, see the [Privacy Policy](https://wayframes.fun/privacy/).

## Run locally

Install Git, Node.js 22.13 or later, and npm. Use the repository root for all commands. The studio and demo work without Redis, an API key, or a personal Timeline file. Internet access is needed for the external map layers.

```sh
git clone https://github.com/joynalbokhsho/WayFrames.git
cd WayFrames
npm ci
npm run dev
```

Open the local URL printed by Vite. Use the demo or import the synthetic example above to explore the editor.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install dependencies from the lockfile |
| `npm run dev` | Start the Vite server |
| `npm test` | Run import, route, counter, and audio regression checks |
| `npm run build` | Type-check with TypeScript and build the site into `dist/` |
| `npx vite preview` | Serve the production build locally after building |

The optional private regression runs only when both local fixture files are available. The standard checks work on a clean clone.

## Configuration and deployment

### Environment variables

All settings are optional for local use. To customize a deployment, copy [.env.example](.env.example) to `.env` in the repository root or set the values through your hosting provider.

```sh
# macOS or Linux
cp .env.example .env
```

```powershell
# Windows PowerShell
Copy-Item -LiteralPath .env.example -Destination .env
```

| Variable | Scope | Behavior |
| --- | --- | --- |
| `VITE_WEBSITE_URL` | Public, build time | Website credit on videos and images. Defaults to the deployed host. Set to `off` to hide it. |
| `REDIS_URL` | Server only | Connection URL for the optional standalone Redis database |
| `ANALYTICS_ENABLED` | Server only | Set to `false` to disable public counters |
| `ANALYTICS_TIMEZONE` | Server only | Date boundaries for visitor counts. Defaults to `Asia/Dhaka`. Weeks begin on Monday. |
| `ANALYTICS_COUNTRY_PROVIDER` | Server only | Country source for Realtime and new historical counts. Set to `vercel` (default) or `cloudflare`. |

For a custom credit, set `VITE_WEBSITE_URL=https://example.com/travel`. The watermark reads **© example.com/travel**. Query strings and fragments are dropped. Restart Vite or rebuild after changing public variables. Treat every `VITE_` value as public. Keep Redis credentials in server-side settings.

### Deploy on Vercel

1. Import the repository with the project root set to the repository root. This includes the Vite configuration and the `api/` functions.
2. Use `npm ci` to install, `npm run build` to build, and `dist` as the output directory.
3. For public counters, configure a standalone Redis instance and add `REDIS_URL` to the production environment. Choose a reporting timezone if needed.
4. Deploy and check the homepage, `/privacy/`, and `/terms/`. Try a short export and verify your website credit.

The counter endpoints run when Redis is configured, analytics are enabled, and `VERCEL_ENV` is `production`. The studio skips counting on localhost. Preview deployments can therefore show the editor without public statistics.

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/visit` | POST | Record a browser visit and deduplicate daily, weekly, and all-time counts |
| `/api/render` | POST | Count a completed render with a separate event ID |
| `/api/stats` | GET | Read aggregate visitor and render totals |
| `/api/realtime` | GET | Read the last 30 minutes of visitor counts by country |

Use **Realtime** (default), **Today**, **This week** or **All time** to change the map, counts and percentages. The three historical views use the first known country per browser for each period. Weeks begin on Monday in the reporting timezone. Earlier visitors without country data appear under Unknown until they return. The `countryPeriods` field on `/api/stats` contains these three breakdowns under `today`, `weekly` and `total`.

**Live around the world** appears below the visitor cards. Visible tabs refresh once per minute. Redis counts each browser ID once using its latest network country. The public API returns aggregate counts only. GET responses can be cached for 15 seconds. Network location, browser storage and different consent rules can produce different counts from GA4.

### Switch the country source

Keep `ANALYTICS_COUNTRY_PROVIDER=vercel` for direct visits to a Vercel domain. This uses [Vercel’s country header](https://vercel.com/docs/headers/request-headers#x-vercel-ip-country).

For a custom domain proxied through Cloudflare, enable [CF-IPCountry](https://developers.cloudflare.com/fundamentals/reference/http-headers/#cf-ipcountry) on requests to the origin. Restrict direct origin access so clients cannot supply their own country header. Set `ANALYTICS_COUNTRY_PROVIDER=cloudflare` in the Vercel production environment and redeploy. The API still runs on Vercel and uses the same Redis database. No Cloudflare API key is needed.

Only the selected provider is read. Missing or invalid headers, Cloudflare's `XX` and `T1`, and unsupported provider names appear as Unknown (`ZZ`). Existing historical assignments stay unchanged. Realtime updates as browsers refresh.

### Static hosting

Serve the contents of `dist/` at the root of an HTTPS site. Preserve the generated assets and the legal pages’ directory structure. Static hosting supports the editor, reports, and video export. Public counters require the server endpoints and Redis.

If you host a fork, update the site name, attribution, contact links, privacy disclosures, and source links to match your installation. Keep API secrets and private files outside the published directory.

## How it works

WayFrames uses React, TypeScript, and Vite. The browser parses files in a worker, calculates the journey, and draws the animation on a canvas. Preview and export share the route and camera logic. Export uses WebCodecs and Mediabunny, with a separate worker on supported devices.

| Area | Start here |
| --- | --- |
| Studio controls and playback | [main.tsx](app/main.tsx) |
| File parsing and route calculations | [import.ts](app/import.ts), [story.ts](app/story.ts) |
| Camera, route drawing, and overlays | [render.ts](app/render.ts), [preview.ts](app/preview.ts) |
| Imagery, map detail, and cache | [maps.ts](app/maps.ts), [detail.ts](app/detail.ts), [tileStore.ts](app/tileStore.ts) |
| Place matching and personal statistics | [geography.ts](app/geography.ts), [insights.ts](app/insights.ts), [TravelStats.tsx](app/TravelStats.tsx), [TravelInsights.tsx](app/TravelInsights.tsx) |
| Image gallery and reports | [ShareGallery.tsx](app/ShareGallery.tsx), [cards.ts](app/cards.ts), [report.ts](app/report.ts) |
| Soundtrack, encoding, and downloads | [music.ts](app/music.ts), [export.ts](app/export.ts), [engine.ts](app/engine.ts), [encodeWorker.ts](app/encodeWorker.ts) |
| Optional activity counters | [PublicStats.tsx](app/PublicStats.tsx), [API functions](api/), [counters.js](server/counters.js) |
| Tests and builds | [verify.mjs](verify.mjs), [vite.config.js](vite.config.js) |

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No usable routes | Extract the ZIP, choose the JSON files, and widen the period. Check for timestamped movement points. |
| Missing imagery | Check network access to the map providers and select **Retry**. If necessary, clear cached tiles and try again. |
| Preview stops while reading the report | Scroll the preview back into view and focus the tab. Press Play if you paused it manually. |
| No music | Check Background music, volume, and the selected file. Press Play after interacting with the page. |
| MP4 downloads as WebM | The selected video or audio codec may be unavailable. Try the Fast preset in a current desktop browser. |
| Long export fails | Try a shorter period or duration, lower the resolution or frame rate, and check memory and disk space. |
| Failed to fetch a dynamically imported module | A deployment may have replaced assets while the tab was open. Save any finished work, reload the studio, and reselect the file. |
| No public counters | Check production environment variables, Redis connectivity, and the API deployment. Local runs skip analytics. |

## Contributing

1. Fork the repository and create a focused branch.
2. Reproduce the issue with the demo or synthetic data. For a bug report, include the browser, device, steps, expected result, and actual result.
3. Run `npm test` and `npm run build`. For visual changes, check both a phone-width layout and a desktop layout. For rendering changes, inspect a short downloaded video.
4. Review the diff for personal data and open a pull request explaining the change and how you tested it.

Keep Timeline files, personal routes, unredacted screenshots, generated media, and credentials out of commits, issues, and pull requests. For security or privacy concerns, use the [maintainer’s profile](https://github.com/joynalbokhsho) to arrange a private contact channel before sending details.

## License

Copyright © 2026 Joynal Bokhsho and WayFrames contributors.

WayFrames is free software. You can use, study, modify and redistribute its original code under the [GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`). It is provided without warranty, including any implied warranty of merchantability or fitness for a particular purpose. See the full license for details.

[Project repository](https://github.com/joynalbokhsho/WayFrames) · [GNU AGPLv3 text](https://www.gnu.org/licenses/agpl-3.0.html)

When distributing copies, preserve the copyright and license notices, identify your changes and their dates, and meet the corresponding source requirements. If you modify WayFrames and let users interact with it over a network, prominently offer those users the corresponding source of your running version at no charge. See sections 5, 6 and 13 of the license.

For deployments, point the source links in the footer and terms at a publicly accessible copy matching the deployed revision, including build scripts and changes. Verify access while signed out. Keep credentials, private location files and generated exports outside the source distribution.

### Assets and third-party notices

- The live map uses Natural Earth via world-atlas and locally hosted [flag-icons](https://github.com/lipis/flag-icons) ([MIT license](app/public/flag-icons-LICENSE.txt)).

- User Timeline files, uploaded audio and personal data remain under their owners’ rights. Creating a video or report does not by itself apply the software license to it.
- The bundled WayFrames soundtracks are provided for use in travel videos. The software license covers the code. For standalone redistribution of the recordings, contact the maintainer.
- Satellite imagery uses [EOX Sentinel-2 cloudless](https://cloudless.eox.at/) with modified Copernicus Sentinel data 2016, recoloured under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Preserve attribution and indicate changes.
- Map labels use [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [OpenMapTiles](https://openmaptiles.org/) and [OpenFreeMap](https://openfreemap.org/). Follow their data licenses and service terms.
- Place estimates use [GeoNames](https://www.geonames.org/) via cities.json (CC BY 4.0) and [Natural Earth](https://www.naturalearthdata.com/) boundaries via world-atlas (ISC).
- Montserrat is distributed under the SIL Open Font License 1.1. Mediabunny uses MPL 2.0. Other dependencies retain their respective licenses. Consult the installed packages for license texts and attribution notices.
