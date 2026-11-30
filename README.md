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
- `assets/sprites/`: placeholder horses, gun and pickups made by `python tools/make_placeholders.py`
- `CREDITS.md`: every asset with its source and licence
