// Server HTTP mandiri PanenSelaras Backend (port default 4000).
// Menangani CORS untuk frontend terpisah, cookie sesi HttpOnly, dan endpoint /api/*.

import http from "http";
import { handleApiRequest } from "./routes";

const PORT = Number(process.env.PORT) || 4000;
const HOST = process.env.HOST || "0.0.0.0";
const ALLOWED_ORIGINS = (process.env.FRONTEND_ORIGIN || "http://localhost:3000,http://127.0.0.1:3000")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

function buildCorsHeaders(originHeader: string | undefined): Record<string, string> {
  if (!originHeader) return {};
  const allowed =
    ALLOWED_ORIGINS.includes("*") || ALLOWED_ORIGINS.includes(originHeader)
      ? originHeader
      : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

const server = http.createServer(async (req, res) => {
  const method = req.method ?? "GET";
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`);
  const corsHeaders = buildCorsHeaders(req.headers.origin);

  if (method === "OPTIONS") {
    res.writeHead(204, corsHeaders);
    res.end();
    return;
  }

  try {
    const result = await handleApiRequest(method, url.pathname, req);
    res.writeHead(result.status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders,
      ...(result.headers ?? {}),
    });
    res.end(JSON.stringify(result.body));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Kesalahan internal server backend.";
    res.writeHead(500, {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders,
    });
    res.end(JSON.stringify({ error: message }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`PanenSelaras Backend API berjalan di http://${HOST}:${PORT}`);
});
