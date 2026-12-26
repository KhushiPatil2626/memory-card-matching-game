# 🧠 Memory Match

> **Train your brain. Beat your best.**

A polished, fully-featured Memory Card Matching game built with **HTML5**, **CSS3**, and **Vanilla JavaScript**. No frameworks, no backend, no dependencies — just open `index.html` and play.

---

## 🚀 How to Run

1. Download or clone this folder.
2. Open `index.html` in any modern browser (Chrome, Firefox, Edge, Safari).
3. That's it — no install, no server required.

> **Tip:** For the best experience use a Chromium-based browser (Chrome / Edge).

---

## 🎮 How to Play

1. Choose a difficulty: **Easy** (4×4), **Medium** (4×5), or **Hard** (6×6).
2. Click **New Game** (or just start clicking cards).
3. Click any two cards to flip them.
4. If they match — they stay open and glow green. ✅
5. If they don't match — they flip back after a brief pause. ❌
6. Find all pairs to win!

**Goal:** Complete the board in as few moves and as little time as possible to maximise your score.

---

## ⌨️ Keyboard Shortcuts

| Key | Action           |
|-----|------------------|
| `N` | New Game         |
| `R` | Restart          |
| `M` | Mute / Unmute    |
| `1` | Easy difficulty  |
| `2` | Medium difficulty|
| `3` | Hard difficulty  |

---

## 🏆 Scoring

```
Score = (Pairs × 100) − (extra moves × 5) − (every 10 s × 2)
```

Best scores are saved per difficulty in **localStorage** so they persist across browser sessions.

---

## ✨ Features

- **3D card flip animation** with CSS perspective transforms
- **Glassmorphism UI** — dark navy/purple gradient + frosted glass panels
- **Three difficulty levels** — 16, 20, and 36 cards
- **Live dashboard** — moves, timer, matches, best score
- **Animated progress bar** tracking completion percentage
- **Victory modal** with final stats and new-best-score badge
- **Confetti celebration** on win (canvas-based, no library)
- **Sound effects** via Web Audio API — no audio files needed
- **Sound toggle** (🔊 / 🔇) with preference saved to localStorage
- **Light / Dark theme toggle** with preference saved to localStorage
- **Keyboard shortcuts** for power users
- **Responsive layout** — works on mobile, tablet, and desktop
- **Animated background particles**
- **Score toast notifications** after each match
- **Mismatch shake animation** for incorrect pairs
- **Persistent preferences** — theme, sound, last difficulty

---

## 📁 Project Structure

```
Memory-Card-Game/
│
├── index.html   ← Game markup & structure
├── style.css    ← All styles (glassmorphism, animations, responsive)
├── script.js    ← All game logic, audio, confetti, localStorage
└── README.md    ← This file
```

---

## 🛠️ Tech Stack

| Technology     | Purpose                                      |
|----------------|----------------------------------------------|
| HTML5          | Semantic markup, game board structure        |
| CSS3           | Glassmorphism UI, 3D flips, animations       |
| Vanilla JS     | Game logic, Web Audio API, Canvas confetti   |
| localStorage   | Best score & preference persistence          |
| Google Fonts   | Orbitron, Rajdhani, Inter (CDN, optional)    |

> The game works fully offline — Google Fonts are the only external request and fall back gracefully if unavailable.

---

## 📱 Browser Support

| Browser | Support |
|---------|---------|
| Chrome 80+  | ✅ Full |
| Firefox 75+ | ✅ Full |
| Edge 80+    | ✅ Full |
| Safari 14+  | ✅ Full |
| Opera 67+   | ✅ Full |

---

*College Project — 2025*
