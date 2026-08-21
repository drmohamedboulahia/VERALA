# Testing VERALA

## Automated coverage

Run the automated suite with:

```bash
pnpm test
```

The suite covers deterministic local evaluation for a completed synthetic pathway, synthetic red-flag detection, placeholder rule version status, local rule initialization, consultation creation, consultation retrieval, and locally stored synchronization status.

| Test group | Behaviour exercised |
| --- | --- |
| Rule evaluation | A completed synthetic assessment produces a versioned placeholder result. |
| Red-flag detection | A structured synthetic safety answer marks the result for escalation review. |
| Rule versioning | Every installed rule identifies itself as a versioned placeholder. |
| Offline storage | Rules initialize in IndexedDB and consultation records can be saved and retrieved. |

## Quality checks

```bash
pnpm check
pnpm build
```

The type check catches TypeScript contract regressions. The production build checks that the browser application bundles successfully.

## Manual verification checklist

| Scenario | Expected prototype behaviour |
| --- | --- |
| First application load | The local database initializes with three synthetic placeholder rules. |
| New consultation | The user can progress through context, syndrome, assessment, and safety review using synthetic inputs only. |
| Escalation case | Marking a synthetic red-flag answer as “Yes” shows a visible escalation status and source-bearing result. |
| Local record | Saving a consultation adds it to history and opens a provenance-bearing recommendation record. |
| Offline surface | The offline status screen reports local rule and storage capability; the simulation changes visible status only. |
| Browser offline state | Core in-memory and locally stored functionality remains available after the application has previously loaded. |

## Out-of-scope validation

The prototype has not validated production PWA cache completeness, all browser storage limits, encrypted-device safeguards, clinical correctness, authentication, cloud synchronization, or field usability. Those activities must be planned before any non-demonstration use.
