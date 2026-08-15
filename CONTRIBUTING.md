# Contributing to Orion

Thank you for considering a contribution to Orion — The Hunter. Every spear thrown in the direction of a better codebase is welcome.

## How to contribute

1. **Fork** the repository and create a feature branch (`git checkout -b feature/my-hunt`).
2. **Write your code.** New features belong in a new module under `orion/handlers/` following the pattern of existing modules (a named `composer`, `modName`, and `helpText`).
3. **Add tests** for new behavior under `tests/` (see below).
4. **Typecheck and test locally** before opening a pull request:
   ```bash
   npm run typecheck
   npm test
   ```
5. **Open a pull request** against `main` and describe what your change does and why.

## Commands for commands

Every command handler module should export:

```ts
export const composer = new Composer<Context>();
export const modName = "My Module";
export const helpText = "...";
```

and be registered in `orion/handlers/router.ts` (both `loadHelpModules` and `registerHandlers`). Handlers for new commands are admin-gated via `requireGroupAdmin`/`fetchAndCacheAdmins` from `orion/utils/permissions.ts`; global actions for owners/devs use `requireDev`.

## Style

- TypeScript only, with strict type checking. `npm run typecheck` must pass with zero errors.
- Follow the file layout: handlers in `orion/handlers/`, shared logic in `orion/utils/`, persistence in `orion/database/`.
- Keep handler files focused; extract helpers into `orion/utils/` when logic is reused.
- HTML is the default parse mode — build help text and user-facing strings with HTML tags, escaping user input with `escapeHtml`.

## Tests

Tests live in `tests/` and run with Vitest:

```bash
npm test
```

Unit tests for pure utilities (parsers, time extraction, helpers) are strongly encouraged. Handler tests should use grammY's `Bot` test helpers with mocked API methods — keep the DB layer behind mocks (`orion/database/engine.ts` is not initialized in the test environment).

## Code of conduct

Be respectful. Orion moderates chats, but its contributors moderate themselves. Harassment, toxicity, or bad faith will not be tolerated.

## Questions?

Open an issue on GitHub, or ask in the support chat linked from the README.
