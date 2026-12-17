# NOTHING™: build notes

One section per module: what it does, where it lives, and what to know before changing it.
The film's plan is in `treatment.md`. `PRD.md` is the original campus brief.

**Status**
- `/` is the scroll film. Two places are built: the hall with the extractor, and the white vault inside the void. The other scenes in `treatment.md` are not.
- Live at https://nothing-company.vercel.app. `vercel deploy --prod` updates it.
- `/campus` is the earlier walk-around prototype, kept for reference. Modules 1 to 11 describe it.

## Run it

| Command | Does |
| --- | --- |
| `pnpm dev` | Dev server at http://localhost:3000 |
| `pnpm test` | Wall, dialogue and saved-data tests |
| `pnpm typecheck` | TypeScript check |
| `pnpm build` then `pnpm start` | Production version. Use this one to judge speed |

## The film (`src/film`)

| File | Does |
| --- | --- |
| `room.ts` | The hall as plain boxes, plus the sun and sky. Read by both the light tool and the renderer |
| `path.ts` | Where the camera and visitor are at each point in the scroll |
| `script.ts` | Every word on screen, and when it shows |
| `Film.tsx` | Camera, controls, titles, quality levels, and `Warm`, which gets shaders and models ready |
| `scroll.ts` | Lenis and GSAP: the one clock that moves the scroll and then draws the picture |
| `Draft.tsx` | The opening: the hall drawn in dust as it loads, put together, then made real |
| `Loading.tsx` | The figure, the line and the task while loading. Also sent by the server, so it shows at once |
| `Hall.tsx` | Concrete, floor reflections, sky, sun and dust |
| `Machine.tsx` | The extractor: three rings, the cube, the stone halo, and the void's size and place |
| `Traveller.tsx` | The hooded figure: stride, swinging cloak, staff and lantern |
| `Wonders.tsx` | The stone giants, floating rubble and rain |
| `Vault.tsx` | The white place inside the void: the brain, heart and eye (`RELICS`), the fourteen floating things (`THINGS`), their materials (`LOOKS`), and the word dust |
| `Eater.tsx` | "What should we take away?" Words stay on the page and are never sent or stored |
| `Lens.tsx` | Haze, the void bending light, focus, bloom, colour and grain |
| `sound.ts` | Generated room tone, off until switched on |

- **Controls:** scroll to move, hold E or drag the ring at the machine, V to switch perspective in the first half.
- **After changing `room.ts`**, run `node tools/light.ts 96` to recalculate the light. It took 11 minutes on an overheating Mac. Use `24` for a quick preview.
- **Loading:** `assets.ts` hands out empty shells, so the whole scene exists at once and its shaders compile while files download. `fill` then puts the real data in. `Draft.tsx` shows each piece when its files are in (`NEEDS`), and its words are `tasks` in `script.ts`.
- **Opening:** `opening` in `state.ts`. `fly` moves the camera in from outside, and `front` is how many metres away the real picture starts. Scrolling is locked until it ends. Trying to scroll speeds it up.
- **Scroll** runs 0 to 1 and is split by `SPLIT` in `state.ts`: `film.p` is the hall, `film.v` the vault. `script.ts` counts 0 to 1 for the hall and 1 to 2 for the vault.
- **Models:** run these in order. Blender must be 4.2, the last version that supports this Mac's graphics card. Here that is `/Applications/Blender 2.app`.
  1. `node tools/sculpt.ts` makes the giants, the heart, and the bare body.
  2. `"/Applications/Blender 2.app/Contents/MacOS/Blender" -b --factory-startup -P tools/blender/traveller.py` drapes the cloth. It takes several minutes. Set `FILM_CACHE` to a folder to reuse finished pieces.
  3. The same command with `tools/blender/machine.py` makes the machine, halo, rubble and lantern, and with `tools/blender/artifacts.py` the brain, the eye and the fourteen things in the vault. Add `-- picture.png` to any of them for a preview.
  4. The same command with `tools/blender/lighten.py`, always last. It removes detail nobody can see: the hall went from 1.8 million triangles a frame to just under 1 million.
