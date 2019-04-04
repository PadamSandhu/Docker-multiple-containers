# Multi-Container Fibonacci Pipeline

Nginx listening on 3050 proxies requests to a React front end, Express back end, Postgres and Redis. A separate Node process listens for jobs on a Redis pub-sub channel. When a user requests a Fibonacci number, an entry is made in Redis recording that number as pending, if not already present, before queuing the job. This prevents re-queuing and overwriting results if, for example, the worker is very quick to respond, or multiple identical requests are received.

## Quick Start

```bash
cp .env.example .env
npm install
npm test
docker-compose up --build
```

## Scripts

| Script | Command |
| --- | --- |
| `npm test` | `mocha "test/**/*.test.js" --exit` |

## Environment

```ini
PORT=5000
FIB_MAX_INDEX=40
REDIS_HOST=redis
REDIS_PORT=6379
PGUSER=postgres
PGHOST=postgres
PGDATABASE=fibvalues
PGPASSWORD=postgres_local_dev
PGPORT=5432
DOCKER_NAMESPACE=example
AWS_REGION=us-east-2
EB_APP_NAME=multi-docker
EB_ENV_NAME=MultiDocker-env
EB_BUCKET_NAME=elasticbeanstalk-artifacts-bucket
```

## License

MIT
