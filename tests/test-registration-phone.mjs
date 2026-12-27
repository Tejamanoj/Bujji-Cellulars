import { createRequire } from "node:module";
import assert from "node:assert/strict";
const req = createRequire(import.meta.url);
const { registerSchema } = req("../src/lib/validations/schemas.ts");
const input = { name: "Test User", email: "test@example.invalid", password: "example-pass", phone: "9876543210" };
for (const phone of ["9876543210", "+91 98765-43210", "09876543210", "919876543210"]) {
  assert.equal(registerSchema.parse({ ...input, phone }).phone, input.phone);
}
for (const phone of ["1234567890", "98765abc10", "123", "98765432100"]) {
  assert.equal(registerSchema.safeParse({ ...input, phone }).success, false);
}
const rows = [];
let locks = 0;
const tx = {
  user: {
    findUnique: ({where}) => rows.find(row => row.email === where.email),
    create: ({data}) => { rows.push(data); return {...data, id:"test", role:{name:"CUSTOMER"}}; },
  },
  role: { upsert: () => ({id:"customer"}) },
  $executeRaw(sql, number) {
    assert.match(sql.join(""), /pg_advisory_xact_lock/);
    assert.equal(number, input.phone);
    locks++;
  },
  $queryRaw(sql, ...numbers) {
    assert.match(sql.join(""), /regexp_replace/);
    return [{taken:rows.some(row => numbers.includes(row.phone.replace(/\D/g, "")))}];
  },
};
const filename = req.resolve("../src/lib/db.ts");
req.cache[filename] = {filename, loaded:true, exports:{
  isDatabaseAvailable: async () => true,
  prisma: { $transaction: fn => fn(tx) },
}};
const { registerCustomer } = req("../src/lib/data/store-service.ts");
await registerCustomer({...input, phone:"+91 98765 43210"});
assert.equal(rows[0].phone, input.phone);
rows[0].phone = "+91 98765-43210";
await assert.rejects(registerCustomer({...input,email:"other@example.invalid"}), /mobile number is already registered/);
await assert.rejects(registerCustomer(input), /email already exists/);
assert.equal(rows.length, 1);
assert.equal(locks, 2);
console.log("Registration format and duplicate checks passed (mock database).");
