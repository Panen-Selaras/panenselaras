# DESIGN.md — PanenSelaras

## Design Read & Dials

Reading this as: Agritech supply-chain operations web application (public overview, authentication, and four role-isolated operational portals) for Indonesian catering businesses, farmer group leaders, smallholder farmers, and competition auditors, in a clean, grounded Agritech SaaS visual language, dial ENERGY 2 / RHYTHM 2 / MOTION 1.

- **Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 1`
  - **ENERGY 2 (Balanced):** Credible, grounded agricultural operations interface with high-contrast forest ink and warm field neutrals instead of loud neon-brutalist outlines.
  - **RHYTHM 2 (Consistent with purposeful breaks):** Shared navigation and card tokens across the app, while each screen's layout follows its primary user decision (farmers open directly on the quota decision card; buyers open on procurement dispatch; leaders open on pending validations; auditors open on system trace).
  - **MOTION 1 (Calm):** Subtle hover/focus transitions and `prefers-reduced-motion` compliance; no staggered tab-switch entrance animations and no moving elements on the map.

## One-Line Rationale for Every Major Decision (R-31)

- **Color Palette (R-29):** Restricted to 2 core brand colors (`#152818` Deep Forest Ink and `#1f6f3d` Harvest Leaf Green) plus 1 deliberate accent (`#a3e635` Sprout Lime) over warm agricultural neutrals (`#f7f9f5`, `#ffffff`, `#eef3eb`) because operations software must keep attention on quantities, prices, and gates rather than competing decorative hues.
- **Typography (R-06):** Paired `Bricolage Grotesque` (weights 600–800) for brand marks, section titles, and tabular numeric figures with `Plus Jakarta Sans` (weights 400–700) for Indonesian body copy and labels so numbers scan cleanly without monospace-as-decoration or wide-tracked all-caps labels.
- **Spacing & Layout (R-05, C-3):** Each route uses a 1160px max-width shell with a clear focal hierarchy per role (avoiding identical 4-KPI rows at the top of every portal) and a dedicated public overview at `/` so first-time visitors see how the 4-role human-AI coordination works before signing in.
- **Borders & Elevation (R-12):** Replaced heavy 2.5px outlines and 6px offset shadows across all components with crisp 1px structural borders (`#d5dfd0`), keeping subtle drop shadows exclusively for the primary focal action card and modal dialogs so elevation signals priority.
- **Border Radius Hierarchy (R-11):** Separated component roles by corner radius: `16px` for cards, `20px` for modals, `10px` for buttons/inputs/tabs, and `6px` for status badges, reserving full circles only for map pins and live sync indicators.
- **Background & Gradients (R-01):** Removed full-page radial background orbs and diagonal card gradients in favor of solid matte surfaces (`#f7f9f5` canvas, `#ffffff` cards, `#eef6ee` active work panels, `#152818` contract panels) so contrast remains uniform across every pixel of text.
- **Modal Blur (R-10):** Applied `backdrop-filter: blur(4px)` solely on `.konfirmasi-lapisan` (1 element total) to separate confirmation/error dialogs from the underlying operational workspace.
- **Button Arrows & Badges (R-08, R-09):** Removed decorative `→` arrows from standard form and action buttons so labels state the exact action directly, and kept badges strictly for operational states (gate status, pickup status, role label) with text + icon pairs.
- **LogoMark SVG (R-23):** Custom two-leaf geometric sprout emblem (`#152818` stem/primary leaf + `#a3e635` secondary leaf inside a framed `#152818` badge) representing coordinated smallholder harvests without generic AI sparkles or rotated stickers.

- **Map:** Shows only the catering location and one point per supplying village (`LokasiPanen.tsx`, `PetaLeaflet.tsx`). A village point is the average position of its farmers in the order. There is no truck, route line, or pickup sequence. Each village keeps one colour in the supply bar, its legend, and its pin.

## Phone Layout: "Peti Panen" (up to 680px)

Lives in `frontend/src/app/mobile.css` and `components/Panen.tsx`. Desktop keeps the tokens and layout described above.

