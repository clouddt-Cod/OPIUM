# The Screening Room Design System

Dial: ENERGY 2 / RHYTHM 2 / MOTION 2

## 1. Visual Theme & Atmosphere

The Screening Room is a dark archival film shelf and personal screening log built for quiet focus around movie artwork and ticket memories. It pairs the film-first dark contrast of a private projection room with the warm serif and restrained single-accent discipline of an editorial journal.

The interface recedes behind `1px` structural hairlines on stepped matte charcoal surfaces so film spines, posters, and typography hold attention without chrome clutter or ambient glow.

### Key Characteristics
- Matte dark archival room canvas (`#08080A` / `oklch(0.14 0.008 60)`) with stepped charcoal surfaces (`#101013`, `#17171B`)
- Crisp `1px` hairline borders (`rgba(255, 255, 255, 0.09)`) instead of decorative drop shadows on UI chrome
- Self-hosted Fontsource triad: `Instrument Serif` for display titles and monthly numerals, `Hanken Grotesk` for UI and tabular stats, `Courier Prime` for ticket stub serials and catalog codes
- Strict two-accent discipline: Tungsten Amber (`oklch(0.78 0.14 70)`) for focus rings, selected states, and ratings; Ember (`oklch(0.68 0.17 25)`) for rewatch counts and favorite hearts
- Zero radial blur orbs, gradient text headlines, dot-grid textures, or generic glassmorphism on the main wall
- Film-derived palettes stay scoped to each film's spine artwork and active Pull-Out detail backdrop
- Pure CSS transitions and Web Animations API motion (`transform` and `opacity` only) with non-destructive `prefers-reduced-motion` parity

## 2. Color Palette & Roles

The palette runs dark-first in `oklch` space with warm archival whites, neutral charcoal luminance steps, and two strictly scoped functional accents. Neutral surfaces never compete with film poster colors.

### Primary
| Hex / OKLCH | Role | Where seen |
|---|---|---|
| `oklch(0.14 0.008 60)` (`#08080A` meta fallback) | Canvas base | `:root --bg-canvas`, `body`, `<meta name="theme-color">` |
| `oklch(0.95 0.008 75)` (`#F1EFEA`) | Primary text | Headings, primary copy, active nav labels (`>= 15:1` on canvas) |
| `oklch(0.75 0.01 70)` (`#B2AEA7`) | Secondary text | Supporting descriptions, metadata labels (`>= 7:1` on canvas) |
| `oklch(0.68 0.01 70)` (`#9A958E`) | Muted text | Helper notes, inactive tab labels (`>= 4.5:1` on `#101013` and `#17171B`) |

### Surfaces
| Hex / OKLCH | Role | Where seen |
|---|---|---|
| `#101013` (`oklch(0.17 0.006 285)`) | Resting card & bar surface | Cards, TopNav, BottomThumbBar, EmptyState panels |
| `#17171B` (`oklch(0.205 0.007 285)`) | Raised interactive control | Buttons, inputs, active tab fills, ticket stub surface |
| `rgba(16, 16, 19, 0.92)` | Overlay scrim base | Pull-Out sheet scrim behind isolated pre-blurred `<img>` backdrop |

### Accent
| Hex / OKLCH | Role | Where seen |
|---|---|---|
| `oklch(0.78 0.14 70)` (`#E2A84B`) | Tungsten Amber | `:focus-visible` `2px` rings, selected nav/filter controls, primary CTA fill, star ratings only |
| `oklch(0.16 0.02 60)` (`#120F0A`) | Amber ink | Text and icons placed inside filled Tungsten Amber buttons (`>= 8:1` contrast) |
| `oklch(0.68 0.17 25)` (`#E06D53`) | Ember | Rewatch count badges and favorite heart markers only |

### Semantic
| Hex / OKLCH | Role | Where seen |
|---|---|---|
| `oklch(0.74 0.13 150)` (`#62B885`) | Confirmation / synced | Sync success status, matched Notes line indicator |
| `oklch(0.78 0.14 70)` (`#E2A84B`) | Warning / ambiguous | Ambiguous TMDB review queue state, 429 retry prompt |
| `oklch(0.66 0.18 25)` (`#E05A47`) | Destructive / error | Validation errors, delete confirmation, failed sync notice |

### Borders
| Value | Role | Where seen |
|---|---|---|
| `rgba(255, 255, 255, 0.09)` | Hairline divider | Card outlines, nav dividers, empty-state frames |
| `rgba(255, 255, 255, 0.16)` | Strong hairline | Interactive control borders, hovered inputs, focused container edges |

### Notes
Tungsten Amber (`--accent-amber`) and Ember (`--accent-ember`) carry strict functional meaning and never appear as decorative gradients or background washes. All muted and secondary text tokens are calibrated to maintain at least `4.5:1` contrast against `#101013` and `#17171B`.

