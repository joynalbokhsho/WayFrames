# Maps Timeline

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
