"""Seed 10 more dummy users (batch 2) on Construction Connect live site.

Idempotent-ish: if a dummy profile already exists on the live site, that
user's content is skipped (no duplicates). Run after seed_dummy_users.py
when reseeding after a free-tier reset.
Real stock photos/videos: Pexels free license. Profile pics: AI-generated
fictional faces in dummy-profile-pics/.
"""
import base64, io, json, os, subprocess, time, urllib.request, urllib.error
from PIL import Image

B = os.environ.get("CC_BASE", "https://construction-connect-tl0v.onrender.com")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = "/tmp/cc_seed2"; os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0"}

# Pexels free-license photo ids (verified via pexels.com search, 2027-01-01)
PHOTOS = {
    "crane1": 7108774, "crane2": 5511075, "crane3": 14341055, "crane4": 15532135,
    "crane5": 2079622, "crane6": 13199169, "crane7": 392031, "crane8": 12181669,
    "apt1": 34940630, "apt2": 17411447, "apt3": 30784290, "apt4": 5050304,
    "apt5": 15667589, "apt6": 2079234, "apt7": 1693946, "apt8": 21728408,
    "int1": 15242038, "int2": 6980717, "int3": 7533755, "int4": 6492397,
    "int5": 6301177, "int6": 6636314, "int7": 8186486, "int8": 13722888,
    "mat1": 6473974, "mat2": 29817952,
}
# Pexels free-license video files (HEAD-verified direct file URLs)
VIDEOS = {
    "site1": "https://videos.pexels.com/video-files/5674342/5674342-hd_1920_1080_30fps.mp4",
    "site2": "https://videos.pexels.com/video-files/5349086/5349086-hd_1920_1080_30fps.mp4",
    "site3": "https://videos.pexels.com/video-files/855271/855271-hd_1920_1080_25fps.mp4",
    "night": "https://videos.pexels.com/video-files/7169070/7169070-hd_1280_720_25fps.mp4",
    "aerial": "https://videos.pexels.com/video-files/14143445/14143445-hd_1280_720_25fps.mp4",
    "city": "https://videos.pexels.com/video-files/2835998/2835998-hd_1280_720_24fps.mp4",
    "sky": "https://videos.pexels.com/video-files/11301678/11301678-hd_1280_720_30fps.mp4",
    "machinery": "https://videos.pexels.com/video-files/4392870/4392870-hd_1280_720_60fps.mp4",
    "cranevid": "https://videos.pexels.com/video-files/856350/856350-hd_1280_720_30fps.mp4",
    "forklift": "https://videos.pexels.com/video-files/6194507/6194507-hd_1280_720_30fps.mp4",
    "loading": "https://videos.pexels.com/video-files/9856371/9856371-hd_1280_720_60fps.mp4",
    "forklift2": "https://videos.pexels.com/video-files/4477603/4477603-hd_1280_720_30fps.mp4",
    "living1": "https://videos.pexels.com/video-files/3769951/3769951-hd_1920_1080_25fps.mp4",
    "living2": "https://videos.pexels.com/video-files/7533207/7533207-hd_1280_720_60fps.mp4",
    "living3": "https://videos.pexels.com/video-files/5824189/5824189-hd_1280_720_24fps.mp4",
}

def download(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 10000:
        return dest
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=180) as r, open(dest, "wb") as f:
        while True:
            chunk = r.read(1 << 20)
            if not chunk: break
            f.write(chunk)
    return dest

def photo_data_url(key, w=1080, h=1080):
    pid = PHOTOS[key]
    dest = os.path.join(OUT, f"photo_{pid}.jpg")
    download(f"https://images.pexels.com/photos/{pid}/pexels-photo-{pid}.jpeg?auto=compress&cs=tinysrgb&w=1400", dest)
    img = Image.open(dest).convert("RGB")
    # center crop to target aspect
    tw, th = w / h, img.width / img.height
    if th > tw:
        nw = int(img.height * tw); x = (img.width - nw) // 2
        img = img.crop((x, 0, x + nw, img.height))
    else:
        nh = int(img.width / tw); y = (img.height - nh) // 2
        img = img.crop((0, y, img.width, y + nh))
    img = img.resize((w, h))
    buf = io.BytesIO(); img.save(buf, "JPEG", quality=82)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()

