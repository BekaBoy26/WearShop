// Локальный стенд: PGlite в памяти, говорящий на протоколе Neon HTTP.
// .env.local здесь намеренно не читается.
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../src/db/schema";
import { seed } from "../src/db/seed";
import { upsertAdmin } from "../src/db/admins";

type Query = { query: string; params: (string | null)[] };

// Драйвер Neon сам разбирает типы, поэтому значения передаются строками в обе стороны.
const raw = new Proxy<Record<number, (value: string) => string>>({}, { get: () => (value: string) => value });

async function run(client: PGlite | Transaction, { query, params }: Query) {
  const result = await client.query<(string | null)[]>(query, params, { rowMode: "array", parsers: raw, serializers: raw });
  return {
    command: query.trim().split(/\s+/)[0].toUpperCase(),
    rowCount: result.fields.length ? result.rows.length : result.affectedRows ?? 0,
    rows: result.rows,
    fields: result.fields,
  };
}

export async function startLocalDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  await seed(db);
  const admin = { email: "owner@example.test", password: randomBytes(18).toString("base64url") };
  await upsertAdmin(db, admin.email, admin.password);

  let requests = 0;
  let offline = false;
  const server = createServer(async (request, response) => {
    const reply = (status: number, body: unknown) => {
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    };
    if (request.method !== "POST" || request.url !== "/sql") return reply(404, { message: "Not found" });
    requests++;
    if (offline) return reply(503, { message: "Database is offline" });
    try {
      if (request.headers["neon-array-mode"] !== "true" || request.headers["neon-raw-text-output"] !== "true") {
        throw new Error("Стенд поддерживает только array mode и raw text");
      }
      request.setEncoding("utf8");
      let text = "";
      for await (const chunk of request) text += chunk;
      const body = JSON.parse(text) as Query | { queries: Query[] };
      reply(200, "queries" in body
        ? { results: await client.transaction(async (tx) => {
          const results = [];
          for (const query of body.queries) results.push(await run(tx, query));
          return results;
        }) }
        : await run(client, body));
    } catch (error) {
      const { message, code } = error as Error & { code?: string };
      reply(400, { message, code });
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    db,
    admin,
    // Адрес заведомо никуда не ведёт: запросы идут только через endpoint.
    databaseUrl: "postgresql://local:local@db.invalid/wearshop",
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}/sql`,
    requests: () => requests,
    setOffline(value: boolean) { offline = value; },
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await client.close();
    },
  };
}

export type LocalDb = Awaited<ReturnType<typeof startLocalDb>>;
