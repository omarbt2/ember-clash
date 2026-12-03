#!/usr/bin/env python3
"""Build a deterministic, original 47-clip pixel-art spike for Kaelen and Torga.

Requires Pillow. This is a review prototype, not final licensed release art.
"""
from __future__ import annotations
import argparse, csv, json
from pathlib import Path
from PIL import Image, ImageDraw

CELL, COLS = 64, 6
ANCHOR = {"x": 32, "y": 57}
BASE_CLIPS = [
    ("idle", [15,15], True, None, None), ("walk", [3,3], True, None, None),
    ("run", [2,2], True, None, None), ("turn", [6,6], False, None, None),
    ("jump", [6,6], False, None, None), ("double_jump", [5,5,5], False, None, None),
    ("fall", [5,5], True, None, None), ("fast_fall", [3,3], True, None, None),
    ("land", [3,4], False, None, None), ("ledge_hang", [10,10], True, None, None),
    ("ledge_getup", [4,4,4], False, None, None),
    ("fsmash_charge", [5,5], True, None, None), ("usmash_charge", [5,5], True, None, None),
    ("dsmash_charge", [5,5], True, None, None),
    ("shield", [4,4], True, None, None), ("parry", [2,4], False, None, None),
    ("dodge", [3,3,4], False, None, None), ("grab", [6,3,24], False, "grab", 1),
    ("pummel", [3,3], True, None, None),
    ("throw_f", [5,4,10], False, None, None), ("throw_b", [5,4,10], False, None, None),
    ("throw_u", [5,4,10], False, None, None), ("throw_d", [5,4,10], False, None, None),
    ("hit_light", [4,4], False, None, None), ("hit_heavy", [6,6], False, None, None),
    ("knockback", [5,5,5], False, None, None), ("ko", [10,10,10,10], False, None, None),
    ("respawn", [5,5,5], False, None, None), ("victory", [10,10], True, None, None),
    ("defeat", [10,10], False, None, None), ("surge_activate", [3,3,4], False, None, None),
]
VISUAL_STYLE = {
    "turn":"walk", "double_jump":"jump", "fall":"jump", "fast_fall":"jump",
    "land":"idle", "ledge_hang":"idle", "ledge_getup":"walk",
    "fsmash_charge":"fsmash", "usmash_charge":"fsmash", "dsmash_charge":"fsmash",
    "shield":"idle", "parry":"hit_light", "dodge":"walk", "grab":"jab",
    "pummel":"jab", "throw_f":"ftilt", "throw_b":"ftilt", "throw_u":"ftilt",
    "throw_d":"fsmash", "hit_heavy":"hit_light", "knockback":"hit_light",
    "respawn":"jump", "victory":"ftilt", "defeat":"ko", "surge_activate":"fsmash",
}

# Attack clips deliberately keep their own identity instead of collapsing into
# a generic jab/tilt/smash pose. Each tuple is (startup, active, recovery) and
# offsets the fighter's silhouette in the corresponding authored phase.
# Hitbox timing remains owned by moves.json; these are presentation-only poses.
ATTACK_POSES = {
    "jab":       {"lift":(0,0,0),   "reach":(0,15,6),  "lean":(0,3,1)},
    "ftilt":     {"lift":(0,0,0),   "reach":(0,20,7),  "lean":(0,5,1)},
    "utilt":     {"lift":(0,9,3),   "reach":(0,10,3),  "lean":(-2,-3,0)},
    "dtilt":     {"lift":(-4,-2,0), "reach":(0,9,3),   "lean":(0,5,1)},
    "fsmash":    {"lift":(0,0,0),   "reach":(0,15,6),  "lean":(-5,8,1)},
    "usmash":    {"lift":(0,12,4),  "reach":(0,9,3),   "lean":(-2,-5,0)},
    "dsmash":    {"lift":(-5,-2,0), "reach":(0,17,6),  "lean":(0,7,1)},
    "nair":      {"lift":(0,3,0),   "reach":(0,8,2),   "lean":(-3,0,0)},
    "fair":      {"lift":(0,3,0),   "reach":(0,19,7),  "lean":(0,5,1)},
    "bair":      {"lift":(0,0,0),   "reach":(0,-5,0),  "lean":(-6,-7,-2)},
    "uair":      {"lift":(0,11,4),  "reach":(0,9,3),   "lean":(0,-4,0)},
    "dair":      {"lift":(-6,-2,0), "reach":(0,12,4),  "lean":(0,6,1)},
    "special_n": {"lift":(0,4,0),   "reach":(0,0,0),   "lean":(0,0,0)},
    "special_s": {"lift":(0,0,0),   "reach":(0,22,9),  "lean":(0,8,2)},
    "special_u": {"lift":(0,15,5),  "reach":(0,10,3),  "lean":(0,-3,0)},
    "special_d": {"lift":(-8,-3,0), "reach":(0,13,4),  "lean":(0,7,1)},
}


