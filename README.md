# WayFrames

[Open WayFrames](https://wayframes.vercel.app/) · [Privacy Policy](https://wayframes.vercel.app/privacy/) · [Terms and Conditions](https://wayframes.vercel.app/terms/) · [AGPL-3.0-only](LICENSE)

WayFrames is an open-source travel film studio. Turn your Google Maps Timeline into an animated journey, explore your travel statistics and create shareable maps. Your Timeline and custom music are processed in your browser.

## Make a travel film

1. Export your Timeline from your phone. The [export guide](https://wayframes.vercel.app/#guide) covers Android and iPhone.
2. Choose the JSON file in WayFrames. Select a year, all time or a custom date range. The editor starts with the latest recorded year.
3. Preview the route. Choose Follow, Centered, Custom or Overview. Custom lets you position the moving point by dragging it or using sliders.
4. Choose a duration between 5 and 1,000 seconds, an aspect ratio, a route style and an optional soundtrack. The default is a 60-second portrait film at 1080p and 30 fps.
5. Select **Download video** and keep the tab open until the export finishes. The browser can fall back to WebM when MP4 encoding is unavailable.

The selected period also controls the heatmap, calendar, travel statistics and report gallery. Download individual images, a PDF, a CSV or a ZIP. Review the full route, place names and any custom text before sharing.

## Run locally

Use Node.js 22.13 or later and npm. From the project root, run these commands.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm test` for regression checks and `npm run build` to type-check and produce the site in `dist/`. The automated checks work without personal location history. Use a recent browser with WebCodecs support for video exports.

## Hosting and settings

Deploy the Vite build over HTTPS. Static hosting serves the studio and legal pages. The optional public visitor and render counters use the functions in `api/` on Vercel and a standalone Redis instance.

For local configuration, copy [.env.example](.env.example) to `.env`. For hosted builds, set the variables in your hosting provider’s settings. Restart Vite or rebuild after changing public values.

| Variable | Purpose |
| --- | --- |
| `VITE_WEBSITE_URL` | Public credit on videos and images. Defaults to the deployed host. Set to `off` to hide it. |
| `REDIS_URL` | Server-only connection URL for public counters. Keep this secret. |
| `ANALYTICS_ENABLED` | Set to `false` to disable counters. |
| `ANALYTICS_TIMEZONE` | Calendar boundaries for counters. Defaults to `Asia/Dhaka`. Weeks start on Monday. |

Counters run only in Vercel production with Redis configured. For an independent installation, update the site identity, contact information, privacy disclosures and source links to match your service.

## Data and limitations

The studio reads Timeline paths in a browser worker. It also supports some legacy Records and Takeout formats. EOX and OpenFreeMap receive tile requests that can reveal approximate travel areas. Cached export tiles can be cleared in **Map and video settings**.

Distances are estimates. Gaps of at least two hours and speeds of at least 900 km/h break a path. The renderer filters small movements and some GPS jumps. An active day has more than 1 km of movement. Nearby cities can include places you passed through. Long high-resolution exports depend on available memory, storage and browser support.

## Contributing

Use synthetic routes or the included Bangladesh border demo to reproduce issues. Include browser and device details, steps to reproduce and the expected result. Run the checks above before submitting changes. Keep private Timelines, screenshots with personal locations, credentials and generated exports out of issues and pull requests. For sensitive concerns, use the [maintainer’s profile](https://github.com/joynalbokhsho) to arrange a private contact channel.

## License

Copyright © 2026 Joynal Bokhsho and WayFrames contributors.

WayFrames is free software. You can use, study, modify and redistribute its original code under the [GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`). It is provided without warranty, including any implied warranty of merchantability or fitness for a particular purpose. See the full license for details.

[Project repository](https://github.com/joynalbokhsho/WayFrame) · [GNU AGPLv3 text](https://www.gnu.org/licenses/agpl-3.0.html)

When distributing copies, preserve the copyright and license notices, identify your changes and their dates, and meet the corresponding source requirements. If you modify WayFrames and let users interact with it over a network, prominently offer those users the corresponding source of your running version at no charge. See sections 5, 6 and 13 of the license.

For deployments, point the source links in the footer and terms at a publicly accessible copy matching the deployed revision, including build scripts and changes. Verify access while signed out. Keep credentials, private location files and generated exports outside the source distribution.

### Assets and third-party notices

- User Timeline files, uploaded audio and personal data remain under their owners’ rights. Creating a video or report does not by itself apply the software license to it.
- The bundled WayFrames soundtracks are provided for use in travel videos. The software license covers the code. For standalone redistribution of the recordings, contact the maintainer.
- Satellite imagery uses [EOX Sentinel-2 cloudless](https://cloudless.eox.at/) with modified Copernicus Sentinel data 2016, recoloured under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Preserve attribution and indicate changes.
- Map labels use [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [OpenMapTiles](https://openmaptiles.org/) and [OpenFreeMap](https://openfreemap.org/). Follow their data licenses and service terms.
- Place estimates use [GeoNames](https://www.geonames.org/) via cities.json (CC BY 4.0) and [Natural Earth](https://www.naturalearthdata.com/) boundaries via world-atlas (ISC).
- Montserrat is distributed under the SIL Open Font License 1.1. Mediabunny uses MPL 2.0. Other dependencies retain their respective licenses. Consult the installed packages for license texts and attribution notices.