def profile_pic_url(key):
    p = os.path.join(HERE, "dummy-profile-pics", f"{key}.jpg")
    with open(p, "rb") as f:
        return "data:image/jpeg;base64," + base64.b64encode(f.read()).decode()

def make_reel(key, clip_keys):
    """Concat/loop real stock clips, vertical 720x1280, ~30 seconds."""
    inputs = []
    for ck in clip_keys:
        dest = os.path.join(OUT, f"vid_{ck}.mp4")
        download(VIDEOS[ck], dest)
        inputs.append(dest)
    out = os.path.join(OUT, f"reel_{key}.mp4")
    if os.path.exists(out) and os.path.getsize(out) > 100000:
        return out
    # normalize each clip then concat with loop to reach 30s
    norm = []
    for i, src in enumerate(inputs):
        n = os.path.join(OUT, f"norm_{key}_{i}.mp4")
        subprocess.run(["ffmpeg", "-y", "-i", src, "-vf",
                        "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=30",
                        "-an", "-c:v", "libx264", "-crf", "26", "-preset", "veryfast",
                        "-pix_fmt", "yuv420p", n], check=True, capture_output=True)
        norm.append(n)
    listfile = os.path.join(OUT, f"list_{key}.txt")
    with open(listfile, "w") as f:
        for _ in range(6):
            for n in norm:
                f.write(f"file '{n}'\n")
    subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", listfile,
                    "-t", "30", "-c:v", "libx264", "-crf", "26", "-preset", "veryfast",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", out],
                   check=True, capture_output=True)
    return out

