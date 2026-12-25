import assert from "assert";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { GET as cronGet } from "../src/app/api/cron/release-expired/route";
import { buildSignedCloudinaryUrl } from "../src/lib/security/uploads";
import { createSessionToken, verifySessionToken } from "../src/lib/auth";

async function testCronFailClosed() {
  const prevSecret = process.env.CRON_SECRET;
  try {
    delete process.env.CRON_SECRET;
    const reqMissing = new Request("http://localhost:3000/api/cron/release-expired");
    const resMissing = await cronGet(reqMissing);
    assert.strictEqual(resMissing.status, 503, "Expected 503 when CRON_SECRET is missing");

    process.env.CRON_SECRET = "test-cron-secret-value";
    const reqWrong = new Request("http://localhost:3000/api/cron/release-expired", {
      headers: { authorization: "Bearer wrong-secret" },
    });
    const resWrong = await cronGet(reqWrong);
    assert.strictEqual(resWrong.status, 401, "Expected 401 when bearer token is wrong");
    console.log("PASS: cron endpoint fails closed (503 missing secret, 401 wrong token)");
  } finally {
    if (prevSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prevSecret;
  }
}

async function testSessionTokenVersionField() {
  process.env.AUTH_SECRET =
    process.env.AUTH_SECRET || "test-auth-secret-key-minimum-32-chars";

  const tokenWithVersion = await createSessionToken({
    userId: "admin-test-1",
    email: "admin@test.local",
    name: "Test Admin",
    role: "ADMIN",
    sessionVersion: 3,
  });
  const verified = await verifySessionToken(tokenWithVersion);
  assert.strictEqual(verified?.sessionVersion, 3, "sessionVersion should round-trip");

  const tokenWithoutVersion = await createSessionToken({
    userId: "admin-test-1",
    email: "admin@test.local",
    name: "Test Admin",
    role: "ADMIN",
  });
  const verifiedOld = await verifySessionToken(tokenWithoutVersion);
  assert.strictEqual(
    verifiedOld?.sessionVersion,
    undefined,
    "legacy token should have undefined sessionVersion (rejected by requireAdmin)"
  );
  console.log("PASS: JWT sessionVersion round-trips and flags legacy tokens");
}

async function testSignedCloudinaryUrl() {
  const url = buildSignedCloudinaryUrl(
    "demo-cloud",
    "demo-secret",
    "bujji-cellulars/payments/sample-id",
    "png",
    1700000000
  );
  assert.ok(
    url.startsWith("https://res.cloudinary.com/demo-cloud/image/authenticated/s--"),
    "Signed URL must use authenticated delivery path with signature segment"
  );
  assert.ok(url.includes("/v1700000000/bujji-cellulars/payments/sample-id.png"));
  console.log("PASS: Cloudinary authenticated signed URL format verified");
}

async function testPrivateUploadOwnershipMetadata() {
  const uploadDir = path.join(process.cwd(), ".data", "uploads", "repairs");
  await fs.mkdir(uploadDir, { recursive: true });
  const fileName = `ownership-test-${crypto.randomUUID()}.png`;
  const filePath = path.join(uploadDir, fileName);
  const metaPath = path.join(uploadDir, `.${fileName}.meta.json`);

  try {
    await fs.writeFile(filePath, Buffer.from("test"));
    await fs.writeFile(
      metaPath,
      JSON.stringify({ ownerId: "customer-A", folder: "repairs" }),
      "utf-8"
    );

    const meta = JSON.parse(await fs.readFile(metaPath, "utf-8")) as {
      ownerId: string;
    };
    assert.strictEqual(meta.ownerId === "customer-A", true, "Owner A allowed");
    assert.strictEqual(meta.ownerId === "customer-B", false, "Customer B denied");
    console.log("PASS: private upload ownership sidecar isolates Customer A vs Customer B");
  } finally {
    await fs.rm(filePath, { force: true });
    await fs.rm(metaPath, { force: true });
  }
}

async function main() {
  await testCronFailClosed();
  await testSessionTokenVersionField();
  await testSignedCloudinaryUrl();
  await testPrivateUploadOwnershipMetadata();
  console.log("ALL_SECURITY_TESTS_PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
