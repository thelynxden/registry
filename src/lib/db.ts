import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { refreshPackages } from "./packages.ts";

export interface Queries {
  query<Row = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: Row[] }>;
}
export interface Database extends Queries {
  /** Runs `work` in one transaction: all of it happens, or none. */
  transaction<T>(work: (queries: Queries) => Promise<T>): Promise<T>;
}

const schema = () => readFileSync(join(process.cwd(), "schema.sql"), "utf8");

export async function postgres(url: string): Promise<Database> {
  const { default: pg } = await import("pg");
  // Few connections for each server instance, because a host may start many instances
  const pool = new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000 });
  pool.on("error", error => console.error("an idle database connection failed:", error.message));
  const database: Database = {
    query: (text, values) => pool.query(text, values) as never,
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await work(client as unknown as Queries);
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
  };
  await database.transaction(async q => {
    // Two instances that start together must not both create a table
    await q.query("select pg_advisory_xact_lock(7102026)");
    await q.query(schema());
    await refreshPackages(q);
  });
  return database;
}

/** Postgres inside this process, for development and tests; in memory without a directory. */
export async function local(directory?: string): Promise<Database> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (directory) mkdirSync(directory, { recursive: true });
  const lite = await PGlite.create(directory);
  await lite.exec(schema());
  const database: Database = {
    query: (text, values) => lite.query(text, values) as never,
    transaction: work => lite.transaction(tx => work({ query: (text, values) => tx.query(text, values) as never })) as never,
  };
  await refreshPackages(database);
  return database;
}

// Kept across the reloads of the development server
const shared = globalThis as { lynxDatabase?: Promise<Database> };

export function db(): Promise<Database> {
  shared.lynxDatabase ??= (async () => {
    const url = process.env.DATABASE_URL;
    if (url) return postgres(url);
    if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL is not set");
    return local(process.env.LOCAL_DATABASE ?? ".data/database");
  })();
  // Try again at the next request
  shared.lynxDatabase.catch(() => { shared.lynxDatabase = undefined; });
  return shared.lynxDatabase;
}
