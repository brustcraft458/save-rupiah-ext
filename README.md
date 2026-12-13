# Save Rupiah Game — A Flappy Chart, Kept Alive

A satirical Chrome extension that turns the Google Finance chart into a Flappy Bird playground.
Flap through candles. Watch the price move with you. Try not to die before the weekend close.


> **🪙 Note**
> This is a joke — not financial advice, not a trading tool.
> The base price is real. Everything else (live price, percentage, timestamp, date labels)
> is driven by your Y position in the game. Do not trade based on this. Seriously.

---

## FAQ

**What is this, exactly?**
A Chrome extension that overlays a Flappy-style game on top of the Google Finance stock chart. Your flight path becomes the price line. The candles become obstacles.

**Which timeframes support the game?**
Only **5D** (5 HR / 5 hari / 5 days) and **1M** (1 BLN / 1 bulan / 1 month). All other tabs — 1D, 6M, YTD, 1Y, 5Y, MAX — **keep the native Google chart untouched**, because those timeframes break the renderer when overlaid.

**How do I play?**
Press **Space**, **↑**, or **W** to flap. Click the chart to flap. Press **Esc** to exit and restore the native chart.

**Is the price real?**
The **base** price is scraped from Google's current chart. The **live** price, percentage, absolute change, timestamp, and date axis are all fictional and driven by your position in the game world.

**What languages does it support?**
**English** and **Bahasa Indonesia**, auto-detected from `document.documentElement.lang`. Game quotes, date formats, number separators, and everything else adapt automatically.

**Why "Save Rupiah"?**
The rupiah is having a rough year. This is what we do instead of fixing it.

---

## Built With

- **Extension:** Chrome Manifest V3
- **Core:** Vanilla JavaScript (no build step, no bundler)
- **Rendering:** SVG manipulation + `requestAnimationFrame`
- **Styling:** Injected CSS, scoped under `.sr-*` classes
- **Localization:** EN / ID (auto-detected)

---

## Getting Started

### Load in your browser

1. Clone the repo:
   git clone <repo-url>
   cd save-rupiah-ext
2. Open `chrome://extensions/`
3. Enable **Developer Mode** (top-right toggle)
4. Click **Load Unpacked** → select the `save-rupiah-game/` folder
5. Open [google.com/finance](https://www.google.com/finance/), open any stock page


> Requires any Chromium-based browser (Chrome, Edge, Brave, Opera).