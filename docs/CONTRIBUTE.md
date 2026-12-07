# Contribute

## Development setup

1. Install Node.js 22.18+ or 23.6+ and pnpm 12.23.0.
2. Clone the repository and run `pnpm install --frozen-lockfile`.
3. Run `pnpm test`, `pnpm build`, and `pnpm lint`.

Oxlint is the project linter. Update `.oxlintrc.json` when changing lint rules; do not add an ESLint configuration.

## Design guidelines

- Keep collection, persistence, analysis, and rendering separate.
- Prefer a small interface with substantial behavior behind it.
- Add seams where implementations actually vary; avoid speculative abstractions.
- Persist source facts, and make derived results reproducible.
- Keep analysis output JSON-serializable.
- Document assumptions, identity rules, and confidence limits.
- Do not describe a change as a fix unless the analysis has evidence of intent.

## Change workflow

- Add or update behavior tests for the public interface.
- Keep each change focused and expose CLI workflows under the `repocrumbs` command.
- Update the relevant documentation chapter when CLI behavior, data shape, or metric semantics change.
- Run `pnpm test`, `pnpm build`, and `pnpm lint` before submitting.

## Reporting issues

Include the command run, Node.js version, relevant sanitized input/context, expected behavior, and actual behavior. Do not attach credentials, tokens, or private repository data.
