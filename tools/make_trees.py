"""Four user-supplied tree photos -> forest tree sprites (assets/sprites/tree1..4.png). White and light-grey (the fake checkerboard) pixels
become transparent: anything pale and unsaturated is background, since leaves are saturated and bark is dark. Run: python tools/make_trees.py"""
import json, os
from PIL import Image, ImageChops, ImageFilter
ROOT = os.path.join(os.path.dirname(__file__), "..")
def cut(n):
    im = Image.open(os.path.join(ROOT, "tools", "models", f"tree{n}.jpg")).convert("RGB")
    h, s, v = im.convert("HSV").split()
    pale = ImageChops.multiply(s.point(lambda x: 255 if x < 48 else 0), v.point(lambda x: 255 if x > 160 else 0))   # unsaturated and bright
    alpha = pale.point(lambda x: 0 if x else 255).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out = im.convert("RGBA"); out.putalpha(alpha); out = out.crop(alpha.point(lambda x: 255 if x > 40 else 0).getbbox())
    return out.resize((round(out.width * 288 / out.height), 288), Image.LANCZOS)
if __name__ == "__main__":
    sheet = None
    for n in range(1, 5):
        t = cut(n); t.save(os.path.join(ROOT, "assets", "sprites", f"tree{n}.png"), optimize=True)
        if os.environ.get("PREVIEW"):
            sheet = sheet or Image.new("RGBA", (4 * 260, 300), (255, 0, 255, 255)); sheet.alpha_composite(t, ((n - 1) * 260, 0))
        print(n, t.size)
    if sheet: sheet.convert("RGB").save(os.environ["PREVIEW"])
    log_path = os.path.join(ROOT, "assets", "credits.json"); log = json.load(open(log_path))
    who = {"author": "supplied by the user", "source": "supplied by the user in chat", "licence": "NOT CC0 - user-supplied; confirm rights before any wider release"}
    for n in range(1, 5):
        log[f"tools/models/tree{n}.jpg"] = {"title": f"Tree photo {n} (cut-out)", **who}; log[f"assets/sprites/tree{n}.png"] = {"title": f"Tree {n}, the forest tree sprite", **who}
    json.dump(log, open(log_path, "w"), indent=1)
    import importlib.util
    spec = importlib.util.spec_from_file_location("ft", os.path.join(os.path.dirname(__file__), "fetch_textures.py"))
    ft = importlib.util.module_from_spec(spec); spec.loader.exec_module(ft); ft.write_credits()