- **Order header:** Dark green (`#17492c`) header with the order weight as the largest text, followed by a wooden crate drawn with the commodities actually in the order. Page titles shrink on these screens so the order leads.
- **One order at a time:** Active orders are picked from a horizontal row; orders waiting for this role are opened first and marked "Perlu dijawab". History is a list that opens one order.
- **Decision before map:** When a buyer or group leader must act, the map moves below the decision.
- **Bottom navigation:** Portal tabs become a fixed bar with at most five targets; the buyer's last two tabs sit under "Lainnya". Guests get the same bar for public pages.
- **Section colours:** Orders and history use a green header, market, stock, and field screens use lime (`#b7e35a`), planting screens use harvest yellow (`#f7bf45`). Set through `--kepala*` in `mobile.css`.
- **Order trail:** Five steps under the order title (Ketua, Petani, Harga, Kontrak, Kirim). Lime is done, yellow is waiting now.
- **Market stall:** Each farmer group is a stall with a striped awning and a crate holding its largest stocks (`Kios` in `components/PanenHP.tsx`).
- **Stock shelf:** Stock is drawn on wooden shelves with kilograms below; empty commodities are left out (`RakStok`). Farmer rows open their own shelf.
- **Planting beds:** Each turn is a bed: a seedling waits for an answer, a full plant is approved, bare soil has left (`KartuTanam`). The status is always written below it.
- **Farm stock:** One list to read and edit, with 5 kg steppers and the reserved amount per commodity (`KebunHP`).
- **Folded details:** Agent notes, contract summaries, and settled quota lists use native `<details>`. Desktop shows them open.
- **Type and size:** `Outfit` for all text, inputs at 16px, and touch targets of at least 44px.
- **Phone tokens:** `--hijau-tua #17492c`, `--lime #b7e35a`, `--tinta #132a1b`, `--abu #50604f`, `--kertas #f4f7f1`.
- **Village colours:** `#2f8f4e`, `#f4b63a`, `#e8623d`, `#2f7f9e`, `#8b5a9f`, ordered by supply. Names and weights are always written next to the colour.

## Palette & Contrast Verification (WCAG AA)

| Role | Token | Hex | Verified Contrast Pair | Ratio |
| :--- | :--- | :--- | :--- | :--- |
| Canvas | `--kertas` | `#f7f9f5` | `#152818` on `#f7f9f5` | 14.70:1 (PASS) |
| Surface | `--putih` | `#ffffff` | `#152818` on `#ffffff` | 15.57:1 (PASS) |
| Muted Text | `--abu` | `#475b49` | `#475b49` on `#ffffff` | 7.34:1 (PASS) |
| Core 1 (Forest Ink) | `--hijau-tua` | `#152818` | `#ffffff` on `#152818` | 15.57:1 (PASS) |
| Core 2 (Leaf Green) | `--hijau-aksi` | `#1f6f3d` | `#ffffff` on `#1f6f3d` | 6.18:1 (PASS) |
| Deliberate Accent | `--lime` | `#a3e635` | `#152818` on `#a3e635` | 10.33:1 (PASS) |
| Active Focal Tint | `--panel-fokus` | `#eef6ee` | `#314e35` on `#eef6ee` | 8.39:1 (PASS) |
| Semantic Approved | `--st-ok-bg` / `--st-ok-fg` | `#dcfce7` / `#14532d` | `#14532d` on `#dcfce7` | 8.30:1 (PASS) |
| Semantic Warning | `--st-warn-bg` / `--st-warn-fg` | `#fef3c7` / `#78350f` | `#78350f` on `#fef3c7` | 8.15:1 (PASS) |
| Semantic Transit/Pickup | `--oranye` | `#c2410c` | `#ffffff` on `#c2410c` | 5.18:1 (PASS) |
| Semantic Error/Cancel | `--st-err-bg` / `--st-err-fg` | `#fee2e2` / `#991b1b` | `#991b1b` on `#fee2e2` | 6.80:1 (PASS) |
| Semantic Info | `--st-info-bg` / `--st-info-fg` | `#e0f2fe` / `#0c4a6e` | `#0c4a6e` on `#e0f2fe` | 8.24:1 (PASS) |

## `:root` Design Tokens

```css
:root {
  color-scheme: light;
  --hijau-tua: #152818;
  --hijau-aksi: #1f6f3d;
  --hijau-aksi-hover: #185730;
  --lime: #a3e635;
  --lime-lembut: #ecfccb;
  --tinta: #152818;
  --abu: #475b49;
  --kertas: #f7f9f5;
  --putih: #ffffff;
  --permukaan-lembut: #eef3eb;
  --panel-fokus: #eef6ee;
  --krem: #fbfaf4;
  --garis-halus: #d5dfd0;
  --garis-kontrol: #738674;
  --oranye: #c2410c;
  --kuning: #fef3c7;
  --merah: #991b1b;
  --merah-latar: #fee2e2;
  --biru: #0c4a6e;
  --info-latar: #e0f2fe;
  --st-ok-bg: #dcfce7;
  --st-ok-fg: #14532d;
  --st-warn-bg: #fef3c7;
  --st-warn-fg: #78350f;
  --st-err-bg: #fee2e2;
  --st-err-fg: #991b1b;
  --st-info-bg: #e0f2fe;
  --st-info-fg: #0c4a6e;
  --bayangan-fokus: 0 8px 24px rgba(21, 40, 24, 0.08);
  --bayangan-modal: 0 18px 40px rgba(21, 40, 24, 0.18);
  --radius-kartu: 16px;
  --radius-modal: 20px;
  --radius-kontrol: 10px;
  --radius-badge: 6px;
  --font-display: "Bricolage Grotesque", "Plus Jakarta Sans", system-ui, sans-serif;
  --font-body: "Plus Jakarta Sans", system-ui, sans-serif;
}
```