EXPECTED_MOVE_IDS = frozenset({
    "jab", "ftilt", "nair", "utilt", "dtilt", "fsmash", "usmash", "dsmash",
    "fair", "bair", "uair", "dair", "special_n", "special_s", "special_u",
    "special_d",
})
EXTRA_CATALOG_MOVE_IDS = frozenset({"grab", "jab2", "jab3"})
# Jab2/Jab3 reuse the Jab visual. Grab remains a base clip, but its frame timing
# is now checked against the real Grab move definition in the shared catalog.


def build_clip_specs(root: Path):
    catalog_path = root / "assets" / "data" / "moves.json"
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    if not isinstance(catalog.get("moves"), list):
        raise ValueError(f"Invalid move catalog: {catalog_path}")
    move_entries = catalog["moves"]
    move_ids = [move.get("id") for move in move_entries if isinstance(move, dict)]
    expected_catalog_ids = EXPECTED_MOVE_IDS | EXTRA_CATALOG_MOVE_IDS
    if len(move_ids) != 19 or set(move_ids) != expected_catalog_ids:
        actual = set(move_ids)
        missing = sorted(expected_catalog_ids - actual)
        unexpected = sorted(actual - expected_catalog_ids)
        raise ValueError(
            f"Move catalog IDs do not match the fighter animation contract; "
            f"missing={missing}, unexpected={unexpected}, entries={len(move_entries)}")
    specs = list(BASE_CLIPS)
    seen = {item[0] for item in specs}
    for move in move_entries:
        move_id = move["id"]
        durations = [move["startup"], move["active"], move["recovery"]]
        if any(not isinstance(value, int) or value < 1 for value in durations):
            raise ValueError(f"Move {move_id} needs positive startup/active/recovery ticks")
        if move_id == "grab":
            grab_spec = next((item for item in specs if item[0] == "grab"), None)
            if grab_spec is None or grab_spec[1] != durations:
                raise ValueError("Grab base clip timing must match the move catalog")
            continue
        if move_id in ("jab2", "jab3"):
            continue
        if move_id in seen:
            raise ValueError(f"Duplicate animation clip id: {move_id}")
        specs.append((move_id, durations, False, move_id, 1))
        seen.add(move_id)
    if len(specs) != 47:
        raise ValueError(f"Expected 47 clip definitions (31 base + 16 moves), found {len(specs)}")
    return specs
PAL = {
 "kaelen": {"ink":(35,19,27,255),"dark":(77,40,66,255),"body":(205,75,46,255),"light":(241,133,67,255),"metal":(204,205,194,255),"glow":(255,202,105,255)},
 "torga": {"ink":(24,31,31,255),"dark":(54,69,68,255),"body":(104,120,104,255),"light":(154,164,128,255),"metal":(91,103,111,255),"glow":(225,111,53,255)},
}

