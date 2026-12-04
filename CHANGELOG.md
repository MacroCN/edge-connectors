# @macro_cn/edge-connectors

## 0.1.3

### Patch Changes

- Add repository links to the README shown on npm (repository, issues, releases,
  changelog) and a Changelog section pointing at the repository's
  `CHANGELOG.md`. No code or indexing behaviour changes.

## 0.1.2

### Patch Changes

- Set the manifest author to `Macro_CN`. No code or indexing behaviour changes.

## 0.1.1

### Patch Changes

- Point the package metadata at the project's own repository: `homepage` →
  `https://github.com/MacroCN/edge-connectors#readme`, `repository` →
  `https://github.com/MacroCN/edge-connectors`, `bugs` → its issue tracker. The
  connector itself is unchanged.

## 0.1.0

### Initial release

- Microsoft Edge connector, forked from `@gety-connectors/chrome`: indexes the
  Edge **Default** profile only — bookmarks from the `Bookmarks` file and
  browsing history from the `History` database.
- Reads the Edge profile directory instead of Chrome's, and uses the
  `edge:bookmark` / `edge:history` document types.
