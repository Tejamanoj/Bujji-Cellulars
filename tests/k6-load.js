import http from "k6/http";
import { check, sleep } from "k6";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";

export const options = {
  stages: [
    { duration: "1m", target: 10 },
    { duration: "1m", target: 25 },
    { duration: "1m", target: 50 },
    { duration: "10m", target: 100 }, // Sustain 100 concurrent users for 10 min
    { duration: "1m", target: 250 },  // Peak burst test
    { duration: "30s", target: 0 },
  ],
  thresholds: {
    http_req_duration: ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
  },
};

export default function loadTestScenario() {
  const resHome = http.get(`${BASE_URL}/`);
  check(resHome, { "home 200": (r) => r.status === 200 });

  const resCatalog = http.get(`${BASE_URL}/api/products?page=1&limit=12`);
  check(resCatalog, { "catalog 200": (r) => r.status === 200 });

  const resSearch = http.get(`${BASE_URL}/api/products?search=samsung`);
  check(resSearch, { "search 200": (r) => r.status === 200 });

  const resProduct = http.get(`${BASE_URL}/api/products/iphone-16-pro-256gb`);
  check(resProduct, { "product 200": (r) => r.status === 200 });

  sleep(1);
}
