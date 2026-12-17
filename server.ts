import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { POEM_SEGMENTS, SegmentTiming, VoiceOption } from './src/data/poem.ts';
import { masterNarrationWav } from './server/wavUtils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_VOICES: ReadonlySet<VoiceOption> = new Set(['Charon', 'Fenrir']);

// Audio TTS requires apiVersion: "v1beta" (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface CachedPerformance {
  wavBuffer: Buffer;
  durationSec: number;
  estimatedWpm: number;
  voice: VoiceOption;
  segmentTimings: SegmentTiming[];
  createdAt: number;
}

const performanceCache = new Map<VoiceOption, CachedPerformance>();
const inflightRequests = new Map<VoiceOption, Promise<CachedPerformance>>();

function buildTtsInputBlocks() {
  return POEM_SEGMENTS.map((segment) => ({
    type: 'text' as const,
    text: segment.lines.join('\n'),
    annotations: [
      {
        type: 'speech_metadata' as const,
        style: segment.deliveryStyle,
      },
    ],
  }));
}

async function synthesizeWithRetry(voice: VoiceOption): Promise<Buffer> {
  const inputBlocks = buildTtsInputBlocks();
  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-tts',
        input: inputBlocks,
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-GB',
              voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('The speech model completed without returning audio bytes.');
      }

      return Buffer.from(audio.data, 'base64');
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Do not retry auth / invalid key errors
      if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(msg)) {
        break;
      }
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 900 * attempt));
      }
    }
  }

  throw lastError;
}

async function getOrCreatePerformance(
  voice: VoiceOption,
  forceRefresh: boolean,
): Promise<{ perf: CachedPerformance; cached: boolean }> {
  if (!forceRefresh) {
    const existing = performanceCache.get(voice);
    if (existing) {
      return { perf: existing, cached: true };
    }
  }

  const inflight = !forceRefresh ? inflightRequests.get(voice) : undefined;
  if (inflight) {
    const perf = await inflight;
    return { perf, cached: false };
  }

  const promise = (async () => {
    const rawWav = await synthesizeWithRetry(voice);
    const mastered = masterNarrationWav(rawWav);
    const record: CachedPerformance = {
      wavBuffer: mastered.wavBuffer,
      durationSec: mastered.durationSec,
      estimatedWpm: mastered.estimatedWpm,
      voice,
      segmentTimings: mastered.segmentTimings,
      createdAt: Date.now(),
    };
    performanceCache.set(voice, record);
    return record;
  })();

  inflightRequests.set(voice, promise);
  try {
    const perf = await promise;
    return { perf, cached: false };
  } finally {
    inflightRequests.delete(voice);
  }
}

function formatApiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : 'Unable to generate spoken-word performance.';
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(rawMessage)) {
    return {
      status: 403,
      message: 'The Gemini API key was rejected. Please verify your API key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(rawMessage)) {
    return {
      status: 429,
      message: 'Audio generation rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: rawMessage,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.post('/api/narration', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured in the server environment.',
        });
      }

      const requestedVoice = typeof req.body?.voice === 'string' ? req.body.voice : 'Charon';
      const voice: VoiceOption = ALLOWED_VOICES.has(requestedVoice as VoiceOption)
        ? (requestedVoice as VoiceOption)
        : 'Charon';
      const forceRefresh = Boolean(req.body?.forceRefresh);

      const { perf, cached } = await getOrCreatePerformance(voice, forceRefresh);

      return res.json({
        audioUrl: `/api/narration/audio?voice=${encodeURIComponent(voice)}&t=${perf.createdAt}`,
        mimeType: 'audio/wav',
        durationSec: perf.durationSec,
        estimatedWpm: perf.estimatedWpm,
        voice: perf.voice,
        segmentTimings: perf.segmentTimings,
        cached,
      });
    } catch (err) {
      console.error('Narration generation failed:', err);
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  app.get('/api/narration/audio', (req, res) => {
    const requestedVoice = typeof req.query.voice === 'string' ? req.query.voice : 'Charon';
    const voice: VoiceOption = ALLOWED_VOICES.has(requestedVoice as VoiceOption)
      ? (requestedVoice as VoiceOption)
      : 'Charon';

    const cached = performanceCache.get(voice);
    if (!cached) {
      return res.status(404).json({ error: 'No narration audio generated yet for this voice.' });
    }

    const isDownload = req.query.download === '1';
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', cached.wavBuffer.length);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    if (isDownload) {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="ode-to-the-artificial-mind-${voice.toLowerCase()}.wav"`,
      );
    }

    // Support HTTP Range requests so HTML5 audio scrubbing works seamlessly across browsers
    const range = req.headers.range;
    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      if (match) {
        const total = cached.wavBuffer.length;
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        if (start <= end && start < total) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', end - start + 1);
          return res.send(cached.wavBuffer.subarray(start, end + 1));
        }
      }
    }

    return res.send(cached.wavBuffer);
  });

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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
