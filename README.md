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
- `assets/sprites/animals/`: horse sprite sheets (idle, walk, run, attack, pain, death) cut from a trot video at full quality; one side view, mirrored in game
- `assets/sprites/weapons/`: the first-person shotgun (idle, fire, pump), CC0 photo sprites by Ragnar Random on OpenGameArt
- `assets/sprites/*.png`: placeholder pickups, fireball and exit sign made by `python tools/make_placeholders.py`
- `CREDITS.md`: every asset with its source and licence

## Re-making the horse sprites

The sheets come from a trot video (frames 23-39 loop seamlessly). Save the video's frames as `assets/sprites/animals/video/fNNN.png`, then:

```
python tools/video_horse_sprites.py
python tools/pack_sprites.py
```

The older deer renderer is still in `tools/render_sprites.html` (`node tools/sprite_server.js` to run it).
