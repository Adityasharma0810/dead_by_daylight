# The Abandoned Sanatorium

The built-in OpenAI image generation tool produced the original title plate. The frontend loads `apps/web/public/media/sanatorium.webp` directly at `/media/sanatorium.webp`. It is a compressed 16:9 background, separate from the playable 3D environment.

## Generation prompt

Use case: stylized-concept, photorealistic cinematic environment.
Asset type: full-bleed 16:9 widescreen landscape background plate for the title screen of an original photorealistic premium survival horror game. Generate artwork ONLY. Absolutely no text, letters, icons, UI, graphic overlays, logo, borders or watermarks.
A stunningly atmospheric night shot, like a frame from a high budget live action folk horror film. A menacing, large, solitary human stalker stands in the RIGHT FOREGROUND in a rain-soaked forest, viewed from behind in slight three-quarter profile, watching an enormous derelict early 20th-century gothic stone sanatorium further down a muddy road. His head turns slightly to the left. He wears a battered heavy charcoal oilskin coat with a high collar and a short tattered layered rain cape over the shoulders, leather belts, dark gloves, and a very distinctive original frightening fitted rusty dark iron medical head restraint with leather straps, buckles and metal rivets enveloping his entire head like a crude asylum mask, NO hair. Human proportions. His right arm hangs down, gripping an old heavy long steel surgical bone saw, lowered at his side. Subtle rusty red blood. Extremely tactile rough metal, rain-beaded wet leather texture, textured highlights. A powerful haunting dark silhouette with beautifully detailed icy silver rim lighting against a luminous pale mist bank.
Precise framing: wide 16:9. Place the stalker's head at x=78%, y=21% of canvas, show from head to mid thigh, body spans the right third and extends off bottom edge. Do not cut off head. The looming old hospital is very visible in the MIDDLE DISTANCE around x=55%, y=47%, with pitched roofs, a central clock tower, broken windows, a few glowing deep amber and red windows and two glowing red emergency lamps at its entrance. A muddy path with water puddles catches thin red reflections winding toward the entrance. Tall black pine trees framing it, layered conifers receding into fog. Wisps of fog at ground level. The LEFT 40 PERCENT must be an unbroken VERY DARK nearly BLACK quiet foreground of shadowy trees, subtle branches and undergrowth as negative space. No key subjects, bright spots or lights there. This should feel like one continuous composition, no hard vertical division. Silhouetted bare branches overhead, thin clouds and cold diffuse bright moonlight coming through clouds behind the figure and the building, no visible moon disk.
Color grade: rich blacks with atmospheric desaturated STEEL BLUE / petrol cyan fog and silver moonlight, tiny contrasting saturated blood-red and fire-orange practical lights in the distance, almost monochromatic blue-black overall. Cinematic, intricate, crisp, grimy, a little film grain, gorgeous interplay of strong chiaroscuro and layered atmospheric perspective. Captivating AAA horror game key art. No illustration, no painterly brush, no anime, no daylight, no neon, no sparks or embers, no other characters.

## Asset workflow

Use only original material or assets licensed for modification, game use and web redistribution. Record the creator, source, license, required attribution and any modifications here before adding replacements. Do not import extracted game assets. Check release rights for the intended project and region before publishing.

- For new title art export a landscape WebP in sRGB. Preserve the dark left side and check the crop on portrait screens. Replace the file here or update the preload in `index.html` and the background rule together.
- Sound generated the original storm ambience. The 30-second MP3 in `apps/web/public/media/storm.mp3` uses the field recording with a loop crossfade and 11 dB gain. Keep masters out of the public directory. Load the loop with an HTML audio element after user interaction.
- Sound also generated the pursuit music, pulse, footsteps, switch, impact, injury, power, relay and door audio. The browser decodes local MP3 files from `apps/web/public/media/` via Web Audio on entry. Use the exact filenames in `src/game/sound.ts`. Keep effects short with no leading silence and check seams on looping files. Positional cues use distance and stereo pan. Use only original or redistribution-cleared replacements.

## Character art

All five skeletal models are original procedural alpha assets. The cast generator is `apps/web/tools/build-cast.mjs`. The face plates and hardware are built in `masks.mjs`. The leg poses in `gait.mjs` use a two-link knee solve and separate stance and swing phases. The generator welds duplicate vertices and packs vertex colors, skin weights and material data into normalized bytes.

From the repository root, regenerate the five GLBs, render four transparent WebP portraits from those rigs and check the rigs with the following PowerShell commands. The generators overwrite the matching files in `apps/web/public/models/`. The portrait script needs Playwright Chromium or installed Chrome. The distributed game already includes the generated files.

```powershell
node apps/web/tools/build-cast.mjs
$env:TEST_BROWSER = 'chrome'
node apps/web/tools/portraits.mjs
npm.cmd test
```

1. Put self-contained binary glTF 2.0 files in `apps/web/public/models/`. Use the names `survivor.glb`, `warden.glb`, `riven.glb`, `trapper.glb` and `veil.glb`. Stage loads the survivor and current killer through Drei's useGLTF, clones their rigs with SkeletonUtils and runs an AnimationMixer per actor.
2. Author in meters, Y up, facing negative Z, origin between feet at ground level. A standing survivor is about 1.84 m tall. Stage scales killers by 1.11. Use a skinned mesh and in-place clips named Idle, Walk, Run, Crouch, CrouchIdle, Attack, Hit, Interact, Down and Escape. Keep root translation horizontal motion out of the clips. Movement comes from the server.
3. The outfits use vertex color, a shared worn surface and a tint per survivor. The second UV set stores metalness and roughness. Replace the `dress` shader in `apps/web/src/game/figure.ts` when supplying conventional PBR materials. Update the first-person blade in `weapon.ts` separately. Regenerate the lobby portraits, then check transitions, silhouette, camera clearance, floor contact and memory with six players.

## Environment

Original scenery geometry is created in `apps/web/src/game/scenery.ts`. Map coordinates, sizes and interactable IDs come from `packages/shared/src/world.ts`. Update that file first when moving props so the server colliders, sight tests, map overlay and artwork stay aligned. Server collision follows the horizontal footprint and the ramps use a shared height function.

These material sets are from [Poly Haven under CC0](https://polyhaven.com/license). The game uses compressed WebP derivatives of the base color, OpenGL normals and packed occlusion, roughness and metallic channels. Replace all three files together in `apps/web/public/materials/`, keeping the suffixes `-Diffuse.webp`, `-nor_gl.webp` and `-arm.webp`. The `maps` list in `scenery.ts` is loaded through Drei's useTexture. Color maps are sRGB. Data maps remain linear.

- [Blue plaster weathered](https://polyhaven.com/a/blue_plaster_weathered)
- [Floor tiles 04](https://polyhaven.com/a/floor_tiles_04)
- [Forest floor](https://polyhaven.com/a/forest_floor)
- [Rusty metal 02](https://polyhaven.com/a/rusty_metal_02)
- [Worn brick wall](https://polyhaven.com/a/worn_brick_wall)
- [Damaged plaster](https://polyhaven.com/a/damaged_plaster)
