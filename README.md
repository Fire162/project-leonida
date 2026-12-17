# Project Leonida · Coastline

An original, playable 3D coastal arcade sandbox. The starting district is built for close-up play, with a larger procedural coastal map to explore. This is a prototype, not a commercial game or an official GTA project.

## Play

Open the released `Project-Leonida.html` in a current browser with WebGL. It is self-contained; the browser does not need a game server. If your browser does not open downloaded HTML directly, serve the exported `dist/` directory:

```bash
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Then open `http://localhost:4173`.

- **WASD / arrows:** walk or steer. **Space:** jump or brake. **Shift:** sprint or ascend in a helicopter. **Ctrl / C:** crouch or descend.
- **F:** try the sports car near the starting spot, or exit the current ride. **V:** change the camera.
- **Tab**, with the game canvas focused: swap the two characters. **E:** enter locations and interact with jobs or puzzles. **P:** open the phone.
- **Drag the canvas** to look around, or double-click it to capture the mouse on desktop. Press **Escape** to release. On touch screens, use the movement pad and action buttons.

The phone includes the map, character and economy screens, and a dialer. Try **#6666#** for Moon Gravity, **#7777#** for a sports car, **#8888#** for a helicopter, or **STORM** for a weather change. The guide in the phone lists more supported codes. Game pursuit and access challenges use fictional rules; there are no real weapon or entry instructions.

## Waterfront contracts

Find **Nia** at the amber diamond just ahead of the starting spot. Press **E** (or **Interact** on touch) to start **Harbor Lights**, make two light checks, then report to **Sol**. That unlocks **Last Call Courier**, a timed two-stop delivery. The next objective is marked on the HUD and map. The jobs pay $220 and $360, once per session. Reloading starts a fresh session.

Sidewalk residents have different paces and routines. They make room when you approach, pause at intervals, and hurry in the rain. The walkthrough and courier jobs are optional; free roam and interior contracts still work.

## Marina Loft

Marina Loft is the house just east of spawn. Walk to the porch and press **E** (or **Interact** on touch) to enter. The furnished apartment has separate living, kitchen, bedroom and bathroom spaces. Switch the reading lamp beside the living area, rest at the bed to refill health and stamina, or use the front door to return to the street. The apartment starts in first person; **V** changes camera view.

## Develop

Node.js 22.12+ is recommended. Install and run:

```bash
npm ci && npm run dev
```

Verify, build and produce the offline file:

```bash
npm run verify && npm run pack:standalone
```

The project uses Three.js, TypeScript, Vite and Rapier where the world needs rigid-body effects. Models, materials and sounds are generated in code. There are no external art downloads or runtime accounts. The runtime uses a typed Event Bus, a shared state snapshot, bounded fixed ticks, and independently owned modules under `src/`.

- [Architecture and event contracts](docs/architecture.md)
- [Asset and scope notes](docs/assets-and-scope.md)
