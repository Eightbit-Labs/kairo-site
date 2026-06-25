# Hermes Trader Dashboard — Design System

Inspired by TradingView's UI. Not a clone — takes the best ideas (color palette, flat aesthetic, layout structure) while staying opinionated about what a trading monitor dashboard needs.

---

## Color Palette

| Token | Value | Usage |
|---|---|---|
| `--bg-primary` | `#131722` | Page background |
| `--bg-surface` | `#1e222d` | Cards, panels |
| `--bg-surface-2` | `#2a2e39` | Inset cells, hover rows, inputs |
| `--border` | `rgba(255,255,255,0.06)` | Default borders |
| `--border-active` | `rgba(255,255,255,0.12)` | Focused/hovered borders |
| `--text-primary` | `#d1d4dc` | Body text, values |
| `--text-secondary` | `#787b86` | Labels, metadata |
| `--text-muted` | `#4c525e` | Disabled, timestamps, column headers |
| `--bullish` | `#26a69a` | Buy signals, positive P&L, up moves |
| `--bearish` | `#ef5350` | Sell signals, negative P&L, down moves |
| `--accent` | `#2196f3` | Neutral highlights, links, agent accent |
| `--accent-dim` | `rgba(33,150,243,0.12)` | Active nav item, accent backgrounds |
| `--warning` | `#f59d0b` | Risk warnings, caution states |
| `--warning-dim` | `rgba(245,158,11,0.12)` | Warning badge backgrounds |

### Rationale
TradingView's bullish color is teal-green (`#26a69a`), not pure green. This is called "Pine" color in their design system. It reads as more neutral/professional than neon green, less aggressive visually, and contrasts cleanly against dark backgrounds. The bearish `#ef5350` is Material Design's red — softer than `#ff0000` but clearly distinct.

---

## Typography

- **Body font**: `Inter`, system-ui, sans-serif
- **Monospace / data**: `'SF Mono', 'Fira Code', ui-monospace, monospace` — used for prices, counts, and micro-labels
- **Font sizes**: 11–13px for data; 14–16px for section headers; no large hero text
- **Micro-labels**: 10–11px all-caps, `letter-spacing: 0.1em`, `color: var(--text-muted)` — used for column headers and section names
- **Numbers**: Always use tabular/monospace rendering for alignment

### No gradient text
TradingView never uses gradient text. All text is flat — primary values in `--text-primary`, secondary in `--text-secondary`. Colored values (P&L, signals) use the bullish/bearish tokens directly.

---

## Border Radius

`4px` throughout. TradingView uses minimal rounding — almost square corners. This communicates precision and professionalism, not softness.

- Cards: `4px`
- Buttons: `4px`
- Badges: `3px`
- Inputs: `4px`
- No `12px` or higher anywhere

---

## Layout

```
┌──────────────────────────────────────────────────────┐
│  [◆ Hermes]  ●Running  Market:Open  Next: 4m 12s     │  ← TopBar (40px)
├──────┬───────────────────────────────────────────────┤
│  [📊] │                                               │
│  [📋] │           main content view                  │  ← LeftRail (56px) + Content
│  [📡] │                                               │
│  [📈] │                                               │
│  [🛡] │                                               │
└──────┴───────────────────────────────────────────────┘
```

### TopBar (40px tall)
- Far left: Logo mark + "Hermes Trader" wordmark
- Right side: Agent status dot + status text, market open/closed, next-cycle countdown, watched symbols
- Thin bottom border only — no shadow

### LeftRail (56px wide)
- Icon-only nav buttons, stacked vertically
- Active item: left `2px` teal border + `--accent-dim` background
- Inactive: icon in `--text-muted`, hover brightens to `--text-secondary`
- Tooltip on hover showing view name
- No text labels — icons only

### Main Content
- `padding: 20px 24px`
- Section headers: micro-label + flat page title in `--text-primary` at 18px
- Cards: `--bg-surface` background, `1px solid var(--border)`, `4px` radius

---

## Components

### Cards
```
background: var(--bg-surface)
border: 1px solid var(--border)
border-radius: 4px
padding: 16px
```
No hover glow. Hover state: border brightens to `--border-active`.

### Badges / Chips
```
BUY:  bg rgba(38,166,154,0.15), color #26a69a
SELL: bg rgba(239,83,80,0.15),  color #ef5350
HOLD: bg rgba(120,123,134,0.12), color #787b86
INFO: bg rgba(33,150,243,0.12),  color #2196f3
WARN: bg rgba(245,158,11,0.12),  color #f59d0b
CRIT: bg rgba(239,83,80,0.18),   color #ef5350
```
Height: 18px. Font: 10px monospace, 600 weight, `letter-spacing: 0.06em`.

### Tables
- Header row: `color: var(--text-muted)`, 10px, all-caps, `letter-spacing: 0.08em`
- Data rows: 12–13px, `color: var(--text-primary)` for key values
- Row hover: `background: rgba(255,255,255,0.02)`
- Row dividers: `1px solid var(--border)` (very subtle)
- Numbers: right-aligned where comparing values

### Buttons
```
Default:  bg var(--bg-surface-2), color var(--text-secondary), border 1px solid var(--border)
Bullish:  bg rgba(38,166,154,0.12), color #26a69a, border 1px solid rgba(38,166,154,0.25)
Bearish:  bg rgba(239,83,80,0.12),  color #ef5350, border 1px solid rgba(239,83,80,0.25)
Accent:   bg rgba(33,150,243,0.12), color #2196f3,  border 1px solid rgba(33,150,243,0.25)
```
Padding: `6px 12px`. No box-shadow. No gradients.

### Charts (Recharts)
- Line: `#2196f3`, strokeWidth 1.5
- Grid: `rgba(255,255,255,0.04)`, horizontal only
- Axis tick: `#4c525e`, 10px
- Tooltip: `--bg-surface-2` bg, `rgba(255,255,255,0.12)` border, flat (no shadow)
- P&L bars: bullish `#26a69a`, bearish `#ef5350`

### Gauge Meters
- Track: `rgba(255,255,255,0.05)`
- Fill: bullish color when safe, warning color when thresholds exceeded
- Value text: same color as fill, 14px bold

### Status Indicators
- Live dot: 6px circle, no glow/pulse animation — TradingView uses flat colored dots
- Running: `#26a69a`
- Stopped/offline: `#ef5350`
- Warning: `#f59d0b`

---

## What Was Removed vs. Original Design

| Original | New |
|---|---|
| Gradient text (`-webkit-text-fill-color`) | Flat `#d1d4dc` or colored value |
| `box-shadow` glow on card hover | Border brightens only |
| `#4ade80` pure green bullish | `#26a69a` pine teal-green |
| `#f87171` soft red bearish | `#ef5350` material red |
| `#5b8dff` blue accent | `#2196f3` material blue |
| 12px border radius | 4px border radius |
| 220px sidebar with text labels | 56px icon rail |
| Live dot pulse animation + glow | Flat colored dot, no animation |
| `#07090f` near-black background | `#131722` TV blue-gray |
| `#0d1117` card background | `#1e222d` TV surface |
