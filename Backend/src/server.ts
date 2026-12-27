import express, { Request, Response } from 'express';
import cors from 'cors';
import axios from 'axios';
import multer from 'multer';

const app = express();

const PORT = Number(process.env.PORT) || 4000;
const ML_SERVICE_URL =
  process.env.ML_SERVICE_URL || 'http://127.0.0.1:5000';

const ML_TIMEOUT = 120000;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE
  },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype.startsWith('image/')) {
      return callback(new Error('Only image files are allowed.'));
    }

    callback(null, true);
  }
});

// General health check
app.get('/', (_req: Request, res: Response) => {
  res.json({
    name: 'AI Misinformation & Media Authenticity Analyzer',
    status: 'online',
    api: 'Express',
    ml_service: ML_SERVICE_URL
  });
});

// ML service health check
app.get('/api/health', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(
      `${ML_SERVICE_URL}/health`,
      { timeout: 5000 }
    );

    res.json({
      status: 'online',
      backend: 'online',
      ml_service: response.data
    });
  } catch {
    res.status(503).json({
      status: 'degraded',
      backend: 'online',
      ml_service: 'unavailable'
    });
  }
});

// Text analysis
app.post(
  '/api/analyze/text',
  async (req: Request, res: Response) => {
    try {
      const text = req.body?.text;

      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({
          error: 'Please provide text to analyze.'
        });
      }

      if (text.length > 10000) {
        return res.status(400).json({
          error: 'Text must not exceed 10,000 characters.'
        });
      }

      const response = await axios.post(
        `${ML_SERVICE_URL}/predict_text`,
        { text: text.trim() },
        {
          timeout: ML_TIMEOUT,
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      return res.status(response.status).json(response.data);

    } catch (error: unknown) {
      console.error('Text analysis error:', error);

      const axiosError = error as {
  code?: string;
  message?: string;
};

return res.status(
  axiosError.code === 'ECONNABORTED' ? 504 : 503
).json({
  error: 'ML service unavailable.',
  details: axiosError.message || 'An unexpected service error occurred.'
});


      return res.status(500).json({
        error: 'An unexpected error occurred during text analysis.'
      });
    }
  }
);

// Image analysis
app.post(
  '/api/analyze/media',
  upload.single('file'),
  async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: 'Please upload an image.'
        });
      }

      const boundary = `----NodeBoundary${Date.now()}`;

      const safeFilename = req.file.originalname
        .replace(/[^a-zA-Z0-9._-]/g, '_');

      // Construct multipart/form-data for FastAPI.
      const header = Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file"; filename="${safeFilename}"\r\n` +
        `Content-Type: ${req.file.mimetype}\r\n\r\n`
      );

      const footer = Buffer.from(
        `\r\n--${boundary}--\r\n`
      );

      const body = Buffer.concat([
        header,
        req.file.buffer,
        footer
      ]);

      const response = await axios.post(
        `${ML_SERVICE_URL}/predict_deepfake`,
        body,
        {
          timeout: ML_TIMEOUT,

          headers: {
            'Content-Type': `multipart/form-data; boundary=${boundary}`,
            'Content-Length': body.length
          }
        }
      );

      return res.status(response.status).json(response.data);

    } catch (error: unknown) {
      console.error('Image analysis error:', error);

      const axiosError = error as {
  code?: string;
  message?: string;
};

return res.status(
  axiosError.code === 'ECONNABORTED' ? 504 : 503
).json({
  error: 'ML service unavailable.',
  details: axiosError.message || 'An unexpected service error occurred.'
});

      return res.status(500).json({
        error: 'An unexpected error occurred during image analysis.'
      });
    }
  }
);

// Handle upload errors
app.use(
  (error: Error, _req: Request, res: Response, _next: express.NextFunction) => {
    if (error instanceof multer.MulterError) {
      return res.status(400).json({
        error:
          error.code === 'LIMIT_FILE_SIZE'
            ? 'Image size must not exceed 10 MB.'
            : error.message
      });
    }

    if (error.message === 'Only image files are allowed.') {
      return res.status(400).json({
        error: error.message
      });
    }

    console.error('Server error:', error);

    return res.status(500).json({
      error: 'An unexpected server error occurred.'
    });
  }
);

app.listen(PORT, () => {
  console.log('----------------------------------------');
  console.log('AI Misinformation Analyzer API');
  console.log(`Express: http://127.0.0.1:${PORT}`);
  console.log(`ML Service: ${ML_SERVICE_URL}`);
  console.log('----------------------------------------');
});
