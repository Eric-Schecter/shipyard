# Shipyard

[Launch the WebGPU demo](https://eric-schecter.github.io/shipyard/)

Generate repeatable spacecraft from a seed. Choose a hull or grow one freely, then adjust symmetry, proportions, surface detail, and armor color. Drag to rotate, switch on auto-orbit, save a favorite, or export the ship as a single glTF file.

![The Ark carrier taking shape as a scan reveals its armor](docs/generation.gif)

[Compare all seven presets from the same camera angle](review/preset-fleet-seven.jpg)

## Run locally

- **Web:** From the project root, run `sh tools/install-nova-web.sh`, then `python3 tools/serve.py`. Open [localhost:8438](http://127.0.0.1:8438/) in a WebGPU-capable browser.
- **Desktop:** After installing the Web SDK above, run `npm install` and `npm start` in `desktop/web-shell`. On macOS, run `tools/build-web-desktop.sh` from the project root to build the app bundle.
- **Presets:** To rebuild the bundled meshes and particle silhouettes after editing the generator, run `node tools/bake-web-presets.mjs` from the project root.

A progress bar tracks the initial geometry engine download. Later visits can reuse the cached engine. Presets change proportions and symmetry directly on the mesh, while custom hulls use OCCT.

## Dependencies and reference

Open CASCADE Technology (OCCT), via OpenCascade.js, lofts and triangulates the hull. Nova Web SDK 0.10.43 renders it with WebGPU. Electron 45.0.0 hosts the same interface on desktop. The separate native preview in `desktop/main.cpp` uses CMake, the Nova C++ SDK, and SDL3.

The procedural design draws on [SpaceshipGenerator](https://github.com/a1studmuffin/SpaceshipGenerator).
