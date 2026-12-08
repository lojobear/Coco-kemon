# Lucky Factory: After Dark
Launch from Rooms in Boop. The machine is a self-contained HTML bundle, loaded on demand in an iframe. It never contacts a sprite API, uses tickets, reads Boop storage, or writes into shared discoveries. Its local shelf uses a separate key. Private standalone Site shelves are on another origin and do not sync.

From this directory: `npm ci`, `node src/rewards.test.js`, `node src/physics.test.js`, `node build.mjs`.
Copy the generated `dist/index.html` to `../../public/lucky-factory/index.html`, then run Boop's normal build. Commit the source and bundled HTML together. The pinned esbuild/Three.js/Cannon dependencies are isolated from Boop.

Optional Mix in finds sends up to 100 trimmed discovery names locally to the same-origin iframe. The game always retains surprise pulls and does not use names until the switch is checked. For new prizes, a random base and extensions combine with an arbitrary-precision build sequence; the complete recipe has no fixed length cap, while the sprite previews a finite portion at icon resolution. The local browser's quota still limits how many finds can be saved.