## 3. Typography Rules

Display: `Instrument Serif` (bundled via `@fontsource/instrument-serif`). Body & UI: `Hanken Grotesk` (weights 400, 500, 600 via `@fontsource/hanken-grotesk`). Serial & Catalog Mono: `Courier Prime` (weights 400, 700 via `@fontsource/courier-prime`). All three families are self-hosted via Fontsource with zero external font CDN flicker.

### Hierarchy
| Role | Font | Size | Weight | Line height | Letter spacing |
|---|---|---|---|---|---|
| Display | Instrument Serif | `clamp(2.5rem, 5vw, 3.75rem)` | 400 | 1.05 | -0.02em |
| H1 | Instrument Serif | `clamp(2rem, 4vw, 3rem)` | 400 | 1.08 | -0.015em |
| H2 | Instrument Serif | `1.75rem` (28px) | 400 | 1.15 | -0.01em |
| H3 | Hanken Grotesk | `1.125rem` (18px) | 600 | 1.3 | 0 |
| Body | Hanken Grotesk | `1rem` (16px) | 400 | 1.5 | 0 |
| Small | Hanken Grotesk | `0.875rem` (14px) | 500 | 1.4 | 0 |
| Mono | Courier Prime | `0.8125rem` (13px) | 400 | 1.45 | 0.02em |

### Principles
- Headings render immediately with `text-wrap: balance` and never use typewriter animations or eyebrow pill kickers above `<h1>`.
- UI labels, navigation tabs, and buttons use sentence case (`Log film (L)`, `Shared film shelf (read-only)`) rather than all-caps tracking.
- Body paragraphs use `text-wrap: pretty` and stay within a `65ch` maximum measure for comfortable reading.
- Numeric counters, runtime badges, and `Ledger` statistics enable `font-variant-numeric: tabular-nums` on `Hanken Grotesk`.
- `Courier Prime` is reserved for printed ticket stub details and `#001` shelf catalog numbers, never as generic developer-terminal decoration.

## 4. Component Stylings

### Buttons
- **Primary (`Log film (L)`, `Add to shelf`):** background `var(--accent-amber)`, text `var(--accent-amber-ink)`, border `1px solid transparent`, radius `8px`, min-height `44px`, padding `0 16px`, font `Hanken Grotesk` 600 at `14px`. Hover dims background slightly via opacity/surface tint (`0.92`) without scaling the hit target.
- **Secondary / Outline (`Pick another`, `Flip Stub`):** background `var(--surface-raised)`, text `var(--text-primary)`, border `1px solid var(--border-strong)`, radius `8px`, min-height `44px`, padding `0 14px`.
- **Ghost (Nav tabs, filter toggles):** background `transparent` (`var(--surface-raised)` when selected), text `var(--text-secondary)` (`var(--accent-amber)` or `var(--text-primary)` when active), border `1px solid transparent`, radius `8px`, min-height `44px`.
- **Destructive:** background `transparent`, text `var(--accent-ember)`, border `1px solid rgba(224, 109, 83, 0.35)`, radius `8px`, min-height `44px`.

### Cards & Containers
- **Surface:** `var(--surface-card)` (`#101013`), border `1px solid var(--border-hairline)`, radius `12px`, padding `24px`, zero drop shadows (`box-shadow: none`).
- **Empty State Panel:** dashed or solid `1px solid var(--border-hairline)` container on `var(--surface-card)` with clear action copy and optional primary button in owner mode.

### Inputs
- **Fields (`Notes` textarea, Quick-Log search, `Ledger` heading input):** background `var(--surface-raised)` (`#17171B`), text `var(--text-primary)`, placeholder `var(--text-muted)`, border `1px solid var(--border-hairline)`, radius `8px`, min-height `44px`, padding `10px 12px`.
- **Focus:** `2px solid var(--accent-amber)` outline with `2px` offset (`:focus-visible`).

### Navigation
- **Desktop (`>= 768px`):** single compact `<header>` containing the wordmark (`The Screening Room`), primary `<nav>` tab list (`Shelf`, `Program`, `Log` in owner mode, `Ledger`), optional `Shared film shelf (read-only)` badge in visitor mode, and right-aligned `Log film (L)` primary button in owner mode.
- **Mobile (`< 768px`):** compact top header with wordmark and `ReadOnlyBadge` (when public) or compact `Log` button (when owner), paired with a fixed `<nav>` bottom thumb bar (`BottomThumbBar`) using `padding-bottom: max(0.5rem, env(safe-area-inset-bottom))`, `>= 44x44px` tap targets, and `lucide-react` icons (`strokeWidth={1.75}`) with text labels.
- **Iconography Rationale (Purpose-Gate R-04):** Direct per-icon imports from `lucide-react` at a uniform `1.75` stroke weight keep the bundle tree-shaken and prevent emoji substitution in headings, tabs, and ticket controls.

