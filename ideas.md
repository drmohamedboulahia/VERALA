# VERALA — Design Direction

## Three directions considered

| Theme Name | Very Brief Intro | Probability |
| --- | --- | --- |
| Field Ledger | A warm, field-tested clinical workspace that prioritizes traceability, legibility, and calm progression over decorative polish. | 0.07 |
| Signal Shelf | A crisp information-management environment built around clear status surfaces, restrained color, and compact evidence cues. | 0.04 |
| Quiet Triage | A soft, human-centred interface using generous breathing room and grounded materials to reduce cognitive load in time-constrained consultations. | 0.08 |

## Chosen approach: Field Ledger

### Design Movement

**Field Ledger** draws on clinical field manuals, well-designed public-health reports, and editorial data visualisation. It treats a consultation as a documented sequence of evidence rather than a glossy consumer workflow.

### Core Principles

1. **Traceability before decoration.** Every recommendation carries a visible source, rule version, and clinical-safety boundary.
2. **One consequential action at a time.** The consultation flow is staged and readable, with persistent context but no competing calls to action.
3. **Calm urgency.** High-risk findings receive prominent, unambiguous treatment without turning the entire interface into an alarm surface.
4. **Made for constrained settings.** The product remains useful at modest screen sizes and in unreliable-network conditions, with lightweight visual treatment and strong contrast.

### Color Philosophy

The base is an **aged-paper neutral** rather than stark white: it reduces glare and makes the product feel like a dependable clinical tool. Deep evergreen signals clinical steadiness and serves as VERALA’s anchor. A restrained burnt amber marks reviewable states and warm red is reserved exclusively for red flags. Blue-grey appears only in secondary metadata and offline evidence.

### Layout Paradigm

The desktop workspace is a **ledger with a margin**: a persistent narrow left rail identifies the section, while a wider reading column carries the current clinical task. A right-side evidence margin preserves the rule source, status, and patient context. The landing page uses an asymmetrical two-column editorial composition rather than a centralised marketing hero. On mobile, the side rails collapse into a concise contextual strip above the task.

### Signature Elements

1. A **vertical pathway ledger** that marks completed, current, and pending consultation stages.
2. A **rule provenance strip** using fine dividers, dates, and version chips rather than generic badges.
3. A subtle **topographic field-line texture** in large background planes, representing local, resilient decision making without visual clutter.

### Interaction Philosophy

Interactions make state legible. Selecting a syndrome immediately reframes the next task; saving produces a clear local-record confirmation; simulated offline mode is always visible rather than hidden. Hover and focus treatments are restrained and high contrast. Keyboard actions remain immediate.

### Animation

Motion is limited to short, functional transitions. New workflow steps fade and lift by 4px over 180–220ms with a strong ease-out. The ledger’s current-step marker changes color and opacity but does not travel theatrically. Red-flag content appears with a single 160ms opacity transition. All non-essential motion is removed under reduced-motion preferences.

### Typography System

**Fraunces** is reserved for high-value editorial headings and recommendation titles, giving the product a sober research character. **DM Sans** handles clinical questions, controls, tables, and metadata for excellent small-size legibility. Headings use a compact, asymmetric scale; body text stays at 15–16px with generous line height; metadata is deliberately smaller but never below 12px.

### Brand Essence

**VERALA is the locally resilient clinical decision-support workspace for primary-care teams who need transparent guidance without dependable connectivity.**

Personality: **grounded, accountable, calm**.

### Brand Voice

Headlines are plainspoken and operational; calls to action name the next clinical task; microcopy explains status without false reassurance. Avoid generic welcomes and unqualified diagnostic language.

Example lines:

> “Start a documented clinical assessment.”

> “Recommendation support only — confirm with your clinical judgment and local protocol.”

### Wordmark & Logo

The mark is a **three-part seed-and-signal symbol**: a small central clinical cross held within three offset leaf-like arcs, suggesting care, local context, and a decision path. It appears in evergreen against paper-neutral surfaces and contains no text. The wordmark pairs a compact Fraunces “VERALA” with a carefully spaced DM Sans descriptor.

### Signature Brand Color

**Verdant Ledger — #1F5C4C.** A deep, low-saturation evergreen used for the application’s primary actions, active pathway state, and core identity.

## Safety and clinical-content boundary

VERALA is a **clinical decision-support prototype, not an autonomous diagnostic system**. The included pathway logic is deliberately marked as synthetic / placeholder content and must be replaced or approved by qualified clinical governance before any clinical use. The engine supports provenance, rule versioning, and red-flag escalation presentation; it does not validate clinical recommendations.

## Style Decisions

- Authenticated workspace headlines are operational and task-facing, naming the clinical task, system state, or safety boundary rather than greeting the user.
- Every authenticated view carries a visible local-ledger provenance strip with a rule version, synthetic-content boundary, and local engine state.
- The topographic field-line motif continues subtly across product background planes to preserve the Field Ledger identity after sign-in.

## Architecture decisions

| Concern | Initial v0.1.0 decision | Rationale |
| --- | --- | --- |
| Application shell | React, TypeScript, Vite, Tailwind CSS | Matches the requested lightweight frontend stack. |
| Offline persistence | Browser IndexedDB through a small repository wrapper | Keeps consultations, preferences, and rules available after the initial load. |
| Rules | Local, typed JSON modules with versioned metadata | Preserves auditability and leaves validated content replaceable. |
| Authentication | Prototype clinician profile selector only | Avoids cloud dependency and collects no real patient identifiers. |
| Firebase | Explicit integration boundary and environment example only | Protects the local engine from cloud outages while preparing future integration. |
| Service worker | Minimal application manifest and offline-aware runtime state | Makes the offline intent visible; a production PWA caching strategy should be validated separately. |
| Clinical content | Synthetic examples marked clearly in the UI and documentation | Prevents unvalidated rules from being presented as clinical guidance. |
