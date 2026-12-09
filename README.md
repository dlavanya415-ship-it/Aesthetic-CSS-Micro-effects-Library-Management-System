# Athenaeum — Library Management System

A Library Management System built with semantic **HTML5**, **CSS3**, and modular **vanilla JavaScript** (bundled with **Vite** and tested with **Vitest**). The application focuses strictly on catalog management, real-time filtering, book borrowing, CSS micro-interactions, strict edge-case input validation, and non-crashing diagnostic error logging.

---

## Setup, Test, and Build Commands

### Prerequisites
- Node.js 18+ and npm

### Commands
```bash
# Install dependencies
npm install

# Start Vite development server (http://localhost:3000)
npm run dev

# Run all automated Vitest edge-case and integration tests
npm test

# Run Vitest in watch mode
npm run test:watch

# Type-check JavaScript modules and build production bundle
npm run lint
npm run build
```

---

## Project Structure

- `index.html` — Semantic HTML5 workspace layout (header navigation, catalog metrics, real-time search & section filter, catalog grid, book registration form, diagnostic log panel, and toast viewport).
- `src/styles.css` — Pure CSS3 styling, hover lift cards, shimmer skeleton placeholders, `[data-micro-press]` tactile compression, animated toast notifications (`info`, `success`, `error`), and `@media (prefers-reduced-motion: reduce)` rules.
- `src/main.js` — Application entry point wiring DOM events, catalog updates, real-time filtering, form validation feedback, skeleton loading transitions, and live log rendering.
- `src/modules/validation.js` — Strict input validator (`validateBookInput`, `validateSearchQuery`, `parseStrictFormInteger`) enforcing type checks, whitespace trimming, and numeric bounds.
- `src/modules/errorLogger.js` — Non-crashing structured error logger (`createErrorLogger`, `diagnosticLogger`) recording ISO timestamps, error codes, messages, context, and root causes.
- `src/modules/libraryCatalog.js` — Catalog state service (`createLibraryCatalog`) handling real-time title/author and section filtering, book registration, borrowing/returning, and safe `localStorage` persistence.
- `src/modules/microInteractions.js` — Decoupled controller module managing `[data-micro-press]` states, `aria-busy` synchronization, and animated toast panels.
- `tests/` — Vitest test suites (`validation.test.js`, `errorLogger.test.js`, `libraryCatalog.test.js`).

---

## Design Notes

### 1. Layout & Domain Structure
- **Single-Elevation Editorial Workspace**: Built around a crisp neutral surface (`#F8FAFC` canvas, `#FFFFFF` bordered cards, `#0F172A` primary ink) with tabular numerals (`font-variant-numeric: tabular-nums`) on copy counts, publication years, timestamps, and metrics to prevent vertical jitter.
- **Zero-Pill Discipline**: Book metadata (`Section` and `Year`) and availability status (`Available` / `Checked out` + `X / Y copies`) render as clean, unboxed typography paired with a compact availability bar rather than cluttered badge capsules.
- **Real-Time Filtering**: Typing in the search field or changing the section selector filters the catalog immediately across `title`, `author`, and `section`, with an `aria-live="polite"` count readout and an empty-state reset control when zero titles match.

### 2. CSS3 Micro-Interactions & Loading States (`src/styles.css` + `src/modules/microInteractions.js`)
- **Shimmer Skeleton Placeholders**: Clicking **Refresh Catalog**, **Restore Default Catalog**, or registering a new book sets `aria-busy="true"` via `setCatalogBusyState` and renders geometry-matched `.skeleton-card` placeholders with a compositor-only `translateX` shimmer sweep (`@keyframes skeleton-shimmer`).
- **Tactile Pointer & Keyboard Press (`[data-micro-press]`)**: `createMicroInteractionController` attaches delegated `pointerdown`, `pointerup`, `pointerout`, `pointercancel`, `keydown` (`Enter`/`Space`), and `keyup` listeners on `document`. Active buttons receive `data-micro-pressed="true"` and scale smoothly to `0.97` over `140ms` (`cubic-bezier(0.16, 1, 0.3, 1)`), while disabled controls are ignored.
- **Hover Lift**: `.book-card` elevates `-2px` on hover with a soft diffused shadow using compositor-friendly `transform` and `box-shadow` transitions.
- **Animated Toast Notifications**: `createToastController` renders `info`, `success`, and `error` panels with `entering` → `visible` → `exiting` transitions, a hover-pausable countdown bar, and an accessible dismiss button (`×`).
- **Reduced Motion Support**: `@media (prefers-reduced-motion: reduce)` and `prefersReducedMotion()` disable slide, scale, lift, and shimmer animations while preserving immediate visual and semantic feedback.

### 3. Edge-Case Input Validation (`src/modules/validation.js`)
`validateBookInput` validates `title`, `author`, `section`, `copies`, and `year` strictly with zero implicit coercion on programmatic payloads:
- **Empty & Whitespace Inputs**: `""`, `"   "`, and `"\t\n"` fail with `VAL_*_EMPTY`.
- **Very Large Strings & Out-of-Range Numbers**: Strings exceeding field limits (e.g., 10,000-character payloads) fail fast with `VAL_*_TOO_LONG`; numbers outside `copies: 1..500` or `year: 1450..2030` (including `Number.MAX_SAFE_INTEGER`, `0`, and negatives) fail with `VAL_*_OUT_OF_RANGE`.
- **Wrong Types**: Passing `null`, `undefined`, arrays (`[]`), plain objects (`{}`), booleans (`true`/`false`), `NaN`, `Infinity`, non-integer floats (`2.5`, `2020.75`), or objects with throwing property getters fails cleanly with `VAL_*_TYPE`, `VAL_*_NOT_FINITE`, `VAL_*_NON_INTEGER`, or `VAL_HOSTILE_GETTER`.
- **Search Query Guards**: `validateSearchQuery` rejects non-string queries (`VAL_SEARCH_TYPE`) and truncates oversized queries above 120 characters (`VAL_SEARCH_TOO_LONG`) without crashing.

### 4. Non-Crashing Error Handling & Structured Diagnostic Logging (`src/modules/errorLogger.js`)
- **Zero-Throw Guarantee**: Every catalog operation (`addBook`, `borrowBook`, `returnBook`, `filterBooks`, `localStorage` reads/writes) and logger call runs inside defensive `try/catch` blocks and returns structured `{ ok, code, message }` outcomes rather than throwing uncaught exceptions.
- **Safe Serialization**: `safeSerializeValue` and `serializeCause` track visited objects via `WeakSet` (`[Circular]`), guard property getters (`[GetterError:...]`), format `BigInt`, `Symbol`, `NaN`, and `Infinity` explicitly, and truncate oversized strings.
- **Live Diagnostic Error Log**: Subscribes directly to `diagnosticLogger` to display ISO timestamps, severity levels, error codes, messages, JSON context, and root causes in real time, paired with a **Clear Log** button.
