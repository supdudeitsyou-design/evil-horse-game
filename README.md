# Evil Horse Game

A cheap-looking early-2000s first-person shooter. The horses have gone wrong. Three levels: kill every horse to get the Evil Token, use it on the locked boss gate to wake a huge, very slow boss in his own arena, and kill him to unlock the exit. The boss summons waves as he weakens (horses, fire horses, fast blue mini horses that can dodge a shot, and from level 2 big green horses that take three shots). The level 1 boss has 1800 health and 3 waves, level 2 has 3600 and 4 waves (beat it and CLAV comes down from the heavens with CLAVS shotgun), and the final boss on level 3 is WhatsApp Horse: 6500 health in a huge hall about four times the size of the other boss areas, 5 waves ending with two boss horses. He gets a title card when the door slams, his own attacks (message spam, bubble rings, homing blue ticks, an incoming call that lands as a shockwave, a charge), "is typing..." warnings, and when he goes ONLINE for his last stage he gets faster and angrier and the music steps up.

**Play it here: https://evil-horse-game.pages.dev/** (also on GitHub Pages at https://supdudeitsyou-design.github.io/evil-horse-game/)

**Closed for now:** the page only loads the game with the secret key, opened once as `.../#key=THE-KEY` (that browser then remembers it). Only the key's SHA-256 is in `index.html`; to open the game to everyone again, take out the gate script there and load the scripts directly.

## Controls

- WASD: move
- Mouse or arrow keys: turn
- Click or Space: shoot
- F or right-click: throw a Fireball whiskey bottle (fire horses drop them half the time; it explodes for 4 hits on every horse nearby; hold up to 5)
- Shift+A: swap the horse in the gold frame for the head silhouette (press again to swap back)
- M: minimap on/off
- N: music on/off

After each level's boss you get the between-levels map: click the next place on it to go there.

## Run it locally

No build step. Open `index.html`, or serve the folder:

```
python -m http.server 5201
```

Then open http://localhost:5201.

## Files

- `intro.js`: the opening cutscene on boot (Morty's voice line with subtitles, then the title drops in with a thud and smoke; click or any key skips). `assets/audio/intro.mp3` is the raw recording; the part played and the subtitle timings are the constants at the top of `intro.js`
- `clav.js`: CLAV's cutscene after the level 2 boss: the sky turns blue, CLAV (`assets/sprites/clav.png`) comes down and talks Animal Crossing style (click for the next line), then CLAVS shotgun spins in a glow under the gold title (`assets/ui/clavs_shotgun.png`, his name in the dialogue is `assets/ui/clav_name.png`). The shotgun unlocks here
- `music.js`: all the music, original tracks synthesised in code (intro, one per level, the boss fights, the between-levels map), written as note patterns at the top of the file
- `game.js`: the raycaster, horses, shooting
- `ui.js`: the screen frame around the 3D view, drawn at full display resolution so it is never pixelated (bark and twigs, bars, gold silhouette frame, weapon slots)
- `assets/textures/sky/evil_sky.png`: the hell sky with a face as the sun (`python tools/make_evil_sky.py`; the face photo is `tools/models/sun-face.jpg`)
- `assets/sprites/boss.png`, `assets/ui/token.png`, `assets/ui/evil.gif`: the boss photo cut out, the red Evil Token and the fire-lettered word EVIL (`python tools/make_boss_assets.py`)
- `assets/ui/`: the gold picture frame, 5W-30 oil can (the health pickup) and Fireball bottle (`python tools/make_ui_assets.py`, `python tools/make_bottle.py`), plus the animated flaming title gif and the Fireball bottle icon (user-supplied; the fire horses throw the bottle, `python tools/make_bottle.py` rebuilds its sprite)
- `level.js`: the three level maps as text (farm, stable block, boneyard; each has an exit X, a boss gate G, a boss spawn Z and a start P; edit by hand, `node tools/check_level.js` checks it is sealed and beatable)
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
