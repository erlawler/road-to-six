import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("..", import.meta.url));

test("snapshot builder requires an explicit source validation date", () => {
  const result = spawnSync(process.execPath, ["scripts/build-nfl-snapshot.mjs"], {
    cwd: root,
    encoding: "utf8",
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /--as-of=YYYY-MM-DD/);
});
