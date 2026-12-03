
require('dotenv').config()

const express = require('express')
const multer = require('multer')

const s3 = require('./s3')
const sqs = require('./sqs')
const redisClient = require('./redis')

const rateLimit = require('express-rate-limit')
const { RedisStore } = require('rate-limit-redis')

const { PutObjectCommand } = require('@aws-sdk/client-s3')
const { SendMessageCommand } = require('@aws-sdk/client-sqs')

const app = express()
const PORT = 3000

// Multer configuration
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['text/csv', 'application/json']

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new Error('Only CSV and JSON files are allowed'))
    }
  },
})

// Home API
app.get('/', (req, res) => {
  res.send('RemoteWard Pipeline API is running!')
})

// Start server after connecting Redis
async function startServer() {
  try {
    await redisClient.connect()
    console.log('Connected to Redis successfully!')

    // Redis-based rate limiter
    const apiLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 100,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      store: new RedisStore({
        sendCommand: (...args) => redisClient.sendCommand(args),
        prefix: 'rate-limit:',
      }),
      message: {
        success: false,
        message: 'Too many requests. Please try again later.',
      },
    })

    // Apply rate limiter BEFORE API routes
    app.use('/api', apiLimiter)

    // Get processed result from Redis
    app.get('/api/results/:fileKey', async (req, res, next) => {
      try {
        const result = await redisClient.get(
          `processed:${req.params.fileKey}`
        )

        if (!result) {
          return res.status(404).json({
            success: false,
            message: 'Processing result not found',
          })
        }

        res.status(200).json({
          success: true,
          source: 'Redis Cache',
          result: JSON.parse(result),
        })
      } catch (error) {
        next(error)
      }
    })

    // File upload API
    app.post(
      '/api/upload',
      upload.single('file'),
      async (req, res, next) => {
        if (!req.file) {
          return res.status(400).json({
            success: false,
            message: 'Please upload a file',
          })
        }

        try {
          const fileKey = `${Date.now()}-${req.file.originalname}`

          // Upload file to S3
          await s3.send(
            new PutObjectCommand({
              Bucket: process.env.S3_BUCKET_NAME,
              Key: fileKey,
              Body: req.file.buffer,
              ContentType: req.file.mimetype,
            })
          )

          // Send file metadata to SQS
          await sqs.send(
            new SendMessageCommand({
              QueueUrl: process.env.SQS_QUEUE_URL,
              MessageBody: JSON.stringify({
                bucket: process.env.S3_BUCKET_NAME,
                key: fileKey,
                originalName: req.file.originalname,
                contentType: req.file.mimetype,
              }),
            })
          )

          res.status(200).json({
            success: true,
            message: 'File uploaded successfully to S3',
            file: {
              bucket: process.env.S3_BUCKET_NAME,
              key: fileKey,
            },
          })
        } catch (error) {
          next(error)
        }
      }
    )

    // Error handling middleware
    app.use((err, req, res, next) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            success: false,
            message: 'File size should not exceed 5 MB',
          })
        }
      }

      res.status(400).json({
        success: false,
        message: err.message,
      })
    })

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`)
    })

  } catch (error) {
    console.error('Server startup error:', error)
  }
}

startServer()
