# Documentation

This documentation follows the chapter structure of [deven-org/documentation-skeleton](https://github.com/deven-org/documentation-skeleton).
The same Markdown pages are synced into the [published RepoCrumbs documentation site](https://jumace.github.io/repocrumbs/) during the site build.

## Chapters

- [Get Started](GET_STARTED.md)
- [Project Background](PROJECT_BACKGROUND.md)
- [Architecture](ARCHITECTURE.md)
- [Glossary](GLOSSARY.md)
- [Future metrics: development workflows and AI](FUTURE-METRICS.md) — quick overview and detailed collection/measurement plan.
- [Testing](TESTING.md)
- [Contributing](CONTRIBUTE.md)
- [Deployment](DEPLOYMENT.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)

The tool's central workflow is:

```text
Git / GitHub → collection → local SQLite dataset → analysis JSON → optional HTML rendering
```

Collect source facts once, then analyze them locally. See [Project Background](PROJECT_BACKGROUND.md) for the motivation and [Architecture](ARCHITECTURE.md) for module responsibilities and limitations.

Generated report files go in the Git-ignored `reports/` directory. The local SQLite dataset is usually kept in the Git-ignored `.repocrumbs/` directory.
