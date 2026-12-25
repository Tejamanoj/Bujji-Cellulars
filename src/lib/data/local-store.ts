import fs from "fs/promises";
import path from "path";
import { HttpError } from "@/lib/api-helpers";
import {
  createInitialLocalStore,
  type LocalStoreDatabase,
} from "@/lib/data/initial-seed-data";

const STORE_FILE_PATH = path.join(process.cwd(), ".data", "store.json");

const globalForLocalStore = globalThis as unknown as {
  localStoreWriteQueue?: Promise<void>;
};

function assertLocalStoreAllowed() {
  if (process.env.NODE_ENV === "production") {
    console.error("[db] Blocked local filesystem store fallback in production.");
    throw new HttpError(
      "Service is temporarily unavailable. Please try again in a moment.",
      503
    );
  }
}

export async function readLocalStore(): Promise<LocalStoreDatabase> {
  assertLocalStoreAllowed();
  try {
    const raw = await fs.readFile(STORE_FILE_PATH, "utf-8");
    return JSON.parse(raw) as LocalStoreDatabase;
  } catch {
    const initial = createInitialLocalStore();
    await fs.mkdir(path.dirname(STORE_FILE_PATH), { recursive: true });
    await fs.writeFile(STORE_FILE_PATH, JSON.stringify(initial, null, 2), "utf-8");
    return initial;
  }
}

export async function mutateLocalStore<T>(
  mutator: (db: LocalStoreDatabase) => Promise<T> | T
): Promise<T> {
  assertLocalStoreAllowed();
  const prev = globalForLocalStore.localStoreWriteQueue ?? Promise.resolve();
  let resolveNext!: () => void;
  const next = new Promise<void>((res) => {
    resolveNext = res;
  });
  globalForLocalStore.localStoreWriteQueue = prev.then(() => next);

  await prev;
  try {
    const db = await readLocalStore();
    const result = await mutator(db);
    await fs.mkdir(path.dirname(STORE_FILE_PATH), { recursive: true });
    await fs.writeFile(STORE_FILE_PATH, JSON.stringify(db, null, 2), "utf-8");
    return result;
  } finally {
    resolveNext();
  }
}
