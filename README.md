# 💎 AR Living Business Card
**Sagar · kivastech.com**

A WebAR experience — scan your business card and watch a holographic gem + buttons appear in AR, directly in the mobile browser. No app required.

---

## 📁 Project Structure
```
AR Portfolio Project/
├── index.html          ← Landing page (desktop/share link)
├── ar.html             ← The AR camera experience
├── css/
│   └── style.css       ← All styles
├── js/
│   └── ar.js           ← AR logic (MindAR + Three.js)
└── assets/
    ├── card.mind       ← ⚠️ YOU MUST GENERATE THIS (see Step 1)
    ├── card-design.jpg ← Your business card image (source for .mind)
    └── qr-code.png     ← QR pointing to your live ar.html URL
```

---

## 🚀 Quick Start (3 Steps)

### Step 1 — Design your business card & compile the target

1. Design your card in **Canva** (free): https://canva.com
   - Include your name, role, logo — high contrast works best
   - Export as JPG → save as `assets/card-design.jpg`

2. Go to MindAR compiler: **https://hiukim.github.io/mind-ar-js-doc/tools/compiler**
3. Upload `card-design.jpg`
4. Wait for compilation → click **Export**
5. Rename downloaded file to `card.mind` → place in `assets/card.mind`

> 💡 For quick testing, use this free sample target image:
> https://hiukim.github.io/mind-ar-js-doc/samples/getting-started/assets/card-example/card.png
> And download its matching .mind file from MindAR's GitHub examples.

---

### Step 2 — Deploy to get a live HTTPS link

**Option A — Netlify Drop (easiest, 30 seconds):**
1. Go to https://app.netlify.com/drop
2. Drag your entire project folder into the page
3. Get a live URL like `https://abc123.netlify.app`

**Option B — GitHub Pages:**
1. Push to GitHub repo
2. Settings → Pages → Deploy from main branch
3. Live at `https://yourusername.github.io/repo-name/`

---

### Step 3 — Generate QR code

1. Take your live URL + `/ar.html` → e.g. `https://abc123.netlify.app/ar.html`
2. Go to https://qrcode-monkey.com
3. Paste URL → style with purple color → download as `assets/qr-code.png`
4. Print on your business card or display on screen

---

## 🧪 Local Testing

```bash
# Requires Node.js
npx serve .
```
Then open `http://localhost:3000/ar.html` in your browser.

For phone testing (needs HTTPS), use ngrok:
```bash
npx serve . &
npx ngrok http 3000
# Open the https://xxxx.ngrok.io/ar.html link on your phone
```

---

## 🎨 Customise

All links are in one place at the top of `js/ar.js`:

```js
const CONFIG = {
  mindFile: './assets/card.mind',
  buttons: [
    { label: '🌐  Portfolio', color: '#7c3aed', url: 'https://kivastech.com/' },
    { label: '💼  GitHub',    color: '#1d4ed8', url: 'https://github.com/sagartwr18' },
    { label: '🔗  LinkedIn',  color: '#0369a1', url: 'https://www.linkedin.com/in/sagartwr18/' },
    { label: '📩  Email',     color: '#065f46', url: 'mailto:sagartwr18@gmail.com' },
  ],
  gem: {
    color:     0x00e5ff,   // cyan
    wireColor: 0xa78bfa,   // purple
    emissive:  0x004466,
  },
};
```

---

## 📱 Browser Compatibility

| Browser | Support |
|---|---|
| Chrome Android | ✅ Full |
| Safari iOS 15+ | ✅ Full |
| Chrome Desktop | ✅ (webcam) |
| Firefox | ⚠️ Partial |
| Samsung Internet | ✅ |

---

## 🛠️ Tech Stack

| Layer | Tool |
|---|---|
| AR Tracking | MindAR.js 1.2.5 |
| 3D Rendering | Three.js r160 |
| 3D Model | Pure Three.js geometry (OctahedronGeometry) |
| Buttons | HTML5 Canvas → Three.js CanvasTexture |
| Hosting | Netlify / GitHub Pages |

No bundler, no build step — pure HTML/JS/CSS.
