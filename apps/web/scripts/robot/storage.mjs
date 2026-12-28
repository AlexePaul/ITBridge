import { createHash } from "node:crypto";
import { createServer } from "node:http";

/**
 * A bucket in memory, as much of S3 as the API uses: put, get, head, delete.
 *
 * Not MinIO: it refuses requests signed on a clock more than fifteen minutes away from its own, and
 * the whole month here is signed in January.
 */
export async function startStorage() {
  const objects = new Map();
  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const key = decodeURIComponent(new URL(request.url, "http://bucket").pathname);
      const isBucket = key.split("/").filter(Boolean).length < 2;
      if (request.method === "PUT") {
        const body = Buffer.concat(chunks);
        objects.set(key, { body, type: request.headers["content-type"] ?? "" });
        response.writeHead(200, { etag: `"${createHash("md5").update(body).digest("hex")}"` });
        return response.end();
      }
      if (request.method === "DELETE") {
        objects.delete(key);
        response.writeHead(204);
        return response.end();
      }
      const found = objects.get(key);
      if (!found && !isBucket) {
        response.writeHead(404, { "content-type": "application/xml" });
        return response.end(
          request.method === "HEAD"
            ? undefined
            : "<Error><Code>NoSuchKey</Code><Message>Not here</Message></Error>"
        );
      }
      response.writeHead(200, {
        "content-type": found?.type || "application/octet-stream",
        "content-length": found?.body.length ?? 0,
      });
      response.end(request.method === "HEAD" ? undefined : found?.body);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    objects,
    stop: () => server.close(),
  };
}