### Image Treatment
- Film posters use `aspect-ratio: 2 / 3`, radius `6px`, `object-fit: cover`, and `width`/`height` attributes to eliminate layout shift.
- Pull-Out detail backdrop fades in a pre-blurred `<img>` layer (`opacity` `220ms`) isolated behind a dark scrim rather than live `backdrop-filter` animation.

### Distinctive Components
- **Virtualized 3D Cinema Spine Shelf:** stationary outer `<button>` hit-targets wrapping transforming `.spine-face` elements scaled by film runtime, labeled with `Courier Prime` `#001` catalog numbers and poster-extracted tint.
- **Pull-Out Film Detail Sheet:** WAAPI FLIP transition (`380ms` open / `220ms` close) into a split desktop panel or full mobile sheet (`overscroll-behavior: contain`).
- **180-Degree Ticket Stub Card:** explicit `Flip Stub` button rotating `.stub-card` (`transform-style: preserve-3d`, `backface-visibility: hidden`) to reveal screening date, format, venue, seat note, and `Watched with`.

## 5. Layout Principles

### Spacing Scale
- Base unit: `4px` (`0.25rem`).
- Active ramp: `4px`, `8px`, `12px`, `16px`, `24px`, `32px`, `48px`, `64px`.
- Tight control groups use `8px` (`gap-2`) to `12px` (`gap-3`); major vertical regions separate by `32px` to `48px` with more space above headings than below.

### Grid
- Max page container width: `1280px` (`max-w-7xl`) centered with `16px` mobile / `24px` tablet / `32px` desktop horizontal gutters.
- Tablet (`~768px`) poster contact sheet uses a 3-column `minmax` fluid grid; mobile (`390px`) uses a 2-column poster grid or `>= 48px` tall horizontal spine rows.

### Whitespace
Density stays calm and intentional: navigation fits on one compact bar without secondary sidebars, and shelf items carry clear breathing room so poster art and spine typography remain legible without crowded overlays.

### Radius Scale
- `4px`: inline tags, catalog badges, ticket stub perforations
- `8px`: buttons, nav tabs, inputs, poster thumbnails
- `12px`: cards, empty-state panels, detail sheet surfaces
- `9999px`: read-only visitor pill badge only

## 6. Depth & Elevation

### Levels
| Level | Use | Treatment |
|---|---|---|
| 0 | Canvas (`body`, main wall) | Flat `var(--bg-canvas)` (`#08080A` / `oklch(0.14 0.008 60)`), no border, no shadow |
| 1 | Resting cards, nav bars, empty states | `var(--surface-card)` (`#101013`) + `1px solid var(--border-hairline)`, `box-shadow: none` |
| 2 | Raised interactive controls, inputs, stub | `var(--surface-raised)` (`#17171B`) + `1px solid var(--border-strong)`, `box-shadow: none` |
| 3 | Pull-Out film sheet & modals | `var(--surface-card)` over `rgba(8, 8, 10, 0.84)` scrim + isolated pre-blurred `<img>` backdrop |

### Philosophy
Depth comes from stepped charcoal luminance (`#08080A` -> `#101013` -> `#17171B`) and `1px` crisp hairlines rather than drop shadows. Removing decorative chrome shadows keeps visual weight on the 3D film spines and Pull-Out detail layer.

## 7. Interaction & Motion

### Hover States
- Buttons and tabs shift background luminance subtly between `transparent`, `var(--surface-card)`, and `var(--surface-raised)`.
- Spine buttons keep their outer `<button>` hit-target stationary while `.spine-face` lifts `translate3d(0, -4px, 16px)` in `160ms` (`120ms` return); hover preview card delays `140ms` enter and `0ms` leave.

### Focus States
- Every focusable element displays a `2px solid var(--accent-amber)` outline with `outline-offset: 2px` on `:focus-visible`.
- Browser defaults are themed to the dark room: `color-scheme: dark`, dark thin scrollbars, amber `::selection` tint, and `cursor: pointer` on all enabled interactive controls (`cursor: not-allowed` on disabled controls).

### Transitions
- Easing curve: `cubic-bezier(0.16, 1, 0.3, 1)` (`--ease-out-expo`), with exits faster than entrances and zero bounce springs or `transition: all`.
- Animatable properties: `transform` and `opacity` only (plus explicit `color` / `background-color` / `border-color` state transitions on controls).
- Calibrated timings:
  - Spine hover / tap: `160ms` enter, `120ms` exit.
  - Filter gravity-drop: `180ms` (`translateY(16px)` + `opacity: 0`, stagger capped at `<= 120ms`), `240ms` return, `260ms` FLIP reflow.
  - Pull-Out FLIP detail: `380ms` expand, `220ms` retract, `220ms` pre-blurred backdrop fade.
  - Ticket Stub `180deg` flip: `340ms` forward, `260ms` return (`transform-style: preserve-3d`).
  - Tonight reveal: `200ms` immediate reveal without countdowns.
