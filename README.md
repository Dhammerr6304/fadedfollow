# 👻 Faded Follows

**Farcaster follow cleanup mini app** — identify inactive accounts in your following/followers list and optionally bulk-unfollow them.

> Inspired by the real Farcaster need: "Which mini app allows for a nice unfollow cleanup?"

---

## ✅ Completed Features

- 🔍 **Scan any Farcaster user** by username or FID — no login required for read-only scan
- 👻 **Inactivity scoring** — uses Neynar's `active_status`, `neynar_user_score`, and `registered_at` to estimate how long since a user was active
- 📊 **Stats dashboard** — shows total following, faded (inactive) count, and ghost follower count
- 🎛️ **Filter controls** — filter by inactivity threshold: 30 / 60 / 90 / 180 / 365+ days
- 🔀 **Following + Followers views** — scan both lists independently
- ☑️ **Checkbox selection** — select all or individual accounts
- 🗑️ **Bulk unfollow** — unfollow selected accounts via Neynar API (requires API key + signer UUID)
- ⚡ **Quick unfollow** — single-tap unfollow per card
- 📱 **Farcaster Mini App** — works inside Warpcast and any FC-compatible client
- 🌐 **Standalone web app** — also works as a regular web page
- 🔒 **Client-side API key storage** — persisted in `localStorage`, never sent to any server
- 🎨 **Dark theme** — polished dark UI with purple Farcaster accents
- 🔄 **Auto-connect** — detects Farcaster SDK context and pre-fills user's handle

---

## 🚀 Entry Points

| Path | Description |
|------|-------------|
| `/` | Main app — scan + unfollow UI |
| `/?username=vitalik` | Auto-scan a specific username on load |
| `/?fid=3` | Auto-scan a specific FID on load |
| `/.well-known/farcaster.json` | Farcaster Mini App manifest |

---

## 🏗️ Project Structure

```
faded-follows/
├── index.html               # Main app shell
├── css/
│   └── style.css            # Dark theme styles
├── js/
│   └── app.js               # Core application logic
├── .well-known/
│   └── farcaster.json       # Farcaster Mini App manifest
├── icon.svg                 # App icon (1024x1024 equivalent)
├── og-image.svg             # Open Graph / embed preview image
├── vercel.json              # Vercel deployment config (headers, rewrites)
└── README.md
```

---

## ⚙️ How It Works

### Read-only scan (no API key needed)
1. Enter a Farcaster username or FID
2. App fetches following/followers via Neynar public API
3. Scores each account's inactivity using:
   - `active_status` field (`"active"` | `"inactive"`)
   - `neynar_user_score` (0–1 engagement score from Neynar)
   - `registered_at` and follower/following ratio as fallback
4. Displays filtered list sorted by most-inactive first

### Unfollow actions (requires API key + signer)
1. Add your Neynar API key at [neynar.com](https://neynar.com)
2. Add your Farcaster signer UUID (from [dev.neynar.com](https://dev.neynar.com))
3. Select accounts → bulk unfollow or tap individual "Unfollow" buttons
4. Calls `DELETE /v2/farcaster/follows` with your signer UUID

---

## 🌐 Deployment

### Option 1: Publish Tab (recommended)
Click the **Publish** tab in this builder to deploy instantly.

### Option 2: Vercel (production)
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod
```

### Option 3: Any static host
Upload all files to Netlify, GitHub Pages, Cloudflare Pages, etc.
The only requirement is that `/.well-known/farcaster.json` is served as `application/json`.

---

## 📋 Farcaster Mini App Setup

After deploying, update `/.well-known/farcaster.json`:

1. Change `homeUrl`, `iconUrl`, `splashImageUrl`, `heroImageUrl`, `screenshotUrls` to your actual domain
2. Generate a proper `accountAssociation` signature using the [Farcaster manifest tool](https://miniapps.farcaster.xyz/docs/guides/publishing)
3. Optionally add a `webhookUrl` for notification support

```json
{
  "accountAssociation": { ... },
  "frame": {
    "version": "1",
    "name": "Faded Follows",
    "homeUrl": "https://YOUR-DOMAIN.com",
    "iconUrl": "https://YOUR-DOMAIN.com/icon.png",
    ...
  }
}
```

---

## 🔑 Neynar API Reference

| Endpoint | Usage |
|----------|-------|
| `GET /v2/farcaster/user/by_username` | Lookup user by username |
| `GET /v2/farcaster/user/bulk` | Lookup user by FID |
| `GET /v2/farcaster/following` | Fetch who a user follows |
| `GET /v2/farcaster/followers` | Fetch who follows a user |
| `DELETE /v2/farcaster/follows` | Unfollow users (needs signer) |

---

## ⚠️ Limitations & Notes

- **Inactivity estimation** is approximate — Neynar's bulk follower/following API doesn't return last cast timestamp directly. Scores are estimated from `neynar_user_score`, `active_status`, and registration date.
- **Pagination limit** — fetches up to 2000 following/followers (20 pages × 100 per page). Most accounts have far fewer.
- **Rate limits** — using `NEYNAR_API_DOCS` (demo) key has strict rate limits. Add your own key for reliable scanning.
- **Unfollow requires write access** — you need a `signer_uuid` with approved write access to your Farcaster account.

---

## 🗺️ Recommended Next Steps

- [ ] Add **last cast date** by fetching user's cast feed separately for more accurate inactivity scoring
- [ ] Add **"Mutuals only" mode** — show accounts you follow that don't follow back
- [ ] Add **share card** generation — viral share image per user showing their ghost score
- [ ] Add **notification webhook** to alert users weekly about new faded follows
- [ ] Add **Farcaster Sign-In** for automatic account detection without typing username
- [ ] Add **undo unfollow** support (re-follow)

---

## 🧰 Tech Stack

- **Frontend**: Vanilla HTML/CSS/JS (no framework needed for this scope)
- **Farcaster SDK**: `@farcaster/miniapp-sdk` via ESM CDN
- **Farcaster API**: [Neynar](https://neynar.com) REST API
- **Icons**: Font Awesome 6
- **Fonts**: Google Fonts (Inter)
- **Deployment**: Vercel (static)

---

*Built for the Farcaster ecosystem — clean your graph, stay connected to who matters.*
