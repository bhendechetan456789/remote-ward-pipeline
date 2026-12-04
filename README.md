# Scalable Data Processing Pipeline

A scalable asynchronous file processing pipeline built using Node.js, Express.js, AWS S3, AWS SQS, Docker, Kubernetes, and Redis.

## Project Overview

This project accepts CSV and JSON file uploads through an Express.js API. Files are stored in Amazon S3, and their metadata is sent to Amazon SQS for asynchronous processing by a background worker.

The worker retrieves files from S3, performs basic record counting, and stores processing results in Redis for quick access.

## Technology Stack

- Node.js
- Express.js
- AWS S3
- AWS SQS
- Redis
- Docker
- Kubernetes (Minikube)
- Multer
- Git and GitHub

## Architecture

1. Client uploads a file through the Express API.
2. API validates the file and uploads it to Amazon S3.
3. File metadata is sent to Amazon SQS.
4. Background worker receives the SQS message.
5. Worker downloads and processes the file.
6. Processing results are stored in Redis.
7. Client retrieves results through the API.

## Features

- CSV and JSON file upload validation
- Maximum upload size of 5 MB
- Amazon S3 file storage
- Asynchronous processing using Amazon SQS
- Background worker
- Docker containerization
- Kubernetes deployment using Minikube
- Redis result caching with a one-hour expiry
- Redis-based API rate limiting (100 requests per 15 minutes)

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | API health check |
| POST | `/api/upload` | Upload a file |
| GET | `/api/results/:fileKey` | Retrieve processing results |

### Upload API

`POST /api/upload`

Use multipart/form-data with the field name `file`.

Supported file types: CSV and JSON.

Maximum file size: 5 MB.

### Results API

`GET /api/results/:fileKey`

Returns the processing result stored in Redis.

## Project Setup

Clone the repository:

```bash
git clone https://github.com/bhendechetan456789/remote-ward-pipeline.git
cd remote-ward-pipeline
```

Install dependencies:

```bash
npm install
```

Create a `.env` file with your AWS and Redis configuration:

```env
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=your_aws_region
S3_BUCKET_NAME=your_bucket_name
SQS_QUEUE_URL=your_queue_url
REDIS_URL=redis://127.0.0.1:6379
```

Start the API:

```bash
node server.js
```

Start the worker separately:

```bash
node worker.js
```

## Docker

Build the worker image:

```bash
docker build -t remoteward-worker .
```

Run the worker:

```bash
docker run --env-file .env --name remoteward-worker remoteward-worker
```

## Kubernetes

Start Minikube:

```bash
minikube start --driver=docker
```

Deploy Redis:

```bash
kubectl apply -f redis-deployment.yaml
kubectl apply -f redis-service.yaml
```

Deploy the worker:

```bash
kubectl apply -f worker-deployment.yaml
```

Check running pods:

```bash
kubectl get pods
```

## GitHub Repository

https://github.com/bhendechetan456789/remote-ward-pipeline

## Project Status

Core pipeline implementation and Redis caching and rate-limiting tests completed.