# 💎 AR Living Business Card

**Sagar · kivastech.com**

A WebAR experience — point your phone camera at the business card and an interactive 3D design appears on top of it, right in the mobile browser. No app needed.

The original card experience (Drone-Show logo + video playing inside the card) is the default. Five newer premium designs can be opened with `?design=1…5`.

---

## 🎨 Designs

Open `ar.html` with a `design` value in the link:

| Link | Design | What it does |
|---|---|---|
| `ar.html` | Drone-Show Logo + Video *(default)* | The original experience — logo made of floating particles, tap it to play the video inside the card. |
| `ar.html?design=1` | **Living Glass Card** | A frosted glass slab rises over the card with the OMI mark on it. Tap it to flip the slab and see the monogram on the back. |
| `ar.html?design=2` | **Studio Product Reveal** | A cosmetic bottle stands on a round pedestal like a studio product shot. Drag to spin it, tap the numbered markers to see product details. |
| `ar.html?design=3` | **Kinetic Chrome Logo** | Liquid chrome pours in and settles into the OMI logo. Tap the logo to switch between silver, champagne gold and rose gold. |
| `ar.html?design=4` | **Cinematic Video Card** | A framed video card floats above the card. Tap to play or pause; it keeps its place when the card is lost and found again. |
| `ar.html?design=5` | **Services Card Deck** | A fanned deck of four service cards. Tap the front card to flip it, tap a side card to bring it forward, tap the background to go to the next card, or drag to shuffle. |

Any other `design` value simply falls back to the default experience.

All five premium designs share one look: dark ink and charcoal surfaces, ivory text, champagne-gold accents, serif headlines and soft studio reflections. The shared building blocks live in `js/designs/premiumKit.js`.

---

## 📁 Project Structure

```
AR Portfolio Project/
├── index.html                  ← Landing page
├── ar.html                     ← The AR camera experience (?design=1…5)
├── css/
│   └── style.css               ← All styles
├── js/
│   ├── ar.js                   ← AR setup, design routing, tap handling
│   └── designs/
│       ├── premiumKit.js       ← Shared helpers (studio lighting, logo mask, canvas text, easing)
│       ├── droneLogo.js        ← Default design
│       ├── glassCard.js        ← ?design=1
│       ├── studioProduct.js    ← ?design=2
│       ├── chromeLogo.js       ← ?design=3
│       ├── cinematicVideo.js   ← ?design=4
│       └── cardDeck.js         ← ?design=5
├── assets/
│   ├── card.mind               ← MindAR target compiled from the printed card
│   └── Logo.png                ← OMI Cosmetics logo (source for the 3D logos)
└── Testing/
    └── Video.mp4               ← Promo video played by designs 0 (default) and 4
```

---

## 🧪 Testing

### On a computer

```bash
npx serve .
```

Then open `http://localhost:3000/ar.html?design=1` in Chrome (webcam is used for the AR camera).

### On a phone

A phone needs HTTPS to use the camera. Deploy the folder (Vercel / Netlify) or tunnel localhost with ngrok, then open the link on the phone and allow camera access:

```
https://<your-site>/ar.html
https://<your-site>/ar.html?design=1
...
https://<your-site>/ar.html?design=5
```

---

## ⚙️ How it works

- **Tracking:** MindAR.js 1.2.5 (image tracking, `assets/card.mind`).
- **3D:** Three.js r160, loaded through an import map — no bundler, no build step.
- **Routing:** `js/ar.js` checks the `design` value against a fixed list and loads the matching file from `js/designs/`. If a design fails to load or start, it falls back to the default one.
- **Cache busting:** files are imported with `?v=N` (for example `cardDeck.js?v=1`). Bump the number whenever that file changes.

### Tracking stability

Tuned in `CONFIG` at the top of `js/ar.js`:

| Setting | Value | Effect |
|---|---|---|
| `filterMinCF` | `0.0001` | Steadier position while the phone is still |
| `filterBeta` | `1` | Steadier position while the phone is moving |
| `warmupTolerance` | `5` | Frames needed before the target counts as found |
| `missTolerance` | `10` | Frames a lost target is still remembered |
| `maxPixelRatio` | `1.5` | Caps render resolution on high-DPR phones |

If the design feels floaty while moving the phone, raise `filterBeta` in small steps (`1 → 3 → 10`).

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
| Geometry & Effects | Pure Three.js, canvas textures, custom shaders |
| Hosting | Vercel / Netlify / GitHub Pages |

No bundler, no build step — pure HTML/JS/CSS.
