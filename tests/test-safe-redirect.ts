import assert from "assert";
import { getSafeInternalRedirect } from "../src/lib/security/safe-redirect";

assert.strictEqual(getSafeInternalRedirect("/shop"), "/shop");
assert.strictEqual(getSafeInternalRedirect("/products/iphone-16-pro-256gb"), "/products/iphone-16-pro-256gb");
assert.strictEqual(getSafeInternalRedirect("/checkout"), "/checkout");
assert.strictEqual(getSafeInternalRedirect("https://evil.com"), "/");
assert.strictEqual(getSafeInternalRedirect("//evil.com/phish"), "/");
assert.strictEqual(getSafeInternalRedirect("/\\evil.com"), "/");
assert.strictEqual(getSafeInternalRedirect("javascript:alert(1)"), "/");
assert.strictEqual(getSafeInternalRedirect("/shop\r\nSet-Cookie: bad"), "/");
assert.strictEqual(getSafeInternalRedirect(null, "/shop"), "/shop");
console.log("PASS: Safe internal redirect blocks open-redirect payloads");
