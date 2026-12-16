"""One-off import of publicly accessible artwork from the previous Wix portfolio."""
import os
import sys

import requests
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
API = "http://localhost:8001/api"
WIX = "https://static.wixstatic.com/media/"

# (wix media ids, project title, category names)
ITEMS = [
    (["0f46b5_f23202498c3a4d9fae0cabfedda50a1b~mv2.jpg"], "Weed Shiva", ["Illustrations"]),
    (["0f46b5_53e069f9995d4d2b9804e8e5c9e33571~mv2.jpg"], "Black Baby", ["Illustrations"]),
    (["0f46b5_048b2288723e4003b8f3619258eb61fc~mv2.jpg"], "Backdrop", ["Event Branding"]),
    (["0f46b5_36d9ae6b532d47a9bf7d7b13ef5a9044~mv2.png"], "Artboard 2", ["Logo Design"]),
    (["0f46b5_ecd1741aed6f470f89745d9a2013d5cb~mv2.jpg"], "Wow Mom Logo", ["Logo Design"]),
    (["0f46b5_06b8cb022a3943e58bdf4c47f0ceac44~mv2.jpg"], "Aabharan Logo Mockup", ["Logo Design"]),
    (["0f46b5_4da5da659d2d479bb98f4f15758cefe6~mv2.png"], "Super Request Logo", ["Logo Design"]),
    (["0f46b5_26b8c5c982c440e596c0e2c23321bb0d~mv2.png"], "Dune Drops Package Mockup", ["Packaging Design"]),
    (["0f46b5_08a57256f51f4c589420dee63570a6a9~mv2.jpg"], "Dangler Blueberry", ["Print Design"]),
    (["0f46b5_ee13e8e5eed4473b9d540ca19708a58c~mv2.png", "0f46b5_803736f47f5f4b6ab3bd770aea1c188a~mv2.png"], "Bliss Flyers", ["Print Design"]),
    (["0f46b5_b96a20fd5e044b278972a8116256e474~mv2.jpg"], "Donate Blood", ["Posters"]),
    (["0f46b5_8b36ce7969334d8ca4146b61a6699c26~mv2.png"], "Namaste Hyd", ["Social Media Designs"]),
    (["0f46b5_191f4f7389ea48d99c932bde3eb7f077~mv2.png"], "Josh", ["Social Media Designs"]),
    (["0f46b5_04bf80085f024542945a479bda2d2c86~mv2.png"], "Groundnut Oil Post", ["Social Media Designs"]),
    (["0f46b5_577021610ccb40409fea8b649706db33~mv2.jpg"], "Rajgad to Torna Weekend", ["Social Media Designs"]),
    (["0f46b5_7fda1223365b49189f4236ae273896c0~mv2.jpg"], "Guwahati Itinerary", ["Social Media Designs"]),
    (["0f46b5_2697f03b86824241a0f28bef267648a0~mv2.jpg"], "9th March", ["Social Media Designs"]),
    (["0f46b5_44a5fab31efa46a78363b7979ba084b5~mv2.jpg"], "5th March", ["Social Media Designs"]),
    (["0f46b5_fdac09f7279541e892a455ab3ac2fb87~mv2.jpg"], "03.1", ["Social Media Designs"]),
    (["0f46b5_4a8bfce3da7243ada2562b57d5182932~mv2.jpg"], "16th April", ["Social Media Designs"]),
    (["0f46b5_82a8631ed8384512b0b65c6664143ca6~mv2.jpg"], "AD Post 1", ["Social Media Designs", "Advertising Campaigns"]),
]


def main():
    s = requests.Session()
    s.post(f"{API}/auth/login", json={"email": os.environ["ADMIN_EMAIL"], "password": sys.argv[1] if len(sys.argv) > 1 else os.environ["ADMIN_PASSWORD"]}).raise_for_status()
    s.cookies.set("np_admin", s.cookies.get("np_admin"))
    cats = {c["name"]: c["id"] for c in s.get(f"{API}/admin/categories").json()}
    failed = []
    for wix_ids, title, cnames in ITEMS:
        mids = []
        for w in wix_ids:
            try:
                r = requests.get(WIX + w, timeout=120)
                r.raise_for_status()
                if len(r.content) > 55 * 1024 * 1024:
                    r = requests.get(f"{WIX}{w}/v1/fit/w_6000,h_6000,q_95/{w}", timeout=120)
                ext = w.rsplit(".", 1)[-1]
                up = s.post(f"{API}/admin/media", files={"file": (f"{title}.{ext}", r.content)}, data={"folder": "Wix import"}, timeout=300)
                up.raise_for_status()
                mids.append(up.json()["media"]["id"])
            except Exception as e:  # noqa: BLE001
                failed.append((title, w, str(e)[:100]))
        if mids:
            res = s.post(f"{API}/admin/projects/batch", json={"media_ids": mids, "mode": "grouped", "title": title,
                                                             "category_ids": [cats[c] for c in cnames if c in cats], "status": "published"})
            print(title, res.status_code)
    print("FAILED", failed)


if __name__ == "__main__":
    main()
