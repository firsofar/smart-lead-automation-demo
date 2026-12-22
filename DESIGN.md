# DESIGN.md: Alder & Loom (Smart Lead Capture & Auto-CRM Live Demo)

> **Design Read:** Commercial B2B interior architecture landing page and live lead automation workbench for small-business Upwork buyers, in a warm architectural editorial style, dial `ENERGY 2 / RHYTHM 3 / MOTION 1`.

## Identity
- **Fictional Demo Brand:** Alder & Loom (`Commercial Interiors | Live Interactive Demo`).
- **Transparency Rule:** Clearly labeled as a self-initiated Live Interactive Demo. No fabricated testimonials, statistics, client logos, or fake reviews.
- **Logo Mark:** Minimal geometric architectural L-bracket SVG mark (2 crisp lines) paired with editorial serif wordmark `Alder & Loom`.

## Dials
- **Dial:** `ENERGY 2 / RHYTHM 3 / MOTION 1`
- **ENERGY 2 (Balanced):** Clear editorial hierarchy, tactile warm paper surfaces, one focal point per viewport.
- **RHYTHM 3 (Varied):** Every section uses a distinct layout composition (asymmetric split hero -> 4-stage architectural rail -> master-detail CRM workbench -> two-column n8n blueprint -> single-band footer).
- **MOTION 1 (Calm):** Subtle `150ms` hover, active, focus, and tab transitions only. Zero endless loops, zero pulsing dots, full `prefers-reduced-motion: reduce` compliance.

## Palette (WCAG AA Verified via `contrast-check.py`, 28/28 pairings pass >= 4.5:1)
Core palette: warm neutral base + deep charcoal ink + 1 terracotta accent.

| Token | Light Mode | Dark Mode | Purpose |
| :--- | :--- | :--- | :--- |
| `--bg-page` | `#F6F2EA` | `#141311` | Warm paper / obsidian slate ground plane |
| `--bg-surface` | `#FCFBF8` | `#1E1C19` | Primary elevated workspace panels |
| `--bg-muted` | `#EAE3D5` | `#2A2723` | Secondary rails, preset bar, inactive tabs |
| `--text-primary` | `#1A1917` | `#F3EFE6` | Primary ink (15.73:1 light, 16.18:1 dark) |
| `--text-secondary` | `#524E48` | `#B8B1A5` | Secondary copy (7.40:1 light, 8.73:1 dark) |
| `--border-subtle` | `#D6CEC0` | `#36322D` | Structural architectural dividers |
| `--border-control` | `#766F64` | `#8A8377` | Control outlines (>= 4.5:1 vs surface) |
| `--accent` | `#A84225` | `#E37352` | Single deliberate accent on primary CTA, active step, focus ring |
| `--accent-hover` | `#8C341B` | `#EE8768` | Hover shift for primary accent |
| `--accent-ink` | `#FFFFFF` | `#141311` | Button label on accent fill (6.05:1 both themes) |
| `--hot-fg` / `--hot-bg` | `#8F2D14` / `#FBE8E2` | `#FFB39E` / `#3D1A12` | Hot lead badge (always paired with text `HOT`) |
| `--warm-fg` / `--warm-bg` | `#7A4A0B` / `#FAF0D7` | `#F7D188` / `#38280D` | Warm lead badge (always paired with text `WARM`) |
| `--cold-fg` / `--cold-bg` | `#284B63` / `#E4EEF4` | `#A9D2ED` / `#142A38` | Cold lead badge (always paired with text `COLD`) |
| `--success-fg` / `--success-bg` | `#1D563A` / `#E2F2E9` | `#9AE0B8` / `#123322` | Confirmed feedback (paired with text) |
| `--error-fg` / `--error-bg` | `#9E1F1F` / `#FCE8E8` | `#FFB0B0` / `#3D1515` | Validation & API failure feedback (paired with text) |

## Typography
- **Display / Headings:** `Newsreader` (editorial serif for architectural warmth and spatial authority).
- **Body / Controls:** `Plus Jakarta Sans` (clear legibility across dense forms, CRM lists, and email drafts).
- **Data / Payloads:** `IBM Plex Mono` (restricted to numeric scores, timestamps, HTTP codes, and webhook JSON).

## Surfaces, Radius & Elevation
- **Radius Scale:** `2px` (badges/tags), `4px` (inputs/buttons), `6px` (structural panels). No uniform pill shapes.
- **Elevation:** Flat surfaces separated by `1px` architectural borders; one subtle drop shadow reserved solely for the hero consultation intake card to establish the page's primary focal point.
- **Glass / Glow:** Zero glassmorphism, zero glow effects.
