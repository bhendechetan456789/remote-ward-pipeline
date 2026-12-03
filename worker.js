
require('dotenv').config()

const sqs = require('./sqs')
const s3 = require('./s3')
const redisClient = require('./redis')

const {
  ReceiveMessageCommand,
  DeleteMessageCommand,
} = require('@aws-sdk/client-sqs')

const {
  GetObjectCommand,
} = require('@aws-sdk/client-s3')

async function processMessages() {
  try {
    const response = await sqs.send(
      new ReceiveMessageCommand({
        QueueUrl: process.env.SQS_QUEUE_URL,
        MaxNumberOfMessages: 1,
        WaitTimeSeconds: 20,
      })
    )

    const messages = response.Messages || []

    if (messages.length === 0) {
      console.log('No messages available')
      return
    }

    const message = messages[0]
    const fileDetails = JSON.parse(message.Body)

    // Download file from S3
    const fileResponse = await s3.send(
      new GetObjectCommand({
        Bucket: fileDetails.bucket,
        Key: fileDetails.key,
      })
    )

    const fileContent = await fileResponse.Body.transformToString()

    console.log('File downloaded successfully!')
    console.log('File content:', fileContent)

    // Count CSV records
    const rows = fileContent.trim().split(/\r?\n/)
    const totalRecords = Math.max(rows.length - 1, 0)

    console.log('Total records:', totalRecords)

    // Prepare processing result
    const processingResult = {
      fileKey: fileDetails.key,
      originalName: fileDetails.originalName,
      totalRecords,
      processedAt: new Date().toISOString(),
    }

    // Save result in Redis for 1 hour
    await redisClient.set(
      `processed:${fileDetails.key}`,
      JSON.stringify(processingResult),
      { EX: 3600 }
    )

    console.log('Processing result saved in Redis!')

    // Delete SQS message after successful processing
    await sqs.send(
      new DeleteMessageCommand({
        QueueUrl: process.env.SQS_QUEUE_URL,
        ReceiptHandle: message.ReceiptHandle,
      })
    )

    console.log('Message deleted from SQS')

  } catch (error) {
    console.error('Worker error:', error)
  }
}

async function startWorker() {
  try {
    await redisClient.connect()

    console.log('Worker connected to Redis!')
    console.log('Background Worker started...')

    while (true) {
      await processMessages()
    }

  } catch (error) {
    console.error('Worker startup error:', error)
  }
}

startWorker()