def draw_action_marks(d: ImageDraw.ImageDraw, palette: dict, clip: str, phase: int) -> None:
    """Add per-action accents so clips are easier to distinguish at game scale."""
    glow, light = palette["glow"], palette["light"]
    active = phase == 1
    directional = {
        "jab": ((86, 60), (124, 53)), "ftilt": ((80, 72), (124, 35)),
        "utilt": ((64, 59), (80, 7)), "dtilt": ((68, 95), (122, 103)),
        "fsmash": ((70, 82), (126, 42)), "usmash": ((57, 59), (73, 3)),
        "dsmash": ((10, 91), (124, 91)), "fair": ((80, 72), (126, 29)),
        "bair": ((56, 70), (5, 42)), "uair": ((62, 59), (82, 5)),
        "dair": ((70, 67), (80, 124)),
    }
    if clip in directional:
        a, b = directional[clip]
        mid = ((a[0]+b[0])//2, (a[1]+b[1])//2)
        if active:
            d.line((a, mid, b), fill=glow, width=4)
            d.line((mid[0]-3, mid[1]-5, mid[0]+5, mid[1]+4), fill=light, width=2)
        else:
            d.line((a, mid), fill=light, width=2)
    elif clip == "nair":
        d.arc((19, 17, 116, 116), 15, 345, fill=glow if active else light, width=4 if active else 2)
    elif clip == "special_n":
        # Ember Burst is a directional flame burst, not another generic
        # circular shield. The irregular silhouette reads as an attack
        # expanding outward; Shield keeps the clean protective ellipse.
        flame = [
            (65, 7), (76, 27), (91, 17), (85, 42), (111, 38),
            (92, 59), (116, 73), (89, 80), (94, 108), (68, 91),
            (51, 116), (47, 88), (18, 96), (39, 69), (13, 53),
            (43, 48), (34, 24), (56, 39),
        ]
        d.polygon(flame, outline=glow)
        if active:
            d.line((65, 20, 65, 2), fill=light, width=4)
            d.line((37, 51, 20, 40), fill=light, width=3)
            d.line((92, 51, 111, 39), fill=light, width=3)
    elif clip == "special_s":
        for y in (42, 58, 74): d.line((6, y+7, 43, y, 88, y+3, 126, y-8), fill=glow, width=3 if active else 1)
    elif clip == "special_u":
        d.arc((24, 3, 108, 116), 200, 340, fill=glow, width=4 if active else 2)
    elif clip == "special_d":
        d.arc((4, 72, 124, 134), 185, 355, fill=glow, width=4 if active else 2)
    elif clip.endswith("_charge"):
        d.arc((25, 14, 111, 116), 195, 345, fill=glow, width=2 + phase)
    elif clip == "shield":
        d.ellipse((21, 12, 108, 120), outline=glow, width=3)
    elif clip == "parry":
        if active:
            for x, y in ((65, 8), (116, 58), (65, 113), (13, 58)):
                d.line((65, 58, x, y), fill=glow, width=3)
    elif clip == "dodge":
        for y in (43, 59, 75): d.line((4, y+9, 45, y), fill=light, width=2)
    elif clip == "grab":
        d.line((76, 60, 102, 58, 124, 53), fill=light, width=4)
    elif clip == "pummel":
        d.polygon([(100,47),(107,57),(120,54),(113,65),(120,75),(107,70),(99,81),(96,67),(86,60)], outline=glow)
    elif clip.startswith("throw_"):
        end = {"throw_f":(125,61), "throw_b":(4,61), "throw_u":(65,4), "throw_d":(65,125)}[clip]
        if active: d.line((65,60,end[0],end[1]), fill=glow, width=4)
    elif clip in ("hit_light", "hit_heavy", "knockback"):
        r = 12 if clip == "hit_light" else 20
        d.ellipse((80-r,55-r,80+r,55+r), outline=glow, width=3)
    elif clip == "land":
        d.arc((4,100,124,134), 190, 350, fill=glow, width=3)
    elif clip == "double_jump":
        d.polygon([(98,15),(102,29),(116,34),(102,39),(98,53),(93,39),(79,34),(93,29)], fill=glow)
    elif clip in ("fall", "fast_fall"):
        width = 3 if clip == "fast_fall" else 2
        for x in (24, 43, 92, 109): d.line((x,8,x-7,34), fill=light, width=width)
    elif clip == "surge_activate":
        d.ellipse((10,9,120,120), outline=glow, width=4)
    elif clip in ("victory", "defeat", "respawn"):
        for x,y in ((18,21),(111,28),(18,88),(110,94)):
            d.line((x-5,y,x+5,y), fill=glow, width=2); d.line((x,y-5,x,y+5), fill=light, width=2)


def frame(fid: str, clip: str, phase: int) -> Image.Image:
    p=PAL[fid]; im=Image.new("RGBA",(128,128),(0,0,0,0)); d=ImageDraw.Draw(im)
    style=VISUAL_STYLE.get(clip, clip)
    pose=ATTACK_POSES.get(clip)
    if pose is not None:
        lift=pose["lift"][phase]
        reach=pose["reach"][phase]
        lean=pose["lean"][phase]
    else:
        lift=8+phase*3 if style=="jump" else 0
        reach=(0,15,6)[phase] if style in ("jab","ftilt","fsmash") else (4 if phase==0 else -2) if style in ("walk","run") else 0
        lean=(0,3,1)[phase] if style in ("jab","ftilt") else (-5,8,1)[phase] if style=="fsmash" else (2 if phase==0 else -2) if style in ("walk","run") else 0
    if style=="hit_light": lean=-5+phase*3
    if style=="ko":
        y=92+phase
        d.polygon([(28,y),(59,y-14),(88,y-4),(80,y+12),(45,y+15)],fill=p["body"],outline=p["ink"])
        d.polygon([(70,y),(104,y-7),(110,y+5),(91,y+14)],fill=p["dark"],outline=p["ink"])
        d.polygon([(29,y+3),(18,y-12),(37,y-17),(47,y)],fill=p["light"],outline=p["ink"])
    elif fid=="kaelen":
        # Diagonal cape, narrow torso and a forward forge blade.
        d.polygon([(47+lean,43-lift),(22+lean,72-lift),(31+lean,111),(55+lean,91-lift)],fill=p["dark"],outline=p["ink"])
        d.polygon([(45+lean,82-lift),(61+lean,82-lift),(60,114),(46,114)],fill=p["metal"],outline=p["ink"])
        d.polygon([(64+lean,82-lift),(80+lean,80-lift),(91,114),(72,114)],fill=p["dark"],outline=p["ink"])
        d.polygon([(44+lean,42-lift),(73+lean,39-lift),(87+lean,76-lift),(68+lean,91-lift),(40+lean,72-lift)],fill=p["body"],outline=p["ink"])
        d.polygon([(49+lean,48-lift),(68+lean,45-lift),(79+lean,69-lift),(64+lean,74-lift)],fill=p["light"])
        d.polygon([(48+lean,18-lift),(73+lean,14-lift),(84+lean,31-lift),(77+lean,49-lift),(54+lean,47-lift),(45+lean,34-lift)],fill=p["light"],outline=p["ink"])
        d.polygon([(48+lean,26-lift),(56+lean,11-lift),(68+lean,17-lift),(80+lean,11-lift),(77+lean,28-lift)],fill=p["dark"])
        hx=min(119,92+reach+lean); hy=65-lift
        d.polygon([(73+lean,48-lift),(88+lean,54-lift),(hx,hy),(hx-7,hy+9),(79+lean,66-lift)],fill=p["body"],outline=p["ink"])
        d.polygon([(hx,hy-7),(min(126,hx+20),hy-14),(min(122,hx+15),hy+2),(hx-2,hy+3)],fill=p["glow"] if style=="fsmash" and phase==1 else p["metal"],outline=p["ink"])
    else:
        # Wide stone silhouette, low head and oversized twin gauntlets.
        d.polygon([(38,78-lift),(61,80-lift),(60,114),(34,114)],fill=p["metal"],outline=p["ink"])
        d.polygon([(68,80-lift),(94,77-lift),(100,114),(72,114)],fill=p["dark"],outline=p["ink"])
        d.polygon([(26,42-lift),(50,31-lift),(82,33-lift),(104,46-lift),(98,82-lift),(70,94-lift),(34,87-lift)],fill=p["body"],outline=p["ink"])
        d.polygon([(39,47-lift),(62,39-lift),(91,49-lift),(84,69-lift),(54,74-lift)],fill=p["light"])
        d.polygon([(43,10-lift),(82,9-lift),(93,32-lift),(78,49-lift),(47,45-lift),(35,28-lift)],fill=p["light"],outline=p["ink"])
        d.rectangle((43,22-lift,53,27-lift),fill=p["ink"]); d.rectangle((76,22-lift,86,27-lift),fill=p["ink"])
        hx=min(118,94+reach); hy=68-lift
        d.polygon([(81,47-lift),(100,49-lift),(hx+8,hy-4),(hx+9,hy+13),(91,80-lift)],fill=p["metal"],outline=p["ink"])
        d.polygon([(hx,hy),(hx+8,hy-4),(hx+9,hy+9),(hx,hy+11)],fill=p["light"])
        d.polygon([(26,50-lift),(44,53-lift),(46,78-lift),(31,84-lift),(19,72-lift)],fill=p["metal"],outline=p["ink"])
    d.ellipse((34,113,96,120),fill=(15,17,18,110))
    if style in ("walk","run"):
        d.line((21,116,37,113),fill=p["glow"],width=2); d.line((89,116,105,113),fill=p["glow"],width=2)
    if style in ("jab","ftilt","fsmash") and phase==1:
        d.line((104,42,119,37),fill=p["glow"],width=2); d.line((107,51,123,51),fill=p["glow"],width=2)
    if style=="hit_light":
        d.line((23,38,14,29),fill=p["glow"],width=3); d.line((98,25,109,18),fill=p["glow"],width=3)
    draw_action_marks(d, p, clip, phase)
    return im.resize((CELL,CELL),Image.Resampling.NEAREST)

def generate(root: Path) -> None:
    clip_specs=build_clip_specs(root)
    total=sum(len(d) for _,d,*_ in clip_specs); rows=(total+COLS-1)//COLS
    manifest={"version":2,"atlases":[]}; inventory=[]
    for fid in ("kaelen","torga"):
        # Guard against future refactors silently mapping several attacks to
        # the same active pose. The visual signature check is deterministic
        # and deliberately separate from the authoritative hitbox schedule.
        active_signatures = {
            frame(fid, move_id, 1).tobytes() for move_id in EXPECTED_MOVE_IDS
        }
        if len(active_signatures) != len(EXPECTED_MOVE_IDS):
            raise ValueError(
                f"{fid} attack clips do not have distinct active-frame artwork")
        folder=root/"assets"/"fighters"/fid; folder.mkdir(parents=True,exist_ok=True)
        atlas=Image.new("RGBA",(COLS*CELL,rows*CELL),(0,0,0,0)); clips={}; cursor=0
        for name,durations,loop,move_id,event_frame in clip_specs:
            frames=[]
            for i,duration in enumerate(durations):
                x=(cursor%COLS)*CELL; y=(cursor//COLS)*CELL
                atlas.alpha_composite(frame(fid,name,i),(x,y))
                events=["hit_active_start","sfx_attack","vfx_impact"] if event_frame==i else []
                frames.append({"x":x,"y":y,"w":CELL,"h":CELL,"duration_ticks":duration,"anchor":dict(ANCHOR),"events":events}); cursor+=1
            clips[name]={"fps":60,"loop":loop,"frames":frames,**({"move_id":move_id} if move_id else {})}
            if name == "jab":
                clips[name]["move_aliases"] = ["jab2", "jab3"]
        atlas.save(folder/"atlas.png",format="PNG",optimize=True,compress_level=9)
        animation={"version":1,"atlas_id":fid,"texture_size":[COLS*CELL,rows*CELL],"cell_size":CELL,"anchor_space":"frame-local-pixels","clips":clips}
        (folder/"anim.json").write_text(json.dumps(animation,indent=2)+"\n",encoding="utf-8")
        manifest["atlases"].append({"id":fid,"texture":f"assets/fighters/{fid}/atlas.png","animation":f"assets/fighters/{fid}/anim.json","move_catalog":"assets/data/moves.json","required_clips":[c[0] for c in clip_specs],"license":{"creator":"Ember Clash Procedural Art Spike","license":"UNLICENSED - owner approval required","source":"tools/art/generate_pixel_art_spike.py (original procedural drawing)"}})
        for kind,ext,desc,lic in (("ATLAS","atlas.png","Original pixel-art animation spike","UNLICENSED - owner approval required"),("ANIM","anim.json","Frame timing, anchors and events","project-authored data; owner review pending")):
            inventory.append({"id":f"FGT-{fid.upper()}-{kind}-001","description":f"{desc} for {fid.title()}","type":"sprite-atlas" if kind=="ATLAS" else "animation-data","fighter":fid,"source":"tools/art/generate_pixel_art_spike.py","license":lic,"author":"Ember Clash Procedural Art Spike","file_path":f"assets/fighters/{fid}/{ext}","status":"spike-generated","validation_status":"pending","integration_status":"not-integrated"})
    assets=root/"assets"; (assets/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    import sys; sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
    from validate_art_assets import validate_manifest
    validate_manifest(assets/"manifest.json")
    for row in inventory: row["validation_status"]="structural-validation-passed; visual-review-pending"
    with (assets/"INVENTORY.csv").open("w",newline="",encoding="utf-8") as f:
        w=csv.DictWriter(f,fieldnames=list(inventory[0])); w.writeheader(); w.writerows(inventory)

def main() -> int:
    parser=argparse.ArgumentParser(description=__doc__); parser.add_argument("--root",type=Path,default=Path.cwd())
    root=parser.parse_args().root.resolve(); generate(root)
    print("Generated two original fighter atlases with 47 animation clips per fighter.")
    print("Structural validation passed; visual, licensing and runtime reviews remain open.")
    return 0

if __name__=="__main__": raise SystemExit(main())
