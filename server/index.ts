import { existsSync, readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { join } from "node:path";
import dotenv from "dotenv";
import express from "express";
import { createServer as createViteServer } from "vite";
import { askOmniGuide } from "./agent.js";
import { loadManualIndex, rootPath, searchManual } from "./knowledge.js";

dotenv.config();

const app = express();
const isProduction = process.env.NODE_ENV === "production";
const requestedPort = Number(process.env.PORT ?? 5173);

app.use(express.json({ limit: "2mb" }));
app.use(express.static(rootPath("public")));

app.get("/api/health", (_req, res) => {
  const index = loadManualIndex();
  res.json({
    ok: true,
    mode: process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY !== "your-api-key-here" ? "agent" : "local-fallback",
    pages: index.pages.length,
    visuals: index.visualAssets.length
  });
});

app.get("/api/examples", (_req, res) => {
  res.json([
    "What's the duty cycle for MIG welding at 200A on 240V?",
    "I'm getting porosity in my flux-cored welds. What should I check?",
    "What polarity setup do I need for TIG welding? Which socket does the ground clamp go in?",
    "Show me how to set wire feed tension.",
    "Which manual image explains bad wire weld bead shapes?"
  ]);
});

app.get("/api/visuals", (_req, res) => {
  res.json(loadManualIndex().visualAssets);
});

app.get("/api/search", (req, res) => {
  const q = String(req.query.q ?? "");
  res.json(searchManual(q, 10));
});

app.post("/api/chat", async (req, res) => {
  try {
    const response = await askOmniGuide(req.body);
    res.json(response);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "The assistant hit an unexpected issue while answering. Try again with a narrower question."
    });
  }
});

if (isProduction) {
  const distPath = rootPath("dist", "client");
  app.use(express.static(distPath));
  app.get(/.*/, (_req, res) => {
    const indexFile = join(distPath, "index.html");
    if (existsSync(indexFile)) {
      res.type("html").send(readFileSync(indexFile, "utf8"));
    } else {
      res.status(404).send("Run npm run build before npm run start.");
    }
  });
} else {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: "spa",
    root: rootPath()
  });
  app.use(vite.middlewares);
}

function listenWithFallback(port: number, attemptsLeft = 10): void {
  const server = createHttpServer(app);
  server.once("error", (error: NodeJS.ErrnoException) => {
    if (error.code === "EADDRINUSE" && attemptsLeft > 0) {
      listenWithFallback(port + 1, attemptsLeft - 1);
      return;
    }
    throw error;
  });
  server.listen(port, () => {
    console.log(`OmniGuide is running at http://localhost:${port}`);
  });
}

listenWithFallback(requestedPort);