COOKIES = {}
DUMMY_PASSWORD = os.environ.get("CC_DUMMY_PASSWORD", "Dummy@2027cc")
def api(method, path, body=None):
    headers = {"Content-Type": "application/json"}
    dev = (body or {}).get("device_id")
    if dev and COOKIES.get(dev): headers["Cookie"] = COOKIES[dev]
    req = urllib.request.Request(B + path,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            sc = r.headers.get("Set-Cookie")
            if sc and dev: COOKIES[dev] = sc.split(";")[0]
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")

def ensure_account(u):
    """Dummy ko permanent login account do (login try, warna signup).
    Signup mein device_id dummy wala hi jata hai, isliye purani profile/posts
    account se jud jate hain."""
    dev = f"dummy-{u['key']}-cc2027"
    username = f"{u['key']}.cc"
    s, r = api("POST", "/api/auth/login", {"identifier": username,
                                           "password": DUMMY_PASSWORD, "device_id": dev})
    if s == 200:
        print(u["key"], "login ok"); return True
    s, r = api("POST", "/api/auth/signup", {
        "name": u["name"], "username": username,
        "email": f"{u['key']}@constructionconnect.example",
        "phone": u["phone"], "role": u["role"], "city": u["city"],
        "password": DUMMY_PASSWORD, "device_id": dev})
    print(u["key"], "signup", s, "" if s == 200 else r)
    return s == 200

USERS = [
 dict(key="jignesh", name="Jignesh Solanki", role="contractor", city="Bharuch", phone="9000000006",
      firm="Solanki Construction", area="Zadeshwar, Ankleshwar", trades="RCC work, Brickwork, Plaster, Waterproofing",
      experience="10 years", wants="",
      posts=[("Foundation work in progress at Zadeshwar. Strong footing today means a safe home for decades. We handle complete RCC work for homes and small buildings in Bharuch and Ankleshwar.",
              ["construction","bharuch","contractor","rccwork","homebuilding"], "crane2"),
             ("Plaster finishing with clean lines and proper curing. Small details decide how a home feels after handover.",
              ["finishing","plaster","bharuch","contractor","qualitywork"], "crane6")],
      reel=("Site progress from Bharuch. Watch the structure rise, floor by floor.",
            ["bharuch","construction","contractor","sitework","reels"], ["site1","machinery"]),
      story=("Column casting started today in Zadeshwar", True, "crane1"),
      req=("work-available", "RCC and finishing work available in Bharuch and Ankleshwar",
           "Experienced team for RCC, brickwork, plaster and waterproofing for homes and small commercial buildings. Site visit and estimate can be arranged. Message me on chat to discuss your project.",
           "Rate as per work")),
 dict(key="hardik", name="Hardik Mehta", role="contractor", city="Gandhinagar", phone="9000000007",
      firm="Mehta Buildcon", area="Sargasan, Kudasan", trades="Turnkey homes, Renovation, Interior civil work",
      experience="7 years", wants="",
      posts=[("Turnkey home project taking shape in Sargasan. From foundation to finishing, one team, one responsibility.",
              ["gandhinagar","turnkey","contractor","homebuilding","construction"], "crane5"),
             ("Renovation done right: old walls, new life. Sharing a glimpse of our recent home renovation work.",
              ["renovation","gandhinagar","interior","contractor","homemakeover"], "int6")],
      reel=("Building homes in Gandhinagar, one floor at a time.",
            ["gandhinagar","construction","contractor","newhome","reels"], ["aerial","site2"]),
      story=("Slab shuttering check before tomorrow's casting", False, "crane3"),
      req=("work-available", "Turnkey home construction and renovation in Gandhinagar",
           "We take turnkey home projects and renovations in Gandhinagar, from structure to finishing. Transparent stage-wise work and regular photo updates. Message me on chat for a site visit.",
           "Estimate after site visit")),
 dict(key="bhavesh", name="Bhavesh Kapadia", role="builder", city="Surat", phone="9000000008",
      firm="Kapadia Developers", area="Pal, Adajan", trades="Residential towers, Row houses, Commercial shops",
      experience="14 years", wants="",
      posts=[("Our residential tower in Pal is rising fast. Thoughtful layouts, ample parking and honest construction for Surat families.",
              ["surat","builder","newhome","realestate","residential"], "apt1"),
             ("Evening view from our project site. Every floor is checked by our engineers before the next slab.",
              ["surat","construction","builder","quality","siteupdate"], "crane8")],
      reel=("A new landmark rising in Surat. Follow the journey.",
            ["surat","builder","construction","newhome","reels"], ["night","site3"]),
      story=("Tower crane at work, 9th floor in progress", True, "crane4"),
      req=("work-available", "2 and 3 BHK flats in Pal, Surat",
           "Residential tower with 2 and 3 BHK flats in Pal, Surat. Sample flat visit available on weekends. Message me on chat for floor plans and details.",
           "Price on enquiry")),
 dict(key="priya", name="Priya Vora", role="builder", city="Rajkot", phone="9000000009",
      firm="Vora Developers", area="Kalawad Road, Mavdi", trades="Apartments, Row houses, Plotted development",
      experience="8 years", wants="",
      posts=[("Green surroundings, spacious balconies and homes full of light. Our new project on Kalawad Road, Rajkot.",
              ["rajkot","builder","newhome","apartments","realestate"], "apt3"),
             ("Sample flat interiors are ready. Come and feel the space before you decide.",
              ["rajkot","sampleflat","interior","builder","home"], "int3")],
      reel=("Homes taking shape in Rajkot. A quick look at our site.",
            ["rajkot","builder","construction","homes","reels"], ["sky","cranevid"]),
      story=("Sample flat ready for visits this weekend", True, "int1"),
      req=("work-available", "Row houses and flats on Kalawad Road, Rajkot",
           "Row houses and 2/3 BHK flats available on Kalawad Road, Rajkot. Clear titles and bank loan assistance available. Message me on chat for details and site visit.",
           "Price on enquiry")),
 dict(key="amit", name="Amit Thakkar", role="broker", city="Ahmedabad", phone="9000000010",
      firm="Thakkar Property", area="SG Highway, Gota", trades="Flats, Plots, Commercial shops, Resale homes",
      experience="9 years", wants="",
      posts=[("SG Highway side is growing fast. If you are planning a flat or shop investment in Ahmedabad, I can help you compare the right options.",
              ["ahmedabad","property","broker","realestate","investment"], "apt6"),
             ("Ready-to-move resale flats in well-maintained societies. Tell me your budget and preferred area on chat.",
              ["ahmedabad","flats","resale","property","home"], "apt4")],
      reel=("Ahmedabad property walkthrough: flats and plots in growing areas.",
            ["ahmedabad","property","realestate","broker","reels"], ["city","aerial"]),
      story=("New resale options near Gota this week", False, "apt7"),
      req=("property-sale-rent", "Flats and shops available near SG Highway, Ahmedabad",
           "Resale flats and commercial shops available near SG Highway and Gota, Ahmedabad. Clear title options for families and investors. Message me on chat with your budget.",
           "As per size and location")),
 dict(key="neha", name="Neha Rana", role="broker", city="Surat", phone="9000000011",
      firm="Rana Realty", area="Vesu, Piplod", trades="Luxury flats, Row houses, Plots",
      experience="6 years", wants="",
      posts=[("Vesu and Piplod remain Surat's most loved addresses. Sharing a glimpse of the lifestyle homes coming up here.",
              ["surat","vesu","property","broker","luxuryhomes"], "apt5"),
             ("A calm living room makes a house a home. This is the kind of space families ask me for every week.",
              ["surat","interior","home","property","broker"], "int5")],
      reel=("Surat's finest neighbourhoods, one walkthrough at a time.",
            ["surat","property","vesu","realestate","reels"], ["living1","living2"]),
      story=("Site visits lined up in Vesu this Sunday", False, "apt2"),
      req=("property-sale-rent", "Luxury flats and row houses in Vesu and Piplod, Surat",
           "Premium flats and row houses available in Vesu and Piplod, Surat. Options for families looking to upgrade. Message me on chat with your requirement and budget.",
           "Price on enquiry")),
 dict(key="rajesh", name="Rajesh Agarwal", role="supplier", city="Ahmedabad", phone="9000000012",
      firm="Agarwal Building Materials", area="Naroda, Odhav", trades="Cement, TMT steel, Bricks, Sand, Aggregate",
      experience="16 years", wants="",
      posts=[("Fresh cement stock at our Naroda godown. We supply to sites across Ahmedabad with on-time delivery.",
              ["cement","ahmedabad","buildingmaterial","supplier","construction"], "mat1"),
             ("Bulk material, ready for dispatch. Send your site requirement on chat and get today's rates.",
              ["steel","cement","ahmedabad","supplier","sitework"], "mat2")],
      reel=("Inside our godown: material ready for your site.",
            ["ahmedabad","cement","steel","supplier","reels"], ["forklift","loading"]),
      story=("Two trucks dispatched to SG Highway sites today", True, "mat1"),
      req=("material-available", "Cement, steel and aggregate supply in Ahmedabad",
           "We supply cement, TMT steel, bricks, sand and aggregate to construction sites across Ahmedabad. Bulk and retail both available. Message me on chat with your material list for rates.",
           "Rates as per quantity")),
 dict(key="sanjay", name="Sanjay Parmar", role="supplier", city="Vadodara", phone="9000000013",
      firm="Parmar Tiles and Sanitary", area="Manjalpur, Makarpura", trades="Tiles, Sanitary ware, Bathroom fittings, Paints",
      experience="11 years", wants="",
      posts=[("New tile collections have arrived: floor, wall and parking tiles in every size and finish.",
              ["tiles","vadodara","supplier","homedecor","buildingmaterial"], "int7"),
             ("A beautiful bathroom starts with the right fittings. Visit our Manjalpur store to compare designs.",
              ["sanitary","bathroom","vadodara","tiles","home"], "int2")],
      reel=("Tiles, sanitary and paints under one roof in Vadodara.",
            ["vadodara","tiles","supplier","home","reels"], ["loading","forklift2"]),
      story=("New wall tile designs just unpacked", False, "int4"),
      req=("material-available", "Tiles and sanitary supply in Vadodara",
           "Floor and wall tiles, sanitary ware, bathroom fittings and paints available in Vadodara at wholesale and retail rates. Message me on chat with your requirement.",
           "Rates as per quantity")),
 dict(key="rohit", name="Rohit Chauhan", role="customer", city="Ahmedabad", phone="9000000014",
      firm="", area="Gota", trades="", experience="", wants="I want to buy a flat",
      posts=[("Flat hunting in Ahmedabad has begun. Looking for a 3 BHK near Gota with good light and ventilation. Suggestions welcome.",
              ["ahmedabad","flathunting","newhome","family","3bhk"], "apt8"),
             ("This is the kind of living room we dream of. Learning a lot from builders and brokers here.",
              ["dreamhome","interior","ahmedabad","home","ideas"], "int8")],
      reel=("Our home search journey in Ahmedabad begins.",
            ["ahmedabad","newhome","flathunting","family","reels"], ["living3","living1"]),
      story=("Visited three flats today. Shortlisting!", False, "apt4"),
      req=("property-wanted", "Looking for a 3 BHK flat near Gota, Ahmedabad",
           "We are looking for a 3 BHK flat near Gota or SG Highway, Ahmedabad, ready to move or near possession. Clear title and good society preferred. Please message me on chat with details.",
           "Budget to be discussed")),
 dict(key="divya", name="Divya Bhatt", role="customer", city="Vadodara", phone="9000000015",
      firm="", area="Gotri", trades="", experience="", wants="I want to build a house",
      posts=[("We have a plot in Gotri, Vadodara and our home journey begins. Excited to learn from contractors here.",
              ["vadodara","dreamhome","homebuilding","plot","family"], "crane7"),
             ("Shortlisting designs with a bright, open living space. What would you suggest for a ground plus one home?",
              ["homedesign","vadodara","interior","dreamhome","ideas"], "int1")],
      reel=("From plot to home: our Vadodara journey starts now.",
            ["vadodara","dreamhome","homebuilding","plot","reels"], ["site2","sky"]),
      story=("Plot measurement done. Next step: design!", False, "crane2"),
      req=("construction-wanted", "Looking for a contractor to build a home in Gotri, Vadodara",
           "We have a plot in Gotri, Vadodara and want to build a ground plus one home. Looking for an experienced contractor who can share an estimate and past work. Please message me on chat.",
           "Budget to be discussed")),
]

OLD = [
 dict(key="ramesh", name="Ramesh Patel", role="contractor", city="Surat", phone="9000000001"),
 dict(key="sneha", name="Sneha Desai", role="builder", city="Ahmedabad", phone="9000000002"),
 dict(key="vikram", name="Vikram Shah", role="broker", city="Vadodara", phone="9000000003"),
 dict(key="mahesh", name="Mahesh Trivedi", role="supplier", city="Rajkot", phone="9000000004"),
 dict(key="kavita", name="Kavita Joshi", role="customer", city="Surat", phone="9000000005"),
]

def author(u):
    return {"device_id": f"dummy-{u['key']}-cc2027", "name": u["name"], "role": u["role"],
            "city": u["city"], "phone": u["phone"]}

def main():
    s, r = api("GET", "/api/profiles")
    existing = {p["name"] for p in r.get("profiles", [])}
    print("existing profiles:", sorted(existing))
    results = {"profiles":0,"posts":0,"reels":0,"stories":0,"requirements":0,
               "likes":0,"comments":0,"replies":0,"skipped":[],"fails":[]}
    post_ids, reel_ids = {}, {}
    for u in USERS:
        ensure_account(u)
        if u["name"] in existing:
            print(u["key"], "already exists, skipping content")
            results["skipped"].append(u["key"]); continue
        a = author(u)
        s, r = api("POST", "/api/profile", {**a, "firm": u["firm"], "area": u["area"],
                   "trades": u["trades"], "wants": u["wants"], "experience": u["experience"],
                   "photo": profile_pic_url(u["key"])})
        print(u["key"], "profile", s); results["profiles"] += (s == 200)
        if s != 200: results["fails"].append(f"{u['key']} profile {s} {r}"); continue
        for i, (caption, tags, photo) in enumerate(u["posts"]):
            s, r = api("POST", "/api/feed", {**a, "caption": caption, "hashtags": tags,
                                             "photo": photo_data_url(photo)})
            print(u["key"], "post", i, s, r.get("post", {}).get("id"))
            if s == 200: results["posts"] += 1; post_ids[(u["key"], i)] = r["post"]["id"]
            else: results["fails"].append(f"{u['key']} post{i} {s} {r}")
            time.sleep(0.4)
        try:
            path = make_reel(u["key"], u["reel"][2])
            with open(path, "rb") as f: vid = base64.b64encode(f.read()).decode()
            print(u["key"], "reel KB", len(vid) // 1024)
            s, r = api("POST", "/api/reels", {**a, "caption": u["reel"][0], "hashtags": u["reel"][1],
                                              "video": "data:video/mp4;base64," + vid})
            print(u["key"], "reel", s, r.get("reel", {}).get("id"))
            if s == 200: results["reels"] += 1; reel_ids[u["key"]] = r["reel"]["id"]
            else: results["fails"].append(f"{u['key']} reel {s} {r}")
        except Exception as e:
            results["fails"].append(f"{u['key']} reel exc {e}"); print(u["key"], "reel EXC", e)
        cap, hl, photo = u["story"]
        s, r = api("POST", "/api/stories", {**a, "caption": cap,
                   "hashtags": ["siteupdate", u["city"].lower()],
                   "photo": photo_data_url(photo, 1080, 1920), "highlight": hl})
        print(u["key"], "story", s); results["stories"] += (s == 200)
        if s != 200: results["fails"].append(f"{u['key']} story {s} {r}")
        cat, title, details, budget = u["req"]
        s, r = api("POST", "/api/requirements", {**a, "category": cat, "title": title,
                                                 "details": details, "budget": budget})
        print(u["key"], "req", s); results["requirements"] += (s == 200)
        if s != 200: results["fails"].append(f"{u['key']} req {s} {r}")
        time.sleep(0.5)

    for u in OLD:
        ensure_account(u)
    everyone = {u["key"]: u for u in USERS + OLD}
    COMMENTS = [
        ("divya", "jignesh", 0, "Neat work. We are planning a home in Vadodara, would love your guidance."),
        ("jignesh", "divya", 0, "Thank you! Happy to help. Message me on chat whenever you are ready."),
        ("rohit", "amit", 1, "I am looking near Gota. Please share suitable 3 BHK options."),
        ("amit", "rohit", 0, "Sure, I will message you a few good options with details."),
        ("priya", "rajesh", 0, "Good to know. We will need regular material supply for our Rajkot site."),
        ("sanjay", "neha", 1, "Beautiful space. We have similar tile and fitting collections in Vadodara."),
        ("bhavesh", "hardik", 0, "Turnkey approach builds real trust. Well done."),
        ("kavita", "priya", 1, "Sample flat looks lovely. All the best for the project!"),
        ("ramesh", "bhavesh", 1, "Quality checks like these matter. Keep it up."),
        ("neha", "divya", 1, "Open living spaces are the best choice for family homes."),
    ]
    comment_ids = {}
    for actor_key, owner_key, pi, text in COMMENTS:
        pid = post_ids.get((owner_key, pi))
        if not pid: continue
        s, r = api("POST", "/api/comments", {**author(everyone[actor_key]),
                                             "type": "feed", "id": pid, "text": text})
        print("comment", actor_key, "->", owner_key, s)
        if s == 200:
            results["comments"] += 1
            comment_ids[(actor_key, owner_key, pi)] = r["comment"]["id"]
        time.sleep(0.3)
    REPLIES = [
        ("divya", "jignesh", "divya", 0, "Thank you, I will message you our plot details."),
        ("rohit", "amit", "rohit", 0, "Great, looking forward to the options."),
    ]
    for actor_key, commenter_key, owner_key, pi, text in REPLIES:
        pid = post_ids.get((owner_key, pi)); cid = comment_ids.get((commenter_key, owner_key, pi))
        if not pid or not cid: continue
        s, r = api("POST", "/api/comments", {**author(everyone[actor_key]), "type": "feed",
                                             "id": pid, "text": text, "parent_id": cid})
        print("reply", actor_key, s); results["replies"] += (s == 200)
        time.sleep(0.3)

    keys = list(everyone.keys())
    for (owner_key, pi), pid in post_ids.items():
        others = [k for k in keys if k != owner_key]
        start = (keys.index(owner_key) + pi * 3) % len(others)
        for liker_key in [others[(start + j) % len(others)] for j in range(3)]:
            s, r = api("POST", "/api/like", {**author(everyone[liker_key]), "type": "feed", "id": pid})
            if s == 200 and r.get("liked"): results["likes"] += 1
            time.sleep(0.15)
    for owner_key, rid in reel_ids.items():
        others = [k for k in keys if k != owner_key]
        start = keys.index(owner_key) % len(others)
        for liker_key in [others[(start + j) % len(others)] for j in range(3)]:
            s, r = api("POST", "/api/like", {**author(everyone[liker_key]), "type": "reel", "id": rid})
            if s == 200 and r.get("liked"): results["likes"] += 1
            time.sleep(0.15)
    print(json.dumps(results, indent=1))

if __name__ == "__main__":
    main()
