# VERALA Workspace Rules

- Pure Engine: Keep the deterministic rule engine and IndexedDB records free of translated strings, network calls, and LLM dependencies. Store canonical IDs/codes only.
- True Offline: Bundle all locales and fonts locally via static imports. Never add CDN links.
- Clinical Governance: Preserve all synthetic-data, prototype-scope, and clinical-validation disclaimers. Never invent dosages, prescriptions, or clinical accuracy claims.
- Arabic RTL: Use Tailwind logical classes (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `border-s`) instead of directional ones (`ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `border-l`). Wrap technical IDs (`SYN-...`, versions) in `dir="ltr"`. Sync Radix UI with `@radix-ui/react-direction`'s `DirectionProvider`.
- Visual System: Preserve the editorial serif display typography (LTR), dark navy + muted teal palette, and minimalist layout.
- Package Manager & Verification: Always use `pnpm` (never `npm`). The React frontend lives in `client/`. After every task, run TypeScript checks, Vitest tests, and a production build before finishing.
