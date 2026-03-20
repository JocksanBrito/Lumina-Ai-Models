import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import OpenAI from "openai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // OpenAI Client (Lazy Initialization)
  let openai: OpenAI | null = null;
  const getOpenAI = () => {
    if (!openai) {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        throw new Error("OPENAI_API_KEY is not set in environment variables.");
      }
      openai = new OpenAI({ apiKey });
    }
    return openai;
  };

  // API Routes
  app.post("/api/generate-image", async (req, res) => {
    try {
      const { prompt, provider = "gemini" } = req.body;

      if (!prompt) {
        return res.status(400).json({ error: "Prompt is required" });
      }

      if (provider === "openai") {
        const client = getOpenAI();
        const response = await client.images.generate({
          model: "dall-e-3",
          prompt: prompt,
          n: 1,
          size: "1024x1024",
        });

        const imageUrl = response.data[0].url;
        return res.json({ imageUrl });
      }

      // Default to Gemini (handled on client side for now, or we could move it here)
      // For this app, we'll keep Gemini on client and OpenAI on server
      return res.status(400).json({ error: "Invalid provider for server-side generation" });
    } catch (error: any) {
      console.error("Server-side generation error:", error);
      res.status(500).json({ error: error.message || "Internal server error" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
