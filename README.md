# Athenaeum — Library Management System

A resilient, accessibility-first Library Management System built with HTML5, CSS3, JavaScript/TypeScript, Vite, and Vitest. The application combines tactile micro-interactions, non-crashing error boundaries, structured diagnostic logging, and strict edge-case input validation.

---

## Quick Start & Commands

### Prerequisites
- Node.js 18+ and npm

### Setup & Development
```bash
# 1. Install dependencies
npm install

# 2. Start the development server (port 3000)
npm run dev

# 3. Run automated Vitest edge-case and resilience tests
npm test

# 4. Run tests in watch mode
npm run test:watch

# 5. Type-check and create production build
npm run lint
npm run build
```

---

## Architecture & Module Structure

- `src/styles/micro-effects.css` — Modular CSS3 stylesheet for skeleton shimmer animations, toast entry/exit transitions, hover elevation, `[data-micro-press]` tactile compression, and `@media (prefers-reduced-motion: reduce)` fallbacks.
- `src/core/microInteractions.ts` — Framework-agnostic DOM micro-interaction controller using delegated pointer and keyboard listeners (`createMicroInteractionController`) plus `applyAriaBusyState` for `aria-busy` synchronization.
- `src/core/toastManager.ts` — Reactive notification queue supporting `info`, `success`, `warning`, and `error` variants, enter/visible/exit lifecycle states, hover timer pausing, and reduced-motion awareness.
- `src/core/validation.ts` — Strict type-checked input validator (`validateBookInput`, `validateBorrowerName`, `validateSearchQuery`, `normalizeAndValidateIsbn`) with zero implicit coercion on programmatic payloads.
- `src/core/errorLogger.ts` — Non-crashing `DiagnosticLogger` recording ISO timestamps, severity levels, structured error codes, safely serialized context, and `Error` causes—immune to circular objects, `BigInt`, `Symbol`, and throwing property getters.
- `src/core/libraryCatalog.ts` — Defensive catalog service (`LibraryCatalogService`) handling circulation workflows, duplicate ISBN guards, malformed JSON import protection, and resilient `localStorage` persistence.
- `src/components/ErrorBoundary.tsx` — React render-boundary wrapper isolating unexpected UI exceptions and logging component stack context without crashing the workspace.
- `tests/` — Vitest test suites (`validation.test.ts`, `errorLogger.test.ts`, `libraryCatalog.test.ts`).

---

## Design Notes

### 1. Subtle Loading Transitions & `aria-busy` State Management
- **Geometry-Matched Skeletons**: `CatalogSkeletonGrid` mirrors the exact card dimensions, header/metadata spacing, and action bar height of `BookCard` so transitioning between loading and populated views avoids layout shift.
- **Compositor-Only Shimmer**: Skeleton sweeps animate `transform: translateX(-100% -> 100%)` on a `::after` pseudo-element, avoiding layout recalculations.
- **Screen-Reader Semantics**: `applyAriaBusyState` sets `aria-busy="true"` on the catalog container during refreshes or catalog updates and updates a polite `aria-live="polite"` counter so assistive technologies announce state transitions cleanly.

### 2. Custom Animated Toast Notification Panels
- **Four Semantic Variants**: `info`, `success`, `warning`, and `error` panels pair semantic color accents with explicit text labels (`Info`, `Success`, `Warning`, `Error`), iconography, and optional monospace error codes—never relying on hue alone.
- **Lifecycle Choreography**: Each toast progresses through `data-toast-state="entering"` → `"visible"` → `"exiting"`, using hardware-accelerated `translate3d`, `scale`, and `opacity` transitions.
- **User Control & Reduced Motion**: Hovering pauses the auto-dismiss countdown bar (`animation-play-state: paused`), every panel includes an accessible dismiss button, and `@media (prefers-reduced-motion: reduce)` suppresses slide/scale transitions while keeping instant visibility.

### 3. Modular CSS & JS Micro-Interactions (`data-micro-press`)
- **Decoupled Controller**: `createMicroInteractionController(root)` attaches a single set of delegated `pointerdown`, `pointerup`, `pointerout`, `pointercancel`, `keydown` (`Enter`/`Space`), and `keyup` listeners on the root container.
- **Tactile Feedback**: Interactive controls opt in via the `data-micro-press` attribute. On press, the controller sets `data-micro-pressed="true"`, triggering a crisp `140ms` settling curve (`cubic-bezier(0.16, 1, 0.3, 1)`) to `scale(0.972)`. Disabled elements (`disabled` or `aria-disabled="true"`) are ignored.
- **Hover Elevation**: Catalog cards use `.micro-elevate` for a subtle `-2px` vertical lift and diffused shadow on hover.

### 4. Non-Crashing Error Handling & Structured Diagnostic Logging
- **Defense in Depth**:
  1. All catalog mutations, JSON imports, and `localStorage` reads/writes run inside `try/catch` blocks returning structured `{ ok, code, message }` result objects.
  2. `ErrorBoundary` isolates rendering faults inside scoped sections (`Catalog Directory`, `Add Volume Form`, `Edge-Case Lab`, `Diagnostic Log Viewer`) and provides a one-click recovery control.
- **Zero-Throw `DiagnosticLogger`**:
  - Every entry records `sequence`, ISO `timestamp`, `level`, `code`, `message`, sanitized `context`, and serialized `cause`.
  - `safeSerializeValue` tracks seen objects with a `WeakSet` to break circular references (`[Circular]`), wraps property reads to catch hostile getters (`[GetterError:...]`), converts `BigInt`/`Symbol`/`NaN`/`Infinity` into readable markers, and truncates oversized strings.
  - The live **Diagnostic Event Log** panel displays entries in monospace tabular layout with severity filters and a `Clear Log` action.

### 5. Strict Input Validation & Edge-Case Testing
All external and user inputs are validated before reaching catalog state:
- **Empty & Whitespace Inputs**: `""`, `"   "`, and `"\t\n"` are trimmed and rejected with explicit `VAL_*_EMPTY` codes.
- **Very Large Inputs**: Strings exceeding field limits (e.g., 10,000-character titles or 260KB JSON payloads) are intercepted early with `VAL_*_TOO_LONG` / `IMP_PAYLOAD_TOO_LARGE`. Numeric inputs outside safe domain bounds (`publicationYear` `1450–2030`, `totalCopies` `1–500`, `Number.MAX_SAFE_INTEGER`, negatives) fail with `VAL_*_OUT_OF_RANGE`.
- **Wrong Types**: Passing booleans, arrays, plain objects, `NaN`, `Infinity`, non-integer floats (`2020.5`), `null`, `undefined`, or objects with throwing getters fails with `VAL_*_TYPE`, `VAL_*_NOT_FINITE`, `VAL_*_NON_INTEGER`, or `VAL_HOSTILE_GETTER`—without implicit coercion or uncaught exceptions.
- **Live Edge-Case Lab**: The built-in workbench lets reviewers fire these exact adversarial payloads interactively and inspect both the toast feedback and the resulting diagnostic log entries.
