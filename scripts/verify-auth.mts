import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const directory = await fs.mkdtemp(path.join(os.tmpdir(), "galx-auth-"));
process.env.STORE_BACKEND = "file";
process.env.AUTH_DATA_FILE = path.join(directory, "users.json");

try {
  const store = await import("../src/lib/db/user-store");

  const created = await store.createUser(" Test@Example.com ", "password-one", "  Test User  ");
  assert.match(created.id, /^[0-9a-f-]{36}$/);
  assert.equal(created.email, "test@example.com");
  assert.equal(created.name, "Test User");
  assert.equal(created.authVersion, 1);

  assert.equal((await store.verifyCredentials("test@example.com", "password-one"))?.id, created.id);
  assert.equal(await store.verifyCredentials("test@example.com", "wrong-password"), null);
  assert.equal(await store.verifyCredentials("missing@example.com", "password-one"), null);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await store.recordFailedLogin("missing@example.com");
  }
  assert.ok(await store.getLoginLockDelay("missing@example.com") > 0, "unknown emails receive indistinguishable lockouts");

  await assert.rejects(
    store.createUser("test@example.com", "another-password"),
    /ACCOUNT_EXISTS/,
  );

  const updated = await store.updateUserProfile(created.id, {
    email: "renamed@example.com",
    name: "Renamed User",
  });
  assert.equal(updated.id, created.id, "profile updates preserve the ownership id");
  assert.equal((await store.getUserByEmail("renamed@example.com"))?.name, "Renamed User");

  await store.changeUserPassword(created.id, "password-two");
  assert.equal(await store.verifyCredentials("renamed@example.com", "password-one"), null);
  assert.equal((await store.verifyCredentials("renamed@example.com", "password-two"))?.authVersion, 2);

  for (let attempt = 0; attempt < 10; attempt += 1) {
    await store.recordFailedLogin("renamed@example.com");
  }
  assert.ok(await store.getLoginLockDelay("renamed@example.com") > 0);
  await store.recordSuccessfulLogin(created.id);
  assert.equal(await store.getLoginLockDelay("renamed@example.com"), 0);

  await store.deleteUser(created.id);
  assert.equal(await store.getUserById(created.id), null);

  process.stdout.write("auth verification passed\n");
} finally {
  await fs.rm(directory, { recursive: true, force: true });
}
