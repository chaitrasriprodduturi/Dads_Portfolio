"""Import user-supplied artwork files from URLs into the portfolio (re-runnable; duplicates are reused)."""
import os
import sys
from urllib.parse import unquote

import requests
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
API = "http://localhost:8001/api"
B = "https://customer-assets-lxgj4vgw.emergentagent.net/wingman/9fe61670-16a6-4c15-82fd-b5d2f5ba66ca/attachments/"

# (file names, project title, categories, template)
ITEMS = [
    (["9a5654335c6c401e93af6e545cfba544_AWHC_REDEIGN_Shri%20Bandaru%20Dattatreya%20Garu_1.jpg"], "AWH Clinics Event Invitation", ["Posters", "Invitations"], "poster"),
    (["5d5d64e89c404dd8ab8b3e6ca0a3cf39_Mark%20Elevate%20logo_white.jpg"], "Mark Elevate Logo", ["Logo Design", "Brand Identity"], "brand"),
    (["17d100c292c5471bb57a7e33774bda34_Junun_V09.jpg"], "Junun Film Poster", ["Posters"], "poster"),
    (["9e7a3bdfee354d4286954e5a7fb57ed2_new%20year%20tamil.jpg"], "DataSwitch Puthandu Vazthukal", ["Social Media Designs"], "gallery"),
    ([f"{h}_Parve%20moisturizer_{i}.jpg" for i, h in enumerate(["d331863a694f4d59a5791cc49a080bdd", "a66d39150ca24690801f8cdcf91a36cd", "85d064f07e3b4445bb6ebaaba2533dc5", "6a94cae2b3a148aab108b073f135dc03", "2169bd0b67b74f7a867d394e48b8f3e9"], 1)], "Amazon Product Images", ["UI & Digital Design"], "gallery"),
    (["cad302ed9d5d4211bc132b0915cebe68_Moms%20mix_packaging_fnl_edit.pdf"], "Moms Mix Packaging", ["Packaging Design"], "publication"),
    (["95e575d411774f9eb7b355a3dd3884a3_Hospital_Case%20study.pdf"], "Hospital Case Study", ["Brochures & Catalogues"], "publication"),
    (["861b31564ed042828340051ff964b496_Newsletter_modified_2025_V09.pdf"], "Newsletter 2025", ["Brochures & Catalogues"], "publication"),
    (["e42d6caa0765447e9403c65a985239ab_Evolve%20Print_Brochure.pdf"], "Evolve Print Brochure", ["Brochures & Catalogues"], "publication"),
    (["faf8e9d0d5e0464da69ed401430e119c_YFI_LCO_PAMPLEHT.pdf"], "YFI LCO Pamphlet", ["Brochures & Catalogues"], "publication"),
    (["6a9592f83cb54606b42d767e1bab9b5b_Vedmantra_VC_fnl_green.pdf"], "Vedmantra Visiting Card", ["Print Design"], "publication"),
    (["68c4b8fcbbfb4d28a7ad5aadfedf11c1_Dynapix_web_video_fnl.mp4"], "Dynapix Web Video", ["Motion Graphics"], "video"),
    (["965fc7a370c249b8930b4a699d4b8282_octopus_Final.mp4"], "Octopus", ["Motion Graphics"], "video"),
    (["750a4b470d3b46979705f787aeff1ba5_Sleep%20reel.mp4"], "Sleep Reel", ["Motion Graphics"], "video"),
    (["17b3369e921347feac6432e6cdf1c7f2_Spider_1080x1920.mp4"], "Spider", ["Motion Graphics"], "video"),
    (["998c10c35c9141b9a2c46c531551efc0_Video-3781.mp4"], "Video 3781", ["Motion Graphics"], "video"),
    (["2d6f5b31047c4a368f1a3ff9700d35dd_Stopmotion_V02.mp4"], "Stop Motion", ["Motion Graphics"], "video"),
    (["b9b4fa4794cd41109f693b8ad0f6163b_pink%20saree.mp4"], "Pink Saree", ["Motion Graphics"], "video"),
]


def main():
    s = requests.Session()
    s.post(f"{API}/auth/login", json={"email": os.environ["ADMIN_EMAIL"], "password": os.environ["ADMIN_PASSWORD"]}).raise_for_status()
    s.cookies.set("np_admin", s.cookies.get("np_admin"))
    cats = {c["name"]: c["id"] for c in s.get(f"{API}/admin/categories").json()}
    existing = {x for p in s.get(f"{API}/admin/projects").json()["projects"] for x in (p["title"], p["slug"])}
    for files, title, cnames, template in ITEMS:
        if title in existing or title.lower().replace(" ", "-") in existing:
            print("skip", title); continue
        mids = []
        for f in files:
            try:
                r = requests.get(B + f, timeout=300); r.raise_for_status()
                name = unquote(f.split("_", 1)[1])
                up = s.post(f"{API}/admin/media", files={"file": (name, r.content)}, data={"folder": "Client uploads"}, timeout=600)
                up.raise_for_status()
                mids.append(up.json()["media"]["id"])
            except Exception as e:  # noqa: BLE001
                print("FAILED", title, f, str(e)[:150])
        if not mids:
            continue
        res = s.post(f"{API}/admin/projects/batch", json={"media_ids": mids, "mode": "grouped", "title": title,
                                                         "category_ids": [cats[c] for c in cnames if c in cats], "status": "published"}).json()
        pid = res["created"][0]["id"]
        p = s.get(f"{API}/admin/projects/{pid}").json()["project"]
        p["template"] = template
        for b in p["blocks"]:
            if b["type"] == "pdf":
                b["data"]["allow_download"] = False
        s.put(f"{API}/admin/projects/{pid}", json=p).raise_for_status()
        print("ok", title, len(mids))
        sys.stdout.flush()


if __name__ == "__main__":
    main()
