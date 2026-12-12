# Lucky Factory: After Dark
Launch from Rooms in Boop. This self-contained cabinet is loaded on demand in an iframe. Cabinet prizes never use tickets or write to shared discoveries. The shelf uses its own browser storage; private standalone Site shelves do not sync to the app.

From this directory: `npm ci`, `node src/marble.test.js`, `node src/rewards.test.js`, `node build.mjs`.
Copy `dist/index.html` to `../../public/lucky-factory/index.html`, then run the normal Boop build. Commit the source and bundle together. Dependencies are pinned and isolated from Boop.

Two controllable track switches give four different glass routes. The tube-guided simulator uses player input only for gate selection; arc length, slope, damping, and rolling rotation drive travel. Older peg-course physics is kept for reference/regressions and is no longer the active track.

New prizes combine a random base with a variable-length assembly. Complete recipes have no fixed length ceiling; inventory sprites preview a finite portion. Storage is bounded by the browser. Mix in finds adds details from up to 100 find names locally; those names never go to the art service.

For signed-in players in Boop, a newly landed sprite requests artwork via the same-origin shell and Cloudflare-only endpoint, with the existing atomic budget guard. No credentials go into the iframe, nothing is automatically retried, and the local placeholder is explicitly labeled if Cloudflare is unavailable. The standalone Site uses the local art generator.
