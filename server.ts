import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '25mb' }));

function getClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  const headers = { 'User-Agent': 'aistudio-build' };
  return {
    ai: new GoogleGenAI({ apiKey, httpOptions: { headers } }),
    imageBetaAi: new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { timeout: 300_000, headers },
    }),
    mediaBetaAi: new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { timeout: 300_000, headers },
    }),
  };
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/PERMISSION_DENIED|403|API_KEY_INVALID/i.test(raw)) {
    return {
      status: 403,
      message:
        'Check or select a valid API key in Settings > Secrets to use this feature.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message:
        'This model requires a billing-enabled API key or higher quota. Update your key in Settings > Secrets.',
    };
  }
  return { status: 500, message: raw || 'Upstream Gemini API error.' };
}

// Low-latency responses using gemini-3.5-flash-lite
app.post('/api/gemini/quick', async (req: Request, res: Response) => {
  const clients = getClients();
  if (!clients) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured. Add one in Settings > Secrets.',
    });
    return;
  }

  const prompt =
    typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }
  if (prompt.length > 4000) {
    res.status(400).json({ error: 'Prompt exceeds maximum length.' });
    return;
  }

  try {
    const interaction = await clients.ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      system_instruction:
        'You are a concise real-time graphics and motion research assistant. Answer clearly in 2-5 short sentences.',
      store: false,
    });
    res.json({ text: interaction.output_text ?? '' });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// High thinking depth using gemini-4-carbon (no max_output_tokens)
app.post('/api/gemini/think', async (req: Request, res: Response) => {
  const clients = getClients();
  if (!clients) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured. Select a billing-enabled key in Settings > Secrets.',
    });
    return;
  }

  const prompt =
    typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }
  if (prompt.length > 8000) {
    res.status(400).json({ error: 'Prompt exceeds maximum length.' });
    return;
  }

  try {
    const interaction = await clients.ai.interactions.create({
      model: 'gemini-4-carbon',
      input: prompt,
      system_instruction:
        'You are a senior graphics engineer specializing in GPU simulations, signed distance fields, and fluid solvers.',
      generation_config: {
        thinking_level: 'high',
      },
      store: false,
    });
    res.json({ text: interaction.output_text ?? '' });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// High-quality image generation using gemini-nano-banana-3 (1K / 2K / 4K)
app.post('/api/gemini/image', async (req: Request, res: Response) => {
  const clients = getClients();
  if (!clients) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured. Select a billing-enabled key in Settings > Secrets.',
    });
    return;
  }

  const prompt =
    typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  const requestedSize = req.body?.imageSize;
  const imageSize =
    requestedSize === '2K' || requestedSize === '4K' ? requestedSize : '1K';

  if (!prompt) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }

  try {
    const interaction = await clients.ai.interactions.create({
      model: 'gemini-nano-banana-3',
      input: prompt,
      response_format: {
        type: 'image',
        aspect_ratio: '16:9',
        image_size: imageSize,
      },
      store: false,
    });
    const img = interaction.output_image;
    if (!img?.data) {
      res.status(502).json({ error: 'No image output returned by model.' });
      return;
    }
    const mimeType = img.mime_type || 'image/png';
    res.json({ imageUrl: `data:${mimeType};base64,${img.data}` });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Editable layered SVG generation using gemini-nano-banana-3 on v1beta
app.post('/api/gemini/svg-layers', async (req: Request, res: Response) => {
  const clients = getClients();
  if (!clients) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured. Select a billing-enabled key in Settings > Secrets.',
    });
    return;
  }

  const prompt =
    typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }

  try {
    const interaction = await clients.imageBetaAi.interactions.create({
      model: 'gemini-nano-banana-3',
      input: prompt,
      generation_config: {
        image_config: { task: 'svg_layering' },
        thinking_level: 'medium',
      },
      store: false,
    });

    let svgMarkup: string | null = null;
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (
            block.type === 'image' &&
            block.mime_type === 'image/svg+xml' &&
            block.data
          ) {
            svgMarkup = Buffer.from(block.data, 'base64').toString('utf-8');
          }
        }
      }
    }

    if (!svgMarkup) {
      res.status(502).json({ error: 'No layered SVG returned by model.' });
      return;
    }
    res.json({ svg: svgMarkup });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Image-to-video animation using gemini-omni-1.2-flash on v1beta
app.post('/api/gemini/video', async (req: Request, res: Response) => {
  const clients = getClients();
  if (!clients) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured. Select a billing-enabled key in Settings > Secrets.',
    });
    return;
  }

  const prompt =
    typeof req.body?.prompt === 'string'
      ? req.body.prompt.trim()
      : 'Subtle cinematic drift with ambient lighting.';
  const aspectRatio = req.body?.aspectRatio === '9:16' ? '9:16' : '16:9';
  const imageBase64 =
    typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
  const mimeType =
    req.body?.mimeType === 'image/png' ||
    req.body?.mimeType === 'image/jpeg' ||
    req.body?.mimeType === 'image/webp'
      ? req.body.mimeType
      : null;

  if (!imageBase64 || !mimeType) {
    res.status(400).json({ error: 'A valid PNG, JPEG, or WebP photo is required.' });
    return;
  }

  try {
    const interaction = await clients.mediaBetaAi.interactions.create(
      {
        model: 'gemini-omni-1.2-flash',
        input: [
          { type: 'image', mime_type: mimeType, data: imageBase64 },
          { type: 'text', text: prompt },
        ],
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: aspectRatio,
          duration: '6s',
          resolution: '720p',
        },
      },
      { timeout: 300_000 },
    );

    const videoPart = interaction.output_video;
    let videoBuffer: Buffer;
    if (videoPart?.data) {
      videoBuffer = Buffer.from(videoPart.data, 'base64');
    } else if (videoPart?.uri) {
      const parsedUri = new URL(videoPart.uri);
      if (
        parsedUri.protocol !== 'https:' ||
        parsedUri.hostname !== 'generativelanguage.googleapis.com'
      ) {
        res.status(502).json({ error: 'Unexpected video output host.' });
        return;
      }
      const upstream = await fetch(parsedUri, {
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
      });
      if (!upstream.ok) {
        res
          .status(502)
          .json({ error: `Video download failed: HTTP ${upstream.status}` });
        return;
      }
      videoBuffer = Buffer.from(await upstream.arrayBuffer());
    } else {
      res.status(502).json({
        error: `No video output returned (${interaction.status ?? 'unknown'}).`,
      });
      return;
    }

    res.setHeader('Content-Type', videoPart?.mime_type || 'video/mp4');
    res.send(videoBuffer);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

const port = Number(process.env.PORT) || 3000;

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Particle Flow server listening on http://localhost:${port}`);
  });
}

startServer();
