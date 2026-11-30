"""Download CC0 textures (Poly Haven, ambientCG) into assets/textures/<type>/ and log them in CREDITS.md."""
import json, os, sys, urllib.request
UA = {"User-Agent": "texture-fetch/0.1"}
ROOT = os.path.join(os.path.dirname(__file__), "..")
LOG = os.path.join(ROOT, "assets", "credits.json")  # source of truth; CREDITS.md is generated from it

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()

def save(kind, name, data, credit):
    path = os.path.join(ROOT, "assets", "textures", kind, name)
    with open(path, "wb") as f: f.write(data)
    log = json.load(open(LOG)) if os.path.exists(LOG) else {}
    log[f"assets/textures/{kind}/{name}"] = credit
    json.dump(log, open(LOG, "w"), indent=1)
    write_credits()
    print("saved", kind, name, len(data) // 1024, "KB")

def write_credits():
    log = json.load(open(LOG))
    rows = [f"| `{path}` | {c['title']} | {c['author']} | {c['licence']} | {c['source']} |" for path, c in sorted(log.items())]
    head = ["# Credits", "", "Every asset below is CC0 1.0 (public domain): no attribution required, credited anyway.", "",
            "| File | Title | Author | Licence | Source |", "|---|---|---|---|---|"]
    open(os.path.join(ROOT, "CREDITS.md"), "w", encoding="utf-8").write("\n".join(head + rows) + "\n")

def polyhaven(kind, asset_id):
    info = json.loads(get(f"https://api.polyhaven.com/info/{asset_id}"))
    url = json.loads(get(f"https://api.polyhaven.com/files/{asset_id}"))["Diffuse"]["1k"]["jpg"]["url"]
    save(kind, f"{asset_id}.jpg", get(url), {"title": info["name"], "source": f"https://polyhaven.com/a/{asset_id}",
         "file": url, "author": ", ".join(info.get("authors", {})), "licence": "CC0 1.0"})

def ambientcg(kind, asset_id, suffix):
    """suffix: e.g. 'Color.jpg' inside the 1K-JPG zip, or 'TONEMAPPED.jpg' for sky previews."""
    import io, zipfile
    meta = json.loads(get(f"https://ambientcg.com/api/v2/full_json?id={asset_id}&include=downloadData"))["foundAssets"][0]
    for d in meta["downloadFolders"]["default"]["downloadFiletypeCategories"]["zip"]["downloads"]:
        if d["attribute"] in ("1K-JPG", "1K"):
            z = zipfile.ZipFile(io.BytesIO(get(d["fullDownloadPath"])))
            member = next(n for n in z.namelist() if n.endswith(suffix))
            save(kind, f"{asset_id}.jpg", z.read(member), {"title": asset_id, "source": f"https://ambientcg.com/view?id={asset_id}",
                 "file": d["fullDownloadPath"], "author": "ambientCG (Lennart Demes)", "licence": "CC0 1.0"})
            return
    raise SystemExit(f"no 1K download for {asset_id}")

if __name__ == "__main__":
    if sys.argv[1:] == ["credits"]: write_credits(); sys.exit()
    src, kind, asset_id, *rest = sys.argv[1:]
    polyhaven(kind, asset_id) if src == "polyhaven" else ambientcg(kind, asset_id, *rest)
