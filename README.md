# Multi-Container Fibonacci Pipeline

![docker-compose](https://img.shields.io/badge/docker--compose-v3-2496ED?style=flat) ![node](https://img.shields.io/badge/node-12%2B-339933?style=flat)

This uses 5 containers via Docker Compose. Nginx listens on port 3050 and proxies requests from the web browser to the front-end React app, and any requests starting with `/api/` to the back-end Express app. Indices are stored in Postgres. A Node process listens for messages on a Redis channel and calculates the corresponding Fibonacci number.

![Multi-container Nginx, Express API, Redis pub/sub, and Postgres worker topology](docs/architecture.svg)

## Deduplicating jobs with `HSETNX`

The back-end will first attempt to set a `'pending'` key for that index in Redis using `HSETNX`. This prevents multiple jobs being queued if the user clicks quickly, or if there are multiple simultaneous requests for the same index. It also prevents calculating the number again if it has already been calculated. No index greater than `FIB_MAX_INDEX` (`40`) will be accepted, returning 422.

## Running locally & with Compose

To test, copy `.env.example` to `.env` and run the tests using Mocha, or start all containers and access at `http://localhost:3050`:

```bash
cp .env.example .env
npm install
npm test
docker-compose up --build
```
