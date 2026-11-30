#!/usr/bin/env python3
"""Build a deterministic, original 9-clip pixel-art spike for Kaelen and Torga.

Requires Pillow. This is a review prototype, not final licensed release art.
"""
from __future__ import annotations
import argparse, csv, json
from pathlib import Path
from PIL import Image, ImageDraw

CELL, COLS = 64, 6
ANCHOR = {"x": 32, "y": 57}
CLIPS = [
    ("idle", [15,15], True, None, None), ("walk", [3,3], True, None, None),
    ("run", [2,2], True, None, None), ("jump", [6,6], False, None, None),
    ("jab", [3,2,6], False, "jab", 1), ("ftilt", [8,3,14], False, "ftilt", 1),
    ("fsmash", [16,4,26], False, "fsmash", 1),
    ("hit_light", [4,4], False, None, None), ("ko", [10,10,10,10], False, None, None),
]
PAL = {
 "kaelen": {"ink":(35,19,27,255),"dark":(77,40,66,255),"body":(205,75,46,255),"light":(241,133,67,255),"metal":(204,205,194,255),"glow":(255,202,105,255)},
 "torga": {"ink":(24,31,31,255),"dark":(54,69,68,255),"body":(104,120,104,255),"light":(154,164,128,255),"metal":(91,103,111,255),"glow":(225,111,53,255)},
}

def frame(fid: str, clip: str, phase: int) -> Image.Image:
    p=PAL[fid]; im=Image.new("RGBA",(128,128),(0,0,0,0)); d=ImageDraw.Draw(im)
    lift=8+phase*3 if clip=="jump" else 0
    reach=(0,15,6)[phase] if clip in ("jab","ftilt","fsmash") else (4 if phase else -2) if clip in ("walk","run") else 0
    lean=(0,3,1)[phase] if clip in ("jab","ftilt") else (-5,8,1)[phase] if clip=="fsmash" else (2 if phase==0 else -2) if clip in ("walk","run") else 0
    if clip=="hit_light": lean=-5+phase*3
    if clip=="ko":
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
        d.polygon([(hx,hy-7),(min(126,hx+20),hy-14),(min(122,hx+15),hy+2),(hx-2,hy+3)],fill=p["glow"] if clip=="fsmash" and phase==1 else p["metal"],outline=p["ink"])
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
    if clip in ("walk","run"):
        d.line((21,116,37,113),fill=p["glow"],width=2); d.line((89,116,105,113),fill=p["glow"],width=2)
    if clip in ("jab","ftilt","fsmash") and phase==1:
        d.line((104,42,119,37),fill=p["glow"],width=2); d.line((107,51,123,51),fill=p["glow"],width=2)
    if clip=="hit_light":
        d.line((23,38,14,29),fill=p["glow"],width=3); d.line((98,25,109,18),fill=p["glow"],width=3)
    return im.resize((CELL,CELL),Image.Resampling.NEAREST)

def generate(root: Path) -> None:
    total=sum(len(d) for _,d,*_ in CLIPS); rows=(total+COLS-1)//COLS
    manifest={"version":2,"atlases":[]}; inventory=[]
    for fid in ("kaelen","torga"):
        folder=root/"assets"/"fighters"/fid; folder.mkdir(parents=True,exist_ok=True)
        atlas=Image.new("RGBA",(COLS*CELL,rows*CELL),(0,0,0,0)); clips={}; cursor=0
        for name,durations,loop,move_id,event_frame in CLIPS:
            frames=[]
            for i,duration in enumerate(durations):
                x=(cursor%COLS)*CELL; y=(cursor//COLS)*CELL
                atlas.alpha_composite(frame(fid,name,i),(x,y))
                events=["hit_active_start","sfx_attack","vfx_impact"] if event_frame==i else []
                frames.append({"x":x,"y":y,"w":CELL,"h":CELL,"duration_ticks":duration,"anchor":dict(ANCHOR),"events":events}); cursor+=1
            clips[name]={"fps":60,"loop":loop,"frames":frames,**({"move_id":move_id} if move_id else {})}
        atlas.save(folder/"atlas.png",format="PNG",optimize=True,compress_level=9)
        animation={"version":1,"atlas_id":fid,"texture_size":[COLS*CELL,rows*CELL],"cell_size":CELL,"anchor_space":"frame-local-pixels","clips":clips}
        (folder/"anim.json").write_text(json.dumps(animation,indent=2)+"\n",encoding="utf-8")
        manifest["atlases"].append({"id":fid,"texture":f"assets/fighters/{fid}/atlas.png","animation":f"assets/fighters/{fid}/anim.json","move_catalog":"assets/data/moves.json","required_clips":[c[0] for c in CLIPS],"license":{"creator":"Ember Clash Procedural Art Spike","license":"UNLICENSED - owner approval required","source":"tools/art/generate_pixel_art_spike.py (original procedural drawing)"}})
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
    print("Generated 2 original fighter atlases: 9 clips and 23 frames each.")
    print("Structural validation passed; visual, licensing and runtime reviews remain open.")
    return 0

if __name__=="__main__": raise SystemExit(main())