- **New vault object:** add a function to `artifacts.py`, list it in `THINGS` there, rerun it, then add it to `THINGS` in `Vault.tsx`.
- `node tools/textures.mjs <folder>` converts the scans.
- **Gotcha:** never hide a light. Changing the number of lights makes the browser rebuild every shader. `Warm` in `Film.tsx` compiles them all and draws each once, out of sight. It must use the same lights, attributes and targets as the real thing, or the browser builds a second version and the opening freezes.
- **To do:** rerun `node tools/light.ts 96`. The giants were added to `room.ts` after the last bake, so walls and floor do not yet carry their soft shadows.
- **Not checked yet:** real phones, Firefox and Safari.
- **Credits:** Concrete Wall 007, Concrete Floor 02, Metal Plate 02 and Kloppenheim 06 (Pure Sky), all from Poly Haven, CC0.

## Module 1: App shell (`src/app/campus`)

- `page.tsx` shows the entry screen at once and loads the 3D code behind it.
- `Experience.tsx` checks for WebGL 2, then mounts the world and the interface. If either fails, `Plain.tsx` shows a text version.
- Rendering stops while paused and restarts on resume.

## Module 2: Player (`src/engine/player`)

- `PlayerBody.tsx` is the physics body: a capsule moved at a fixed 60 steps a second. Walk 3.3 m/s, run 6.6 m/s, steps up to 0.36 m.
- `player.ts` holds the live position, speed and seat. It is a plain object, not React state, because it changes every frame.
- **Gotcha:** hidden moving parts must stop well below the floor. The secret panel first stopped 5 cm under it and the character stuck in the doorway.

## Module 3: Camera (`src/engine/camera`)

- One camera on a boom. First person is the same boom pulled in to zero, so switching cannot move the player.
- The boom shortens when a wall is in the way.
- `rig.focus` frames a conversation. `rig.cinematic` blends from the entry view to the player.

## Module 4: Input (`src/engine/input`)

- Keyboard, mouse and scroll-to-zoom. If the browser refuses to capture the mouse, dragging still looks around.
- Losing the mouse pauses the game, except in the first 0.4 s, when it means the browser refused the capture.

## Module 5: Interaction (`src/engine/interaction`)

- Any object becomes interactive with `useInteractable({...})`, the interface from PRD 6.4.
- The target is the nearest object within reach that the visitor is facing.

## Module 6: Quality (`src/engine/quality`)

- Low, medium and high set resolution, shadow detail and water reflection.
- Automatic starts at medium, drops below 46 FPS and climbs above 56. It never returns to a level that failed.

## Module 7: Building kit (`src/world/kit`)

- `build.tsx`: the `Builder` collects boxes, cylinders and walls, then draws one mesh per colour. It creates the collision shapes from the same data.
- `wall.ts`: walls with doors, windows and arches.
- `materials.ts`: the palette, plus plaster grain, paving joints and soft corner shading. Rooms listed in `plan.ts` get their own light level.
- `Figure.tsx`: every person. Animated from speed alone. The `ghost` option casts a shadow without being visible, which is how the monument works.
- `Sign.tsx`, `Water.tsx`: lettering and the pool.

## Module 8: Campus (`src/world/campus`, `src/world/sky`)

- `plan.ts` holds every shared position, in metres. South is +Z.
- `Forecourt.tsx`: pool, rose wall, staircase, monument, tree, bench and skyline.
- `Headquarters.tsx`: arcade, doors, lobby, receptionist and archive.
- Speed: the invisible statue is baked into one mesh, and small lobby objects are only drawn within 18 m of the front doors.
- `Sky.tsx`: sky and sun. The sun is fixed and lights the skylight patch on the history wall.

## Module 9: Content (`src/content`)

- All the writing: conversations, documents, location names and prompts. Edit the words here without touching the 3D code.
- The tests fail if a conversation has a broken link, an unreachable line or no way out.

## Module 10: Interface (`src/ui`)

- Entry screen, HUD, prompt, conversation, documents and pause menu, all in `Interface.tsx`. Styles are in `src/app/campus/campus.css`.

## Module 11: State and saving (`src/state`)

- `game.ts` is the single store: mode, location, conversation, doors and settings.
- `save.ts` keeps settings and discovered places in the browser. Every field is checked when loaded.

## Still to build

The remaining scenes in `treatment.md`: arrival, causeway, door, vault, quiet room, reveal and departure.

## Open points

- **Name:** Nothing Technology, the phone maker, already trades as "Nothing". Check the trademark before a public launch.
