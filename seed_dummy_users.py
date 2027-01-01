import base64, io, json, math, os, random, subprocess, time, urllib.request, urllib.error
from PIL import Image, ImageDraw, ImageFont

B = os.environ.get("CC_BASE", "https://construction-connect-tl0v.onrender.com")
OUT = "/tmp/cc_seed"; os.makedirs(OUT, exist_ok=True)
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FR = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
def font(s, bold=True): return ImageFont.truetype(FB if bold else FR, s)

PALETTES = [
    ((255,183,77),(255,112,67),(38,50,56)),
    ((129,212,250),(2,136,209),(13,42,67)),
    ((255,213,79),(245,124,0),(46,35,20)),
    ((165,214,167),(46,125,50),(20,45,30)),
    ((206,147,216),(106,27,154),(40,20,60)),
    ((255,171,145),(216,67,21),(50,28,20)),
    ((144,202,249),(25,118,210),(15,35,60)),
    ((255,241,118),(251,192,45),(60,50,10)),
    ((128,203,196),(0,121,107),(12,45,42)),
    ((239,154,154),(198,40,40),(55,20,20)),
]

def scene(w, h, seed, title, subtitle, kind="building"):
    rnd = random.Random(seed)
    top, bot, dark = PALETTES[seed % len(PALETTES)]
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img, "RGBA")
    for y in range(h):
        t = y / h
        d.line([(0, y), (w, y)], fill=tuple(int(top[i] + (bot[i]-top[i])*t) for i in range(3)))
    # sun + clouds
    sx, sy, sr = int(w*0.78), int(h*0.16), int(w*0.09)
    d.ellipse([sx-sr, sy-sr, sx+sr, sy+sr], fill=(255, 248, 220, 235))
    for _ in range(5):
        cx, cy, cw = rnd.randint(0, w), rnd.randint(int(h*0.05), int(h*0.3)), rnd.randint(int(w*0.18), int(w*0.34))
        d.ellipse([cx, cy, cx+cw, cy+cw//3], fill=(255,255,255,90))
    ground = int(h*0.82)
    # buildings
    x = -20
    while x < w:
        bw = rnd.randint(int(w*0.16), int(w*0.3))
        bh = rnd.randint(int(h*0.3), int(h*0.62))
        shade = tuple(min(255, c + rnd.randint(-12, 30)) for c in dark)
        d.rectangle([x, ground-bh, x+bw, ground], fill=shade+(255,))
        cols, rows = max(2, bw//70), max(3, bh//90)
        for c in range(cols):
            for r in range(rows):
                wx = x + 18 + c*(bw-36)//max(1, cols-1) if cols > 1 else x+bw//2
                wy = ground-bh+24 + r*(bh-48)//max(1, rows-1)
                lit = rnd.random() < 0.55
                d.rectangle([wx-11, wy-14, wx+11, wy+14],
                            fill=(255, 224, 130, 255) if lit else (255,255,255,70))
        x += bw + rnd.randint(8, 40)
    if kind == "crane":
        cx = int(w*0.3); topy = int(h*0.14)
        d.line([(cx, ground), (cx, topy)], fill=(30,30,30,255), width=14)
        d.line([(cx-int(w*0.2), topy), (cx+int(w*0.42), topy)], fill=(30,30,30,255), width=12)
        d.line([(cx, topy), (cx+int(w*0.42), topy+int(h*0.1))], fill=(30,30,30,200), width=4)
        hx = cx+int(w*0.34)
        d.line([(hx, topy), (hx, topy+int(h*0.24))], fill=(30,30,30,255), width=5)
        d.rectangle([hx-55, topy+int(h*0.24), hx+55, topy+int(h*0.24)+70], fill=(245,197,24,255), outline=(30,30,30,255), width=4)
    if kind == "material":
        for i in range(4):
            bx = int(w*0.12) + i*int(w*0.2)
            for j in range(3-i):
                by = ground - (j+1)*int(h*0.075)
                d.rounded_rectangle([bx, by, bx+int(w*0.17), by+int(h*0.065)], 16,
                                    fill=(245,197,24,255) if (i+j) % 2 else (240,240,240,255),
                                    outline=(30,30,30,255), width=4)
    if kind == "plot":
        d.polygon([(int(w*0.08), ground), (int(w*0.5), int(h*0.55)), (int(w*0.92), ground)],
                  fill=(56,142,60,255))
        for px, py in [(0.3,0.72),(0.5,0.63),(0.7,0.72)]:
            d.line([(w*px, h*py), (w*px, h*py-70)], fill=(90,60,30,255), width=10)
            d.ellipse([w*px-45, h*py-160, w*px+45, h*py-60], fill=(46,125,50,255))
    d.rectangle([0, ground, w, h], fill=dark+(255,))
    d.rectangle([0, ground, w, ground+10], fill=(245,197,24,255))
    # title banner
    bh = int(h*0.17)
    d.rectangle([0, h-bh, w, h], fill=(22,24,29,242))
    d.rectangle([0, h-bh, w, h-bh+8], fill=(245,197,24,255))
    tf = font(int(w*0.052)); sf = font(int(w*0.034), False)
    d.text((int(w*0.06), h-bh+int(bh*0.16)), title, font=tf, fill=(255,255,255,255))
    d.text((int(w*0.06), h-bh+int(bh*0.58)), subtitle, font=sf, fill=(245,197,24,255))
    return img

def data_url(img, fmt="JPEG"):
    buf = io.BytesIO(); img.save(buf, fmt, quality=82)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()

COOKIES = {}
DUMMY_PASSWORD = os.environ.get("CC_DUMMY_PASSWORD", "Dummy@2027cc")
def post(path, body):
    headers = {"Content-Type": "application/json"}
    dev = (body or {}).get("device_id")
    if dev and COOKIES.get(dev): headers["Cookie"] = COOKIES[dev]
    req = urllib.request.Request(B+path, data=json.dumps(body).encode(),
                                 headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            sc = r.headers.get("Set-Cookie")
            if sc and dev: COOKIES[dev] = sc.split(";")[0]
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")

def ensure_account(u):
    """Dummy ko permanent login account do (login try, warna signup).
    Signup mein device_id dummy wala hi jata hai, isliye purani profile/posts
    account se jud jate hain."""
    dev = f"dummy-{u['key']}-cc2027"
    username = f"{u['key']}.cc"
    s, r = post("/api/auth/login", {"identifier": username,
                                    "password": DUMMY_PASSWORD, "device_id": dev})
    if s == 200:
        print(u["key"], "login ok"); return True
    s, r = post("/api/auth/signup", {
        "name": u["name"], "username": username,
        "email": f"{u['key']}@constructionconnect.example",
        "phone": u["phone"], "role": u["role"], "city": u["city"],
        "password": DUMMY_PASSWORD, "device_id": dev})
    print(u["key"], "signup", s, "" if s == 200 else r)
    return s == 200

USERS = [
 dict(key="ramesh", name="Ramesh Patel", role="contractor", city="Surat", phone="9000000001",
      firm="Patel Construction Works", area="Adajan, Pal", trades="RCC work, Brickwork, Plaster, Flooring, Finishing",
      experience="12 years", wants="",
      posts=[("Slab casting done right", "RCC slab work completed in Adajan, Surat",
              "Another RCC slab cast completed with proper curing and shuttering checks. Quality at every stage is how we work. Planning a home or a floor extension? Let us discuss your project.",
              ["construction","rccwork","surat","contractor","homebuilding"], "crane"),
             ("Finishing that speaks", "Tile and plaster finishing by our team",
              "Clean plaster lines and level tile flooring make all the difference in a finished home. Sharing a glimpse of our recent finishing work in Surat.",
              ["finishing","tiles","plaster","surat","contractor"], "building")],
      reel=("From foundation to finishing", "Watch a home take shape, step by step.",
            ["construction","homebuilding","surat","contractor","reels"], "crane"),
      story=("Site update: column work in progress", True),
      req=("work-available", "RCC and finishing work available in Surat",
           "Experienced team available for RCC, brickwork, plaster and flooring work for homes and small buildings in Surat. Site visit and estimate can be arranged. Message me on chat to discuss your project.",
           "Rate as per work")),
 dict(key="sneha", name="Sneha Desai", role="builder", city="Ahmedabad", phone="9000000002",
      firm="Desai Developers", area="Bopal, Shela", trades="Residential projects, Row houses, Apartments",
      experience="9 years", wants="",
      posts=[("New residential project", "2 and 3 BHK homes coming up in Shela",
              "Excited to share progress from our residential project in Shela, Ahmedabad. Thoughtful layouts, good ventilation and honest construction. Follow along for updates.",
              ["ahmedabad","newhome","builder","realestate","2bhk"], "building"),
             ("Quality checks on site", "Every floor checked before handover",
              "From material testing to finishing inspection, our team checks every stage before handover. Building homes families can trust.",
              ["quality","construction","ahmedabad","builder","homes"], "crane")],
      reel=("A home rises in Ahmedabad", "Site progress from our Shela project.",
            ["ahmedabad","builder","newhome","construction","reels"], "building"),
      story=("Project update: third floor slab done", True),
      req=("work-available", "2 and 3 BHK homes in Shela, Ahmedabad",
           "Residential project with 2 and 3 BHK homes in Shela, Ahmedabad. Sample flat visit can be arranged on weekends. Message me on chat for floor plans and details.",
           "Price on enquiry")),
 dict(key="vikram", name="Vikram Shah", role="broker", city="Vadodara", phone="9000000003",
      firm="Shah Property Point", area="Gotri, Sevasi", trades="Plots, Flats, Row houses, Resale homes",
      experience="8 years", wants="",
      posts=[("Plots in growing areas", "Residential plots around Gotri and Sevasi",
              "Vadodara is growing fast towards Gotri and Sevasi. If you are looking for a residential plot to build your home, I can help you compare locations and sizes.",
              ["vadodara","plots","realestate","property","broker"], "plot"),
             ("Ready-to-move flats", "Resale flats in good societies",
              "Looking for a ready-to-move flat in Vadodara? Sharing options in well-maintained societies with clear titles. Tell me your budget and preferred area on chat.",
              ["vadodara","flats","resale","property","home"], "building")],
      reel=("Vadodara property walkthrough", "Plots and flats in growing areas.",
            ["vadodara","property","plots","realestate","reels"], "plot"),
      story=("New plot options in Sevasi this week", False),
      req=("property-sale-rent", "Residential plots available near Gotri, Vadodara",
           "Residential plots of different sizes available near Gotri and Sevasi, Vadodara. Clear title options for home builders and investors. Message me on chat with your budget and size requirement.",
           "As per size and location")),
 dict(key="mahesh", name="Mahesh Trivedi", role="supplier", city="Rajkot", phone="9000000004",
      firm="Trivedi Building Materials", area="Shapar, Gondal Road", trades="Cement, Steel, Tiles, Sand, Aggregate",
      experience="15 years", wants="",
      posts=[("Cement and steel in stock", "All major brands available in Rajkot",
              "Fresh stock of cement and TMT steel available at our Rajkot godown. We supply to sites across Rajkot with timely delivery. Send your requirement on chat for today's rates.",
              ["cement","steel","rajkot","buildingmaterial","supplier"], "material"),
             ("Tiles for every home", "Floor and wall tiles, many designs",
              "New tile designs have arrived — floor tiles, wall tiles and parking tiles in many sizes. Contractors and home owners are welcome to visit and compare.",
              ["tiles","rajkot","homedecor","buildingmaterial","supplier"], "material")],
      reel=("Inside our material godown", "Cement, steel and tiles ready for dispatch.",
            ["rajkot","cement","steel","supplier","reels"], "material"),
      story=("Fresh cement stock arrived today", True),
      req=("material-available", "Cement, steel and tiles supply in Rajkot",
           "We supply cement, TMT steel, tiles, sand and aggregate to construction sites in and around Rajkot. Bulk and retail both available. Message me on chat with your material list for rates.",
           "Rates as per quantity")),
 dict(key="kavita", name="Kavita Joshi", role="customer", city="Surat", phone="9000000005",
      firm="", area="Vesu", trades="", experience="", wants="I want to build a house",
      posts=[("Our dream home journey", "Planning a 3 BHK home in Vesu, Surat",
              "We are planning to build our family home in Vesu, Surat. Looking forward to learning from contractors and builders here. Any tips for a first-time home builder are welcome.",
              ["dreamhome","surat","homebuilding","newhome","family"], "plot"),
             ("Choosing the right design", "Vastu-friendly layout ideas for our home",
              "Shortlisting home designs with good light and ventilation. Would love to hear from people who recently built their homes — what would you do differently?",
              ["homedesign","vastu","surat","dreamhome","ideas"], "building")],
      reel=("Our plot, our dream", "The journey to our new home begins.",
            ["dreamhome","surat","plot","homebuilding","reels"], "plot"),
      story=("Visited our plot today. Excited!", False),
      req=("construction-wanted", "Looking for a contractor to build a 3 BHK home in Vesu, Surat",
           "We have a plot in Vesu, Surat and want to build a 3 BHK home (ground + 1 floor). Looking for an experienced contractor who can share an estimate and past work. Please message me on chat.",
           "Budget to be discussed")),
]

def author(u):
    return {"device_id": f"dummy-{u['key']}-cc2027", "name": u["name"], "role": u["role"],
            "city": u["city"], "phone": u["phone"]}

def make_reel(u, idx):
    title, sub, tags, kind = u["reel"]
    frames = os.path.join(OUT, f"frames_{u['key']}"); os.makedirs(frames, exist_ok=True)
    W, H, N = 720, 1280, 48  # 6s at 8fps source, encoded 24fps
    for i in range(N):
        t = i / (N - 1)
        img = scene(W, H, idx * 3 + 1, title, u["name"] + " · " + u["city"], kind)
        d = ImageDraw.Draw(img, "RGBA")
        # rising progress bar + moving sun glow + fade-in subtitle
        d.rectangle([0, H-14, W*t, H], fill=(245,197,24,255))
        d.text((int(W*0.06), int(H*0.62)), sub, font=font(30, False), fill=(255,255,255,255))
        img.save(os.path.join(frames, f"f{i:03d}.jpg"), quality=80)
    out = os.path.join(OUT, f"reel_{u['key']}.mp4")
    subprocess.run(["ffmpeg","-y","-framerate","8","-i",os.path.join(frames,"f%03d.jpg"),
                    "-c:v","libx264","-pix_fmt","yuv420p","-r","24","-crf","28",
                    "-movflags","+faststart", out], check=True, capture_output=True)
    return out

results = {"profiles":0,"posts":0,"reels":0,"stories":0,"requirements":0,"likes":0,"comments":0,"replies":0,"fails":[]}
post_ids = {}   # (userkey, i) -> id
reel_ids = {}

for idx, u in enumerate(USERS):
    ensure_account(u)
    a = author(u)
    # profile photo: AI-generated face from dummy-profile-pics/ if present
    pic_path = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                            "dummy-profile-pics", u["key"] + ".jpg")
    if os.path.exists(pic_path):
        with open(pic_path, "rb") as f:
            photo = "data:image/jpeg;base64," + base64.b64encode(f.read()).decode()
    else:
        prof_img = scene(600, 600, idx*3+2, u["name"], u["firm"] or "Customer · " + u["city"], "building")
        photo = data_url(prof_img)
    s, r = post("/api/profile", {**a, "firm": u["firm"], "area": u["area"], "trades": u["trades"],
                                 "wants": u["wants"], "experience": u["experience"],
                                 "photo": photo})
    print(u["key"], "profile", s); results["profiles"] += (s == 200)
    if s != 200: results["fails"].append(f"{u['key']} profile {s} {r}")
    for i, (title, sub, caption, tags, kind) in enumerate(u["posts"]):
        img = scene(1080, 1080, idx*7+i*3+1, title, sub, kind)
        s, r = post("/api/feed", {**a, "caption": caption, "hashtags": tags, "photo": data_url(img)})
        print(u["key"], "post", i, s, r.get("post",{}).get("id"))
        if s == 200: results["posts"] += 1; post_ids[(u["key"], i)] = r["post"]["id"]
        else: results["fails"].append(f"{u['key']} post{i} {s} {r}")
        time.sleep(0.4)
    # reel
    try:
        path = make_reel(u, idx)
        with open(path, "rb") as f: vid = base64.b64encode(f.read()).decode()
        print(u["key"], "reel size KB", len(vid)//1024)
        s, r = post("/api/reels", {**a, "caption": u["reel"][1], "hashtags": u["reel"][2],
                                   "video": "data:video/mp4;base64," + vid})
        print(u["key"], "reel", s, r.get("reel",{}).get("id"))
        if s == 200: results["reels"] += 1; reel_ids[u["key"]] = r["reel"]["id"]
        else: results["fails"].append(f"{u['key']} reel {s} {r}")
    except Exception as e:
        results["fails"].append(f"{u['key']} reel exc {e}"); print(u["key"], "reel EXC", e)
    # story
    cap, hl = u["story"]
    img = scene(1080, 1920, idx*5+4, cap[:34], u["name"] + " · " + u["city"], "crane" if idx % 2 else "building")
    s, r = post("/api/stories", {**a, "caption": cap, "hashtags": ["siteupdate", u["city"].lower()],
                                 "photo": data_url(img), "highlight": hl})
    print(u["key"], "story", s); results["stories"] += (s == 200)
    if s != 200: results["fails"].append(f"{u['key']} story {s} {r}")
    # requirement
    cat, title, details, budget = u["req"]
    s, r = post("/api/requirements", {**a, "category": cat, "title": title, "details": details, "budget": budget})
    print(u["key"], "req", s); results["requirements"] += (s == 200)
    if s != 200: results["fails"].append(f"{u['key']} req {s} {r}")
    time.sleep(0.5)

# cross likes / comments / replies
COMMENTS = [
    ("kavita", "ramesh", 0, "Very neat work. We are planning a home in Vesu, would like to discuss."),
    ("ramesh", "kavita", 0, "Thank you! Happy to guide you. Message me on chat whenever you are ready."),
    ("sneha", "mahesh", 0, "Good to know. We will need regular cement and steel supply for our site."),
    ("mahesh", "sneha", 0, "Thank you. Share your material list on chat and I will send the best rates."),
    ("vikram", "kavita", 1, "Great question. Always check the title documents before finalising a plot."),
    ("kavita", "vikram", 0, "Useful information. Are there any plots near Vesu side as well?"),
    ("ramesh", "sneha", 1, "Quality checks like these build real trust. Well done."),
    ("sneha", "ramesh", 1, "Finishing looks clean. Keep it up!"),
]
comment_ids = {}
for actor_key, owner_key, pi, text in COMMENTS:
    actor = next(u for u in USERS if u["key"] == actor_key)
    pid = post_ids.get((owner_key, pi))
    if not pid: continue
    s, r = post("/api/comments", {**author(actor), "type": "feed", "id": pid, "text": text})
    print("comment", actor_key, "->", owner_key, s)
    if s == 200:
        results["comments"] += 1
        comment_ids[(actor_key, owner_key, pi)] = r["comment"]["id"]
    time.sleep(0.3)

# replies to two comments
REPLIES = [
    ("ramesh", "kavita", "ramesh", 0, "Sure, I will share details of similar homes we have built nearby."),
    ("vikram", "kavita", "vikram", 0, "Yes, a few options are available. I will message you the details."),
]
for actor_key, commenter_key, owner_key, pi, text in REPLIES:
    actor = next(u for u in USERS if u["key"] == actor_key)
    pid = post_ids.get((owner_key, pi)); cid = comment_ids.get((commenter_key, owner_key, pi))
    if not pid or not cid: continue
    s, r = post("/api/comments", {**author(actor), "type": "feed", "id": pid, "text": text, "parent_id": cid})
    print("reply", actor_key, s); results["replies"] += (s == 200)
    time.sleep(0.3)

# likes: each post liked by 2 others, each reel by 2 others
keys = [u["key"] for u in USERS]
for (owner_key, pi), pid in post_ids.items():
    others = [k for k in keys if k != owner_key]
    for liker_key in others[:2] if pi == 0 else others[2:4]:
        liker = next(u for u in USERS if u["key"] == liker_key)
        s, r = post("/api/like", {**author(liker), "type": "feed", "id": pid})
        if s == 200 and r.get("liked"): results["likes"] += 1
        time.sleep(0.2)
for owner_key, rid in reel_ids.items():
    for liker_key in [k for k in keys if k != owner_key][:2]:
        liker = next(u for u in USERS if u["key"] == liker_key)
        s, r = post("/api/like", {**author(liker), "type": "reel", "id": rid})
        if s == 200 and r.get("liked"): results["likes"] += 1
        time.sleep(0.2)

print(json.dumps(results, indent=1))

# NOTE: 10 more dummy users (batch 2) live in seed_dummy_users_2.py.
# After a free-tier reset, run this script first, then seed_dummy_users_2.py.