- Reduced motion (`@media (prefers-reduced-motion: reduce)`): eliminates spatial travel and 3D rotation (`0px` / `0deg`), replacing transitions with `120-160ms` opacity cross-fades and `opacity: 0.18` dim states while preserving feedback legibility.

## 8. Responsive Behavior

### Breakpoints
| Name | Width | Primary changes |
|---|---|---|
| Mobile | `< 768px` (`390px` baseline) | Fixed bottom thumb bar with `safe-area-inset-bottom`, `<main>` matching `scroll-padding-bottom`, 2-col poster grid / `>= 48px` spine rows, full-screen detail sheet |
| Tablet | `>= 768px` (`768px` baseline) | Compact top nav bar, 3-column fluid poster contact sheet, max 4 controls per filter group |
| Desktop | `>= 1024px` (`1440px` baseline) | Full horizontal 3D spine shelf with arrow-key navigation, split Pull-Out detail sheet, `Log film (L)` action visible in top nav |

### Touch Targets
- All buttons, bottom thumb bar tabs, and mobile spine rows maintain a minimum `44x44px` hit target (`48px` height on mobile bar tabs and spine rows) with at least `8px` spacing between adjacent thumb controls.

### Collapsing Strategy
- Below `768px`, primary navigation moves from the top bar into the fixed bottom thumb bar so all destinations (`Shelf`, `Program`, `Log` for owner, `Ledger`) stay reachable in one thumb zone without hamburger menus or hidden links.
- In read-only visitor mode (`?view=public`), `Log` is removed from both top and bottom navigation and `Log film (L)` is omitted.

### Image Behavior
- Posters use `object-fit: cover` inside `2:3` aspect-ratio frames, served as `w342` thumbnails on grid/shelf views and `w780` on Pull-Out backdrops, capped inside the `<= 60 MB` Service Worker LRU cache.

## 9. Agent Prompt Guide

### Quick Color Reference
```text
#08080A  // --bg-canvas fallback (oklch(0.14 0.008 60))
#101013  // --surface-card (resting containers & nav bars)
#17171B  // --surface-raised (controls, inputs, ticket stub)
#F1EFEA  // --text-primary (oklch(0.95 0.008 75))
#B2AEA7  // --text-secondary (oklch(0.75 0.01 70))
#9A958E  // --text-muted (oklch(0.68 0.01 70))
#E2A84B  // --accent-amber (oklch(0.78 0.14 70) - focus, selection, ratings)
#E06D53  // --accent-ember (oklch(0.68 0.17 25) - rewatch count, favorite heart)
rgba(255, 255, 255, 0.09) // --border-hairline
```

### Example Prompts
- "Build a shelf filter bar using `--surface-card` (`#101013`) and `1px solid rgba(255, 255, 255, 0.09)` borders with `Hanken Grotesk` sentence-case controls (`44px` min-height), limiting active selection styling to `oklch(0.78 0.14 70)` and grouping at most 4 controls per cluster."
- "Implement the Pull-Out film detail sheet with a `380ms` `cubic-bezier(0.16, 1, 0.3, 1)` FLIP reveal over an isolated `220ms` opacity-faded pre-blurred backdrop image, using `Instrument Serif` for the film title and `Courier Prime` for the `#001` catalog code."
- "Create the mobile `BottomThumbBar` at `390px` on `--surface-card` with a top hairline, `padding-bottom: max(0.5rem, env(safe-area-inset-bottom))`, `48x48px` labeled `lucide-react` tab buttons, and matching `scroll-padding-bottom` on `html`."

### Iteration Guide
1. Keep `--accent-amber` (`oklch(0.78 0.14 70)`) strictly on focus rings, active/selected states, primary CTAs, and star ratings; keep `--accent-ember` (`oklch(0.68 0.17 25)`) strictly on rewatches and favorites.
2. Never add drop shadows, ambient radial glow blobs, gradient text, or `backdrop-filter` blur across cards or navigation bars; use stepped charcoal surfaces and `1px` hairlines.
3. Keep every transition on `transform` or `opacity` (never `transition: all`), and test both standard and `prefers-reduced-motion: reduce` before marking any UI task done.
4. Keep UI copy in plain, active sentence case with zero em-dashes (U+2014), zero eyebrow pill kickers above `<h1>`, and honest empty/loading/error states.
5. Verify zero horizontal overflow (`scrollWidth <= innerWidth`) and `>= 44x44px` tap targets at `390px`, `768px`, and `1440px` after every layout change.
