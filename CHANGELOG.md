# Changelog

All notable changes to this project are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-11

### Added

- Per-provider collapse toggle on every `MenuGroup` heading in the composer model
  menu; folding a group leaves its heading line only.
- Fold state persisted per provider id in `localStorage`
  (`dsh-model-menu-collapse:folded`), surviving menu reopen, React re-render, and
  restart.
- A non-empty search query expands every group so matches cannot hide inside a
  fold; clearing it restores the user's folds.
- A keyboard highlight landing inside a folded group expands that group, keeping
  Enter unambiguous.
- `MutationObserver` reconciliation so an injected toggle survives `MenuGroup`
  re-rendering, gated by a relevance filter that ignores unrelated body mutations
  (streaming assistant text).
- Behaviour test suite on a dependency-free minimal DOM shim.

[0.1.0]: https://github.com/nf102/dsh-model-menu-collapse/releases/tag/v0.1.0
