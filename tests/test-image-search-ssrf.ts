import assert from "assert";
import { assertSafeRemoteImageUrl } from "../src/lib/security/uploads";

async function run() {
  await assert.rejects(() => assertSafeRemoteImageUrl("http://example.com/a.jpg"), /HTTPS/);
  await assert.rejects(() => assertSafeRemoteImageUrl("https://localhost/a.jpg"), /Blocked/);
  await assert.rejects(() => assertSafeRemoteImageUrl("https://127.0.0.1/a.jpg"), /Blocked/);
  await assert.rejects(() => assertSafeRemoteImageUrl("https://169.254.169.254/latest"), /Blocked/);
  await assert.rejects(() => assertSafeRemoteImageUrl("https://192.168.1.1/a.jpg"), /Blocked/);
  await assert.rejects(() => assertSafeRemoteImageUrl("https://10.0.0.1/a.jpg"), /Blocked/);
  console.log("PASS: Remote product image SSRF guard blocks internal/non-HTTPS hosts");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
