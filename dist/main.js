// src/index.ts
import {
  Connector,
  del,
  upsert
} from "@gety-ai/connector-sdk";

// packages/utils/src/reconcile.ts
function staleIds(known, enumeration) {
  if (!enumeration.complete) {
    return [];
  }
  const stale = [];
  for (const id of known) {
    if (!enumeration.seen.has(id)) {
      stale.push(id);
    }
  }
  return stale;
}

// packages/utils/src/json.ts
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// src/index.ts
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
var WEBKIT_UNIX_OFFSET_MICROS = 11644473600000000n;
var DOC_TYPE_BOOKMARK = "edge:bookmark";
var DOC_TYPE_HISTORY = "edge:history";
var HISTORY_BATCH_SIZE = 500;
function webkitMicrosToRfc3339(micros) {
  if (micros <= 0n) return null;
  const unixMicros = micros - WEBKIT_UNIX_OFFSET_MICROS;
  const ms = Number(unixMicros / 1000n);
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}
function parseWebkitTimestamp(value) {
  if (value == null || value === "") return null;
  try {
    const micros = typeof value === "bigint" ? value : BigInt(String(value).trim());
    return micros > 0n ? micros : null;
  } catch {
    return null;
  }
}
function isWebUrl(url) {
  return /^https?:\/\//i.test(url);
}
function defaultEdgeProfilePath(os) {
  switch (os) {
    case "darwin":
      return "~/Library/Application Support/Microsoft Edge/Default";
    case "windows":
      return "~/AppData/Local/Microsoft/Edge/User Data/Default";
    default:
      return "~/.config/microsoft-edge/Default";
  }
}
function isNotFound(error) {
  return error?.code === "ENOENT" || error instanceof Deno.errors.NotFound;
}
function historyRangeToMaxAgeDays(range) {
  switch (range) {
    case "7d":
      return 7;
    case "30d":
      return 30;
    case "90d":
      return 90;
    case "365d":
      return 365;
    case "all":
      return null;
    default:
      return 90;
  }
}
function historyCutoffWebkitMicros(maxAgeDays, nowMs) {
  if (maxAgeDays == null) return null;
  const cutoffUnixMs = nowMs - maxAgeDays * 864e5;
  const micros = BigInt(Math.floor(cutoffUnixMs)) * 1000n + WEBKIT_UNIX_OFFSET_MICROS;
  return micros > 0n ? micros : 0n;
}
function sha1Hex(value) {
  return createHash("sha1").update(value).digest("hex");
}
function bookmarkDocId(guid) {
  return `edge:bookmark:${guid}`;
}
function historyDocId(url) {
  return `edge:history:${sha1Hex(url)}`;
}
var ROOT_LABELS = {
  bookmark_bar: "Bookmarks bar",
  other: "Other bookmarks",
  synced: "Mobile bookmarks"
};
function flattenBookmarks(bookmarksJson) {
  const out = [];
  const roots = bookmarksJson?.roots;
  if (!isRecord(roots)) {
    throw new Error("Unrecognized Edge Bookmarks format: no roots object.");
  }
  for (const [rootKey, rootNode] of Object.entries(roots)) {
    const label = ROOT_LABELS[rootKey] ?? (isRecord(rootNode) && typeof rootNode.name === "string" ? rootNode.name : rootKey);
    for (const child of folderChildren(rootNode, `roots.${rootKey}`)) {
      walkBookmarkNode(child, [label], out);
    }
  }
  return out;
}
function folderChildren(node, where) {
  if (!isRecord(node) || !Array.isArray(node.children)) {
    throw new Error(
      `Unrecognized Edge Bookmarks format: ${where} is not a folder.`
    );
  }
  return node.children;
}
function walkBookmarkNode(node, trail, out) {
  const where = [...trail, isRecord(node) ? String(node.name ?? "") : ""].join(" / ");
  if (isRecord(node) && node.type === "url" && typeof node.url === "string") {
    const guid = typeof node.guid === "string" && node.guid ? node.guid : node.url;
    if (!guid) {
      throw new Error(
        `Unrecognized Edge Bookmarks format: bookmark without guid or url at ${where}.`
      );
    }
    out.push({
      guid,
      name: typeof node.name === "string" ? node.name : "",
      url: node.url,
      folder: trail.join(" / "),
      dateAdded: parseWebkitTimestamp(node.date_added),
      dateModified: parseWebkitTimestamp(node.date_modified)
    });
    return;
  }
  if (isRecord(node) && node.type === "folder") {
    const name = typeof node.name === "string" ? node.name : "";
    const nextTrail = name ? [...trail, name] : trail;
    for (const child of folderChildren(node, where)) {
      walkBookmarkNode(child, nextTrail, out);
    }
    return;
  }
  throw new Error(
    `Unrecognized Edge Bookmarks format: unknown node at ${where}.`
  );
}
function buildBookmarkDoc(entry) {
  const title = entry.name || entry.url || "Untitled bookmark";
  const createdAt = entry.dateAdded ? webkitMicrosToRfc3339(entry.dateAdded) : null;
  const updatedAt = webkitMicrosToRfc3339(
    entry.dateModified ?? entry.dateAdded ?? 0n
  );
  const lines = [title, ""];
  if (entry.url) lines.push(entry.url, "");
  if (entry.folder) lines.push(`Folder: ${entry.folder}`);
  if (createdAt) lines.push(`Added: ${createdAt}`);
  const content = lines.join("\n");
  const metadata = {};
  if (isWebUrl(entry.url)) metadata.url = entry.url;
  if (entry.folder) metadata.folder = entry.folder;
  if (createdAt) metadata.created_at = createdAt;
  const doc = {
    id: bookmarkDocId(entry.guid),
    title,
    content,
    content_format: "plaintext",
    doc_type: DOC_TYPE_BOOKMARK,
    metadata,
    original_file_size: content.length
  };
  if (updatedAt) doc.doc_updated_at = updatedAt;
  return doc;
}
function buildHistoryDoc(row) {
  const title = row.title.trim() ? row.title.trim() : row.url;
  const lastVisited = webkitMicrosToRfc3339(row.lastVisit);
  const lines = [title, "", row.url, "", `Visits: ${row.visitCount}`];
  if (lastVisited) lines.push(`Last visited: ${lastVisited}`);
  const content = lines.join("\n");
  const metadata = { visit_count: row.visitCount };
  if (isWebUrl(row.url)) metadata.url = row.url;
  const doc = {
    id: historyDocId(row.url),
    title,
    content,
    content_format: "plaintext",
    doc_type: DOC_TYPE_HISTORY,
    metadata,
    original_file_size: content.length
  };
  if (lastVisited) doc.doc_updated_at = lastVisited;
  return doc;
}
function sourceDeletes(previousIds, scan) {
  if (scan == null) return previousIds ?? [];
  return staleIds(previousIds ?? [], scan);
}
var EdgeConnector = class extends Connector {
  async *poll() {
    const profileDir = this.expandHome(
      defaultEdgeProfilePath(Deno.build.os)
    );
    const indexBookmarks = this.config.index_bookmarks !== false;
    const indexHistory = this.config.index_history !== false;
    const range = String(this.config.history_range ?? "90d");
    const skipNonWeb = this.config.history_skip_non_web !== false;
    const prev = this.lastState ?? {};
    let profileFound;
    try {
      profileFound = statSync(profileDir).isDirectory();
    } catch (error) {
      if (!isNotFound(error)) throw error;
      profileFound = false;
    }
    if (!profileFound) {
      throw new Error(
        `Edge profile not found at ${profileDir}. Open Microsoft Edge with its Default profile once, then sync again.`
      );
    }
    let bookmarkScan = null;
    if (indexBookmarks) {
      const updates = [];
      bookmarkScan = { seen: /* @__PURE__ */ new Set(), complete: true };
      for (const entry of readBookmarks(join(profileDir, "Bookmarks"))) {
        const doc = buildBookmarkDoc(entry);
        if (bookmarkScan.seen.has(doc.id)) continue;
        bookmarkScan.seen.add(doc.id);
        updates.push(upsert(doc));
      }
      if (updates.length > 0) yield { updates };
    }
    let historyScan = null;
    if (indexHistory) {
      historyScan = {
        seen: /* @__PURE__ */ new Set(),
        complete: false,
        cursor: parseWebkitTimestamp(prev.history_cursor) ?? 0n
      };
      yield* this.scanHistory(
        join(profileDir, "History"),
        range,
        skipNonWeb,
        prev,
        historyScan
      );
    }
    if (this.signal.aborted || historyScan?.complete === false) return;
    const deletes = [
      ...sourceDeletes(prev.bookmark_ids, bookmarkScan),
      ...sourceDeletes(prev.history_ids, historyScan)
    ].map((id) => del(id));
    const state = {
      history_cursor: historyScan && historyScan.cursor > 0n ? historyScan.cursor.toString() : void 0,
      history_ids: historyScan ? [...historyScan.seen] : [],
      bookmark_ids: bookmarkScan ? [...bookmarkScan.seen] : []
    };
    yield { updates: deletes, state };
  }
  /**
   * Upserts in-range history rows that are new since the cursor or not yet
   * indexed, and records every in-range id in `scan.seen`. Sets
   * `scan.complete` only after every row was read.
   */
  async *scanHistory(historyPath, range, skipNonWeb, prev, scan) {
    const cutoff = historyCutoffWebkitMicros(
      historyRangeToMaxAgeDays(range),
      Date.now()
    );
    const prevCursor = parseWebkitTimestamp(prev.history_cursor);
    const indexed = new Set(prev.history_ids ?? []);
    const tmpRoot = mkdtempSync(join(tmpdir(), "gety-edge-"));
    const tmpDb = join(tmpRoot, "History");
    try {
      try {
        copyFileSync(historyPath, tmpDb);
      } catch (error) {
        if (!isNotFound(error)) throw error;
        throw new Error(`Edge History database not found at ${historyPath}.`);
      }
      for (const ext of ["-journal", "-wal", "-shm"]) {
        try {
          copyFileSync(historyPath + ext, tmpDb + ext);
        } catch (error) {
          if (!isNotFound(error)) throw error;
        }
      }
      const visibleVisit = [
        "v.url = urls.id",
        "(v.transition & 0x20000000) != 0",
        "(v.transition & 255) NOT IN (3, 4, 10)"
      ];
      const conditions = [
        "last_visit_time > 0",
        "(visit_count > 0 OR typed_count > 0)"
      ];
      const params = [];
      if (cutoff != null) {
        conditions.push("last_visit_time >= ?");
        visibleVisit.push("v.visit_time >= ?");
        params.push(cutoff, cutoff);
      }
      conditions.push(
        `EXISTS (SELECT 1 FROM visits v WHERE ${visibleVisit.join(" AND ")})`
      );
      const sql = `SELECT url, title, visit_count, last_visit_time FROM urls WHERE ${conditions.join(" AND ")} ORDER BY last_visit_time ASC`;
      const db = new DatabaseSync(tmpDb, { readOnly: false });
      try {
        const stmt = db.prepare(sql);
        stmt.setReadBigInts(true);
        let updates = [];
        for (const raw of stmt.iterate(...params)) {
          if (this.signal.aborted) return;
          const r = raw;
          const url = typeof r.url === "string" ? r.url : "";
          if (!url) continue;
          if (skipNonWeb && !isWebUrl(url)) continue;
          const lastVisit = r.last_visit_time;
          const doc = buildHistoryDoc({
            url,
            title: typeof r.title === "string" ? r.title : "",
            visitCount: Number(r.visit_count ?? 0),
            lastVisit
          });
          scan.seen.add(doc.id);
          if (lastVisit > scan.cursor) scan.cursor = lastVisit;
          if (prevCursor == null || lastVisit >= prevCursor || !indexed.has(doc.id)) {
            updates.push(upsert(doc));
            if (updates.length >= HISTORY_BATCH_SIZE) {
              yield { updates };
              updates = [];
            }
          }
        }
        if (updates.length > 0) yield { updates };
        scan.complete = true;
      } finally {
        db.close();
      }
    } finally {
      rmSync(tmpRoot, { recursive: true, force: true });
    }
  }
};
function readBookmarks(path) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if (isNotFound(error)) return [];
    throw error;
  }
  return flattenBookmarks(JSON.parse(text));
}
export {
  bookmarkDocId,
  buildBookmarkDoc,
  buildHistoryDoc,
  EdgeConnector as default,
  defaultEdgeProfilePath,
  flattenBookmarks,
  historyCutoffWebkitMicros,
  historyDocId,
  historyRangeToMaxAgeDays,
  isWebUrl,
  parseWebkitTimestamp,
  sha1Hex,
  webkitMicrosToRfc3339
};
//# sourceMappingURL=main.js.map
