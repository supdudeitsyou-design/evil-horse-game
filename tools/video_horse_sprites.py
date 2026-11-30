"""Builds the horse sprite sheets from the trot video frames in assets/sprites/animals/video/.
Full quality: native resolution, original colours, soft edges. Only the black background is removed.
The video is side view only, so the sheet stores it once (angles: 1) and the game mirrors it for left-facing angles.
Run: python tools/video_horse_sprites.py   then: python tools/pack_sprites.py"""
import glob, json, os
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = os.path.join(os.path.dirname(__file__), "..")
SRC = os.path.join(ROOT, "assets", "sprites", "animals", "video")
OUT = os.path.join(ROOT, "assets", "sprites", "animals")
THRESH = 8              # background noise in the video peaks at a few levels; lower keeps dark legs
LOOP = range(23, 40, 2)   # frames 23..39: the seamless trot loop (frame 23 ~ frame 40), every other frame
LOOP_FPS = 16             # 17 source frames at 30 fps = 0.57 s; 9 frames over that time
MIRROR = [1, 2, 3]        # angle rows drawn mirrored (checked in game against the horse's facing)

def cutout(im):
    """Remove the black studio background only. Flood-fill from the corners so dark legs/mane inside stay solid."""
    rgb = im.convert("RGB")
    r, g, b = rgb.split()
    bright = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v > THRESH else 0)
    flood = bright.copy()
    for xy in ((0, 0), (rgb.width - 1, 0), (0, rgb.height - 1), (rgb.width - 1, rgb.height - 1)):
        if flood.getpixel(xy) == 0: ImageDraw.floodfill(flood, xy, 128)
    subject = flood.point(lambda v: 0 if v == 128 else 255)
    alpha = subject.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))  # erode 1px (no black fringe) + soften
    out = rgb.convert("RGBA"); out.putalpha(alpha)
    return out

def death_frames(base, size, n=5):
    """Falls over: the horse rotates onto its back side, re-fitted into the frame, then stays down."""
    w, h = size; frames = []
    for k in range(n):
        d = base.rotate(-90 * k / (n - 1), resample=Image.BICUBIC, expand=True)
        d.thumbnail((w, h), Image.LANCZOS)
        out = Image.new("RGBA", size, (0, 0, 0, 0)); out.paste(d, ((w - d.width) // 2, h - d.height), d); frames.append(out)
    return frames

def build():
    files = sorted(glob.glob(os.path.join(SRC, "f*.png")))
    cyc = [cutout(Image.open(files[i])) for i in LOOP]
    boxes = [im.getbbox() for im in cyc]
    box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    frames = [im.crop(box) for im in cyc]            # one crop for the whole loop, so the horse never jumps
    size = frames[0].size
    anims = {
        "idle": ([frames[0]], 1, True),
        "walk": (frames, LOOP_FPS, True),
        "run": (frames, LOOP_FPS * 1.6, True),
        "attack": ([frames[2], frames[5]], 8, False),
        "pain": ([frames[1]], 10, False),
        "death": (death_frames(frames[0], size), 8, False),
    }
    cols = max(len(a[0]) for a in anims.values())
    sheet = Image.new("RGBA", (cols * size[0], len(anims) * size[1]), (0, 0, 0, 0))
    meta = {"image": "", "frameWidth": size[0], "frameHeight": size[1], "angles": 1, "mirror": MIRROR,
            "angleNote": "angles: 1 = one side view (facing right); the game mirrors it for the angles listed in mirror",
            "animations": {}}
    for ai, (name, (seq, fps, loop)) in enumerate(anims.items()):
        meta["animations"][name] = {"row": ai, "frames": len(seq), "fps": fps, "loop": loop}
        for f, im in enumerate(seq): sheet.alpha_composite(im, (f * size[0], ai * size[1]))
    return sheet, meta

def fire_tint(sheet):
    """Same sprite, whole thing pushed to a noticeable yellow-orange: colourised copy blended over the original."""
    glow = ImageOps.colorize(sheet.convert("L"), black=(110, 40, 0), white=(255, 235, 90)).convert("RGBA")
    out = Image.blend(sheet, glow, 0.88); out.putalpha(sheet.getchannel("A"))
    return out

def save(name, sheet, meta):
    meta = dict(meta, image=name + ".png")
    sheet.save(os.path.join(OUT, name + ".png"), optimize=True)
    json.dump(meta, open(os.path.join(OUT, name + ".json"), "w"), indent=1)
    print(name, sheet.size, os.path.getsize(os.path.join(OUT, name + ".png")) // 1024, "KB")

if __name__ == "__main__":
    import sys
    if "--fire-only" in sys.argv:  # frames are not kept in the repo: derive the fire horse from the finished horse sheet
        sheet = Image.open(os.path.join(OUT, "horse.png")).convert("RGBA"); meta = json.load(open(os.path.join(OUT, "horse.json")))
    else:
        sheet, meta = build(); save("horse", sheet, meta)
    save("firehorse", fire_tint(sheet), meta)
