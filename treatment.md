# NOTHING™: film treatment

Replaces the open campus in `PRD.md`. Status: **for approval, not built.**

## The idea

NOTHING manufactures nothing. Other companies add. This one takes everything away, to a very high standard, and sells what is left: silence, darkness, and a sealed cubic metre of empty space.

The site is a film about them that you scroll through. It is shot like a car commercial and never admits it is funny. Now and then it hands you the controls.

## The world

A single concrete building, far too large, standing in black water at dusk. Nothing else for miles. Inside: board-marked concrete, polished stone, dark steel, and very little light, placed carefully.

## The film

| Scroll | Scene | What you see | What you can do |
| --- | --- | --- | --- |
| 0% | Arrival | The monolith across still water, one lit slot. *Welcome. We've been expecting you.* | Scroll |
| 10% | Causeway | Low and slow over the water towards the slot | |
| 20% | The door | A nine-metre slab of concrete pivots without a sound | |
| 30% | The hall | A vast nave, one shaft of light, dust in the air | Look around |
| 40% | The extractor | A machine around a one-metre glass cube, filmed close | **Turn the ring.** Dust, then light, then sound leaves the cube |
| 60% | The vault | A wall of steel drawers, each holding a different nothing | **Open drawers, lift out and turn the contents** |
| 75% | The quiet room | The finished product at room scale: no light, no sound, one edge to find | **Look around** |
| 90% | The reveal | A launch-film pedestal. A perfect box opens on a perfect box | **Open it** |
| 100% | Departure | The camera pulls up and out over the water. The building isn't there | Start again |

The ending is the point: you have just been shown round nothing.

## Rules

**Scroll**
- Scroll moves the camera along a set path, forwards and backwards, with a little smoothing.
- At an interactive moment the path slows and a prompt appears. Scrolling on always works, so nobody gets stuck.

**Perspective**
- Each scene has a default, and a switch appears only where both views work: the causeway, hall and vault.
- Third person shows a figure in a long dark coat, mostly from behind or against the light. Both views follow the same path, so switching never loses your place.

**Look**
- Scanned materials, real-world scale, and lighting calculated in advance in Blender.
- Restrained depth of field and film grain. No neon, game HUD, low-poly shapes or cards.

**Access**
- Works by keyboard. With reduced motion, the camera cuts between still shots instead of travelling.
- Sound is off until you turn it on.

## How it's made

- Keep: Next.js, the single persistent canvas, Zustand, the quality tiers, and the interaction and dialogue systems.
- Add: GSAP ScrollTrigger for the timeline, and Blender run by scripts in the repo, so every model can be rebuilt.
- Remove: the campus, free walking, the game HUD, and Rapier unless a scene needs it.
- Pre-calculated lighting also makes the page cheaper to run than live shadows.

## First milestone: one finished room

Build **the hall and the extractor** only (30–55%), to final quality, with scroll, one interaction and the perspective switch.

It passes if a still from it could be mistaken for an architectural photograph at first glance, and it holds 60 FPS on this Mac when the Mac isn't overheating. If it fails, we change the approach before building seven more scenes.

## Risks

- **The human figure** is the hardest thing to make real. The first room uses a simple coated figure in shadow. If it breaks the illusion, the film works without it.
- **Download size** grows with realism. Target: under 15 MB before the first scroll, the rest loading ahead of the camera.
- **Rendering time** on this Mac is unknown until the first bake.
- **The name:** Nothing Technology already trades as "Nothing". Check the trademark before launch.
