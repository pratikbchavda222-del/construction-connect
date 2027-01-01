# Construction Connect — Public Website

Thekedar (contractor), builder, real-estate broker, material supplier aur
customer/public ke liye ek hi platform: feed posts, reels, Site Updates
(stories), Showcase (highlights), requirement board, profiles, enquiries,
report/block safety aur admin moderation.

Ye Muse ke bahar chalne wali **asli public website** hai — link kholne wala
koi bhi bina sign-in, bina waitlist use kar sakta hai. Koi login/password
nahi hai; pehchan device par yaad rehti hai (localStorage).

**Tech:** Ek hi Node.js app, **zero npm dependencies** (plain Node ≥ 22.5 +
built-in SQLite). Isliye deploy karna bahut aasan hai — `npm install` ki bhi
zaroorat nahi, sirf `npm start`.

---

## Local chalana (apne computer par test)

```bash
cd construction-connect-public
ADMIN_KEY=koi-lamba-secret npm start
# Browser mein kholo: http://localhost:3000
```

Windows PowerShell: `$env:ADMIN_KEY="koi-lamba-secret"; npm start`

## Online daalna (deploy) — options

### Option 1: Render.com (sabse aasan, free se shuru)
1. [render.com](https://render.com) par free account banao (GitHub se sign in).
2. Is folder ko ek GitHub repository mein daalo.
3. Render dashboard → **New → Blueprint** → apni repo chuno.
   `render.yaml` pehle se hai, woh service bana dega aur `ADMIN_KEY`
   khud generate kar dega (dashboard → Environment mein dikhega — use
   copy karke sambhal kar rakho, admin reports queue ke liye chahiye).
4. Deploy hone par tumhe `https://construction-connect-xxxx.onrender.com`
   jaisa public link milega. Wahi WhatsApp par bhejo.

⚠️ **Free tier ki limit:** Render free par disk temporary (ephemeral) hoti
hai — restart/redeploy par database aur uploads **reset** ho sakte hain, aur
site 15 minute khaali rehne par so jaati hai (pehla khulna ~1 minute lag
sakta hai). Testing ke liye theek hai. Asli users aane par paid plan
(~$7/month) + **persistent disk** `/app/data` par mount karo, tab data
hamesha safe rahega.

### Option 2: Railway / Fly.io / koi bhi Node host
- Start command: `npm start`
- Node version: 24 (ya ≥ 22.5)
- Environment variables: `ADMIN_KEY` (lamba random secret),
  `DATA_DIR` (persistent volume ka path, jaise `/data`)
- `PORT` host khud deta hai, app use padh leti hai.

### Option 3: Apna VPS (sabse sasta long-term, ~₹300–500/month)
```bash
# Ubuntu VPS par:
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
# folder copy karo, phir:
cd construction-connect-public
ADMIN_KEY=koi-lamba-secret PORT=3000 npm start
```
Hamesha chalti rahe iske liye `pm2` ya systemd use karo, aur saamne
Nginx/Caddy se HTTPS lagao (Caddy sabse aasan hai — domain do, certificate
khud ban jata hai). Docker bhi chalega: `docker build -t cc . && docker run -d
-p 3000:3000 -e ADMIN_KEY=... -v cc-data:/app/data cc`

### Apna domain (optional)
Host dashboard mein custom domain jodo (jaise `constructionconnect.in`),
DNS mein CNAME/A record lagao. Domain ~₹600–900/saal ka aata hai.

## Environment variables

| Variable | Matlab |
|---|---|
| `PORT` | Server port (host khud deta hai; local default 3000) |
| `ADMIN_KEY` | Admin reports queue ka secret. **Zaroor set karo**, lamba aur random rakho. Profile tab → Admin mein ye key daalne se reported content delete / author ban / dismiss kar sakte ho. |
| `DATA_DIR` | Database + uploads ka folder (default `./data`). Persistent disk yahin mount karo. |

## Data kahan rehta hai / Backup

Sab kuch `DATA_DIR` mein hai:
- `construction-connect.db` — SQLite database (profiles, posts, reels ki
  jaankari, requirements, enquiries, reports, blocks)
- `uploads/` — users ki photos aur videos

**Backup = is pure folder ki copy.** VPS par hafte mein ek baar copy karke
apne paas rakh lo. Host badalna ho toh folder nayi jagah copy kar do, sab
data saath chalega.

## Safety system

- Har post/reel/story/requirement/profile/comment par ⋯ menu → **Report**
  (fraud/spam/fake/abusive/inappropriate) ya **Block**.
- Block karne par us bande ki content sirf tumhe dikhna band hoti hai;
  Profile → Safety se unblock hota hai.
- **3 alag logon** ki report par content admin ke check karne tak sabke liye
  auto-hide ho jata hai.
- Admin (tum) Profile tab mein `ADMIN_KEY` daal kar reports queue khol sakte
  ho: content delete, author ko poori platform se ban, ya report dismiss.
  Banned bande ki content hide ho jati hai aur woh naya post nahi kar sakta.
- Enquiry ka number sirf post karne wale ko dikhta hai, public nahi.
- Uploads par size/type check hai (photo ≤ 6MB JPG/PNG/WebP/GIF,
  video ≤ 25MB MP4/WebM/MOV), posting par halki rate-limit hai, aur user ka
  likha text hamesha escape hokar dikhta hai (stored XSS nahi chalega).

## Known limits (sach baat)

- **Login nahi hai** — pehchan device se hai. Phone badla/browser data saaf
  kiya toh purani profile/posts "meri" nahi rahengi (content rahega, edit
  nahi hoga). Koi dusre ke naam se bhi post kar sakta hai — isiliye
  report/block/admin rakha hai. Users badhne par OTP login add karna padega.
- Profile mein dala mobile number **sabko dikhta hai** (Call/WhatsApp ke
  liye). Ye jaan-bujh kar hai, users ko bata kar rakho.
- SQLite ek server ke liye perfect hai; hazaaron daily users ke baad
  Postgres + alag file storage (S3) par jaana padega.
- Free hosts par disk reset/sleep wali limit upar likhi hai — asli launch
  ke liye persistent disk wala plan ya VPS lo.
- Video upload base64 se hota hai; 25MB tak theek hai, badi video ke liye
  users ko chhoti clip daalne ko bolo.

## File layout

```
construction-connect-public/
├── server.js          # poora backend (API + SQLite + uploads + static files)
├── public/
│   ├── index.html     # page shell
│   ├── style.css      # charcoal + safety-yellow site-board identity
│   └── app.js         # poora frontend (Home/Reels/Board/Profile)
├── package.json       # zero dependencies, npm start
├── Dockerfile         # Docker deploy ke liye
├── render.yaml        # Render one-click deploy
├── .env.example       # PORT / ADMIN_KEY / DATA_DIR
└── data/              # runtime par banta hai (db + uploads) — backup yahi hai
```
