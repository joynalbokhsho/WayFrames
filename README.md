# WayFrames

WayFrames turns a Google Maps Timeline export into a travel film and personal reports in your browser.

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

## Video website credit

Set `VITE_WEBSITE_URL=https://example.com` in the project-root `.env` or your hosting provider's build environment. Restart Vite or rebuild and redeploy after changes. The preview and newly rendered videos display **© example.com** above the map credits. A URL path is preserved. Query strings and fragments are omitted. The text is part of the image and cannot be clicked.

Leave the value blank to use the deployed host automatically (hidden during development), or set it to `off` to disable. Only use public values. Local `.env` files are excluded from Git and Vercel uploads.

Run locally with Node 22.13+ and npm. Install dependencies with `npm ci`, start the development server with `npm run dev`, run local checks with `npm test` and build with `npm run build`. Publish only the generated `dist/` directory over HTTPS.

## Make a travel film

Open localhost in desktop Chrome or Edge. Choose a phone Timeline JSON export. The latest year opens automatically. Select another year, All time or Custom to change the period. For the reference look use 40 seconds, 9:16, Satellite, Reference pacing, Multi routes, Follow, 1080 and 30 fps. Enter your optional Instagram handle for the corner mark and outro. Wait for map loading to finish before downloading. Keep the tab open. The browser may offer WebM if H.264 is unavailable.

Drag the preview to inspect the map. Zoom, playback speed and the scrubber are for inspection. The exported video follows the chosen automatic camera. The Reference option interpolates normalized progress from the supplied video. Even uses constant distance per frame. Neither copies frames from an existing video.

## Data and limitations

The file is read in a browser worker. Timeline paths are preferred. Legacy Records and activity exports have basic fallback support. Recording gaps of two hours or more and speeds of at least 900 km/h break a path. GPS jumps and movements under 2.5 metres are filtered for rendering. Active days count days above 1 km before small movement filtering. The estimates can miss flights and sparse recordings. Labels and map detail depend on tile availability. Long high-resolution exports can exhaust browser memory.

EOX and OpenFreeMap receive requests for regional imagery and place names, revealing approximate map areas. Files and encoded frames stay local. Review the result for sensitive places before sharing. Keep personal files out of app/ and dist/. Do not distribute the private test folder or original inputs. The private regression in verify.mjs expects the original local test fixture when present. Review provider licensing and attribution before public launch.
