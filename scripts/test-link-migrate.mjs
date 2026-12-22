// Une migration interrompue ne laisse rien derrière elle : la suivante repart de zéro au lieu de bloquer les mises en ligne.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

test("une migration qui échoue à mi-chemin peut être relancée", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mml-migrate-"));
  fs.mkdirSync(path.join(dir, "migrations"));
  const file = path.join(dir, "migrations", "0001_x.sql");
  const run = () => spawnSync(process.execPath, [path.resolve("scripts/migrate.mjs")], { cwd: dir, env: { ...process.env, TURSO_DATABASE_URL: `file:${dir}/t.db`, TURSO_AUTH_TOKEN: "" }, encoding: "utf8" });
  const ok = "CREATE TABLE a (id TEXT);\nALTER TABLE a ADD COLUMN b TEXT; -- fin";
  fs.writeFileSync(file, `${ok}\nALTER TABLE absente ADD COLUMN c TEXT;`);
  assert.notEqual(run().status, 0);
  fs.writeFileSync(file, ok);
  const second = run();
  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /0001_x/);
  assert.doesNotMatch(run().stdout, /0001_x/);
  fs.rmSync(dir, { recursive: true });
});
