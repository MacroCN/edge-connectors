# @macro_cn/edge-connectors

## 0.1.0

### Initial release

- Microsoft Edge connector, forked from `@gety-connectors/chrome`: indexes the
  Edge **Default** profile only — bookmarks from the `Bookmarks` file and
  browsing history from the `History` database.
- Reads the Edge profile directory instead of Chrome's, and uses the
  `edge:bookmark` / `edge:history` document types.
