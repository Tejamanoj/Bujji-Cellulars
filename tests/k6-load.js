import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";

const BASE_URL = (__ENV.BASE_URL || "").trim().replace(/\/$/, "");
const ALLOW_PROD = __ENV.ALLOW_PROD === "true";
const BYPASS_SECRET = (__ENV.BYPASS_SECRET || "").trim();

const REQUEST_PARAMS = BYPASS_SECRET
  ? {
      headers: {
        "x-vercel-protection-bypass": BYPASS_SECRET,
      },
    }
  : undefined;

if (
  !BASE_URL ||
  BASE_URL.includes("YOUR-") ||
  BASE_URL.includes("example.com")
) {
  throw new Error(
    "Provide a real staging URL via -e BASE_URL=https://your-staging-preview.vercel.app"
  );
}

if (
  BASE_URL === "https://bujji-cellulars.vercel.app" &&
  !ALLOW_PROD
) {
  throw new Error(
    "Refusing to run sustained load test against production URL. Use an isolated staging Preview URL (or set ALLOW_PROD=true intentionally)."
  );
}

const homeTrend = new Trend("home_duration", true);
const catalogTrend = new Trend("catalog_duration", true);
const searchTrend = new Trend("search_duration", true);
const productTrend = new Trend("product_duration", true);

export const options = {
  stages: [
    { duration: "1m", target: 50 },   // Ramp to 50 VUs
    { duration: "1m", target: 100 },  // Ramp to 100 VUs
    { duration: "10m", target: 100 }, // Sustain EXACTLY 100 VUs for 10 full minutes
    { duration: "1m", target: 0 },    // Ramp down cleanly
  ],
  thresholds: {
    http_req_duration: ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
  },
};

export default function loadTestScenario() {
  const resHome = http.get(`${BASE_URL}/`, REQUEST_PARAMS);
  homeTrend.add(resHome.timings.duration);
  check(resHome, { "home 200": (r) => r.status === 200 });

  const resCatalog = http.get(`${BASE_URL}/api/products?page=1&limit=12`, REQUEST_PARAMS);
  catalogTrend.add(resCatalog.timings.duration);
  check(resCatalog, { "catalog 200": (r) => r.status === 200 });

  const resSearch = http.get(`${BASE_URL}/api/products?search=samsung`, REQUEST_PARAMS);
  searchTrend.add(resSearch.timings.duration);
  check(resSearch, { "search 200": (r) => r.status === 200 });

  const resProduct = http.get(`${BASE_URL}/api/products/iphone-16-pro-256gb`, REQUEST_PARAMS);
  productTrend.add(resProduct.timings.duration);
  check(resProduct, { "product 200": (r) => r.status === 200 });

  sleep(1);
}
