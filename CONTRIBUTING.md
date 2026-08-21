# Contributing to VERALA

VERALA welcomes contributions that strengthen its offline-first architecture, accessibility, test coverage, documentation, and clinical-content governance. Every contribution must preserve the prototype’s safety boundary: **do not represent unvalidated content as clinical guidance and do not introduce real patient data.**

## Development expectations

Create focused changes that preserve the separation between the local decision engine, local persistence, interface, and future cloud integration boundary. Include or update tests for rule logic and persistence behaviour when modifying those areas. Run `pnpm test`, `pnpm check`, and `pnpm build` before submitting a pull request.

## Clinical-content changes

Clinical rules require a separate, qualified governance workflow. A contribution that changes a clinical rule must include its source, jurisdiction or country context, effective date, version, clinical reviewer information, and a clear implementation rationale. No contributor should add an antibiotic, dose, duration, referral threshold, or diagnostic recommendation without documented approval by appropriately qualified clinical governance.

## Data and privacy

Use synthetic cases only. Do not commit patient identifiers, screenshots containing patient data, access tokens, secret configuration, or exported local databases. Future privacy, security, consent, retention, and jurisdictional requirements must be assessed before any production use.

## Pull-request checklist

| Check | Required expectation |
| --- | --- |
| Scope | The change remains within the stated release scope. |
| Safety | UI and documentation retain the decision-support and placeholder-rule boundary. |
| Tests | Relevant automated tests pass; new behaviour is covered. |
| Accessibility | Keyboard reachability and visible focus treatment are preserved. |
| Documentation | README, architecture, testing, and changelog notes are updated where applicable. |
