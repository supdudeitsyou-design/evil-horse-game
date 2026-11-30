# Evil Horse Game

A cheap-looking early-2000s first-person shooter. The horses have gone wrong. Shoot your way through the burnt paddock and walk into the EXIT wall.

**Play it here: https://evil-horse-game.pages.dev/** (also on GitHub Pages at https://supdudeitsyou-design.github.io/evil-horse-game/)

## Controls

- WASD: move
- Mouse or arrow keys: turn
- Click or Space: shoot

## Run it locally

No build step. Open `index.html`, or serve the folder:

```
python -m http.server 5201
```

Then open http://localhost:5201.

## Files

- `game.js`: the raycaster, horses, shooting, HUD
- `level.js`: the map as text (edit it by hand; `node tools/check_level.js` checks it is sealed and beatable)
- `assets/textures/`: CC0 textures from Poly Haven, ambientCG and Kenney (`python tools/fetch_textures.py` fetches more)
- `assets/sprites/animals/`: 8-angle horse sprite sheets (idle, walk, run, attack, pain, death) rendered from Kenney's CC0 Cube Pets deer
- `assets/sprites/weapons/`: the first-person shotgun (idle, fire, pump), CC0 photo sprites by Ragnar Random on OpenGameArt
- `assets/sprites/*.png`: placeholder pickups, fireball and exit sign made by `python tools/make_placeholders.py`
- `CREDITS.md`: every asset with its source and licence

## Re-rendering the horse sprites

```
node tools/sprite_server.js
```

Open http://127.0.0.1:5202/tools/render_sprites.html and wait for "done" (it saves the sheets into `assets/sprites/animals/`). Then:

```
python tools/pack_sprites.py
```

That packs the shotgun sheet and rebuilds `assets/sprites/sprites.js`, which the game loads. To use a different model, change `MODEL` at the top of `tools/render_sprites.html`.
