// Локальная подделка API Vercel Blob: put и delete в формате настоящего SDK, файлы в памяти.
// Приложение обращается к ней через @vercel/blob, адрес задаёт VERCEL_BLOB_API_URL.
import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const store = "e2estore";

export async function startLocalBlob() {
  const token = `vercel_blob_rw_${store}_${randomBytes(18).toString("hex")}`;
  // Ключ — публичный адрес, как его отдаёт настоящее хранилище.
  const files = new Map<string, Buffer>();
  const deleted: string[] = [];
  let mode: "ok" | "forbidden" | "unavailable" = "ok";
  let delay = 0;

  const server = createServer(async (request, response) => {
    const reply = (status: number, body: unknown) => {
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    };
    const fail = (status: number, code: string, message = code) => reply(status, { error: { code, message } });
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      if (request.headers.authorization !== `Bearer ${token}` || mode === "forbidden") return fail(403, "forbidden");
      if (mode === "unavailable") return fail(503, "service_unavailable");

      const url = new URL(request.url!, "http://localhost");
      if (request.method === "PUT" && url.pathname === "/api/blob/") {
        const pathname = url.searchParams.get("pathname");
        const address = `https://${store}.public.blob.vercel-storage.com/${pathname}`;
        const contentType = request.headers["x-content-type"];
        if (!pathname || request.headers["x-vercel-blob-access"] !== "public") return fail(400, "bad_request", "pathname and access");
        if (files.has(address)) return fail(400, "bad_request", "This blob already exists");
        files.set(address, body);
        return reply(200, {
          url: address, downloadUrl: `${address}?download=1`, pathname, contentType,
          contentDisposition: "inline", etag: `"${randomUUID()}"`,
        });
      }
      if (request.method === "POST" && url.pathname === "/api/blob/delete") {
        const { urls } = JSON.parse(body.toString()) as { urls: string[] };
        for (const address of urls) {
          deleted.push(address);
          files.delete(address);
        }
        return reply(200, {});
      }
      fail(404, "not_found");
    } catch (error) {
      fail(400, "bad_request", (error as Error).message);
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    token,
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/blob`,
    files,
    // Все адреса, которые просили удалить.
    deleted,
    // forbidden — отказ сразу, unavailable — сбой сервиса, который SDK повторяет.
    setMode(value: typeof mode) { mode = value; },
    setDelay(milliseconds: number) { delay = milliseconds; },
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

export type LocalBlob = Awaited<ReturnType<typeof startLocalBlob>>;
