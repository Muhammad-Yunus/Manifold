<div align="center">

# Manifold — Unified Streaming Studio

**Visual multi-port DAG orchestration, typed stream wire validation, real-time schema enforcement, infrastructure connector probes, and granular RBAC for modern data streaming pipelines.**

[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=111827)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Express](https://img.shields.io/badge/Express-4.21-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Drizzle_ORM-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://orm.drizzle.team/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Fluent 2 UI](https://img.shields.io/badge/Design-Fluent_2_Light-6B4CE6?style=flat-square)](https://fluent2.microsoft.design/)
[![Security](https://img.shields.io/badge/Auth-scrypt_%2B_HMAC_%2B_RBAC-16A34A?style=flat-square)](#-system-architecture)

<br />

<img src="./docs/manifold-studio-preview.png" alt="Manifold Unified Streaming Studio Preview" width="100%" />

</div>

---

## Key Capabilities

- **Multi-Port Typed DAG Canvas**: Drag, drop, zoom via mouse scroll wheel, and connect nodes across explicit typed ports (`RAW_EVENTS`, `VALIDATED_RECORDS`, `AGGREGATED_METRICS`, `DLQ_ERRORS`, `CONFIG_STREAM`, `CDC_CHANGELOG`) with live DOM port-pin measurement and cycle/type validation.
- **Real Infrastructure Connector Manager**: Configure and run real connectivity probes (TCP socket checks for **Kafka** & **RabbitMQ**, REST health probes for **Spark** & **Elasticsearch**, and `SELECT 1` TLS handshakes for **PostgreSQL**) with AES-256-GCM secret encryption and SSRF host filtering.
- **SQL & Expression Inspector**: Built-in line-numbered SQL syntax highlighting editor paired with schema contracts, per-node metrics, and cluster targets.
- **Schema Enforcement & DLQ Replay**: Ingest order events through the pipeline DAG, inspect live records and execution logs, quarantine malformed payloads in the Dead Letter Queue, and replay repaired events.
- **Authentication & Granular RBAC**: First-run Super Admin bootstrap (`scrypt` password hashing, HMAC-SHA256 Bearer sessions), custom role creation, 14-permission access matrix, and persistent audit logs backed by PostgreSQL + Drizzle ORM.

---

## Project Structure

```text
manifold-streaming-studio/
├── docs/
│   └── manifold-studio-preview.png     # Studio UI screenshot for repository docs
├── src/
│   ├── components/
│   │   ├── AuthGate.tsx                # First-run Super Admin bootstrap & sign-in gate
│   │   ├── BottomTelemetryDock.tsx     # Live Data Inspector, Event Ingest, Logs, Metrics & DLQ
│   │   ├── ConnectionsAndRbacModal.tsx # Stack Connectors manager, Users, Roles & Audit modal
│   │   ├── LeftRailAndPalette.tsx      # Navigation rail & searchable streaming component palette
│   │   ├── NodeIcon.tsx                # Semantic node & technology icon renderer
│   │   ├── PipelineCanvas.tsx          # Interactive wheel-zoom DAG canvas & typed wire routing
│   │   ├── RightInspectorPanel.tsx     # Node configuration, schema contract & cluster panel
│   │   ├── SqlCodeEditor.tsx           # XSS-safe SQL syntax highlighter & synced editor
│   │   ├── StudioModals.tsx            # Cluster Metrics, Schema Registry & Studio Settings modals
│   │   └── TopHeader.tsx               # Command bar, pipeline state controls & cluster selector
│   ├── data/
│   │   └── initialPipeline.ts          # Default E-Commerce Order Flow DAG & node templates
│   ├── db/
│   │   ├── drizzle.config.ts           # Drizzle Kit migration/push config
│   │   ├── index.ts                    # PostgreSQL Pool & Drizzle ORM client initialization
│   │   ├── repository.ts               # Data access layer, schema auto-bootstrap & fallback store
│   │   └── schema.ts                   # Drizzle PostgreSQL schema (manifold_* isolated tables)
│   ├── server/
│   │   ├── auth.ts                     # scrypt hashing, AES-256-GCM secrets & HMAC Bearer auth
│   │   ├── connectors.ts               # Real Kafka/RMQ/Spark/ES/PG probes with SSRF protection
│   │   └── pipelineEngine.ts           # DAG validator, schema evaluator & DB-backed telemetry
│   ├── services/
│   │   └── apiClient.ts                # Typed frontend REST client with in-memory Bearer token
│   ├── types/
│   │   └── pipeline.ts                 # Shared TypeScript models, typed ports & RBAC permissions
│   ├── App.tsx                         # Main studio state orchestration & workspace shell
│   ├── index.css                       # Tailwind CSS v4 entry & Fluent 2 tokens
│   └── main.tsx                        # React 19 DOM mount
├── server.ts                           # Unified Express API + Vite dev / static prod server
├── index.html                          # HTML entry point & OpenGraph metadata
├── metadata.json                       # Application metadata & capability declarations
├── package.json                        # Scripts & dependencies
├── tsconfig.json                       # TypeScript configuration
├── vite.config.ts                      # Vite build & asset plugin configuration
├── .env.example                        # Environment variable template
└── .gitignore                          # Excludes node_modules, dist, .env*, local/temp assets
```

---

## System Architecture

```mermaid
flowchart LR
  subgraph Client["Browser Client (React 19 + Fluent 2 UI)"]
    AuthUI["AuthGate<br/>(In-Memory Bearer Token)"]
    Canvas["PipelineCanvas<br/>(Typed Multi-Port DAG & Wheel Zoom)"]
    Inspector["RightInspector & SqlCodeEditor<br/>(Syntax Highlighting & Schema)"]
    Dock["BottomTelemetryDock<br/>(Ingest, Logs, Metrics & DLQ)"]
    AdminModal["Connections & RBAC Modal"]
  end

  subgraph Server["Express Full-Stack Server (server.ts :3000)"]
    AuthMW["Auth & RBAC Middleware<br/>(scrypt, HMAC-SHA256, 14 Permissions)"]
    Engine["pipelineEngine.ts<br/>(DAG Validation & Schema Routing)"]
    Probes["connectors.ts<br/>(SSRF-Guarded Stack Probes)"]
    Repo["ManifoldRepository<br/>(Drizzle ORM + Auto-DDL)"]
  end

  subgraph Data["Platform Persistence & External Stack"]
    PG[("PostgreSQL<br/>(manifold_* tables)")]
    Kafka["Kafka Brokers<br/>(TCP :9092)"]
    RMQ["RabbitMQ<br/>(AMQP :5672)"]
    Spark["Spark K8s REST<br/>(:6066)"]
    ES["Elasticsearch<br/>(HTTP :9200)"]
    PGSink["PostgreSQL Sink<br/>(SQL :5432)"]
  end

  Client -->|"HTTPS / JSON + Bearer Token"| AuthMW
  AuthMW --> Engine
  AuthMW --> Probes
  AuthMW --> Repo
  Engine --> Repo
  Repo -->|"Drizzle ORM (TLS / Pool)"| PG
  Probes --> Kafka
  Probes --> RMQ
  Probes --> Spark
  Probes --> ES
  Probes --> PGSink
```

### Architecture Layers

1. **Presentation & Interactive DAG Layer (`src/components/`)**:
   - Measures rendered DOM port coordinates with `ResizeObserver` so cubic Bezier interconnects anchor cleanly to multi-port pins at any zoom level (`0.35x`–`1.75x`).
   - Enforces client-side wire compatibility (`validateWireConnection`) before persisting graph mutations to the server.
2. **API Gateway, Auth & RBAC Layer (`server.ts`, `src/server/auth.ts`)**:
   - Serves Vite dev middleware in development and `dist/` static assets in production on a single Express origin (`PORT=3000`).
   - Protects all `/api/*` endpoints with HMAC-SHA256 Bearer verification and `requirePermission(...)` checks across 14 granular permissions (`pipelines:*`, `connections:*`, `dlq:*`, `users:*`, `roles:*`, `audit:read`).
   - Encrypts external connector credentials with AES-256-GCM before persisting them and never returns raw secrets to the browser.
3. **Pipeline Engine & Stack Probes (`src/server/pipelineEngine.ts`, `src/server/connectors.ts`)**:
   - Validates DAG topology (acyclic check, typed wire matching, node readiness) on Dry Run and before Cluster Deployment.
   - Executes real network probes against configured Kafka, RabbitMQ, Spark, Elasticsearch, and PostgreSQL targets while blocking loopback, RFC1918 private networks, and cloud metadata IPs.
4. **Database & Repository Layer (`src/db/`)**:
   - Uses Drizzle ORM against isolated `manifold_*` tables (`manifold_roles`, `manifold_users`, `manifold_pipelines`, `manifold_stack_connections`, `manifold_stream_records`, `manifold_dlq_messages`, `manifold_execution_logs`, `manifold_audit_events`) so it safely coexists in shared PostgreSQL databases.
   - Automatically provisions missing tables and seeds initial roles/topology on startup, with a `.manifold-data/` JSON store fallback when `DB_HOST` is unconfigured.

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript 7, Tailwind CSS v4 | Component UI, Fluent 2 light design system, responsive studio workspace |
| **Icons & Motion** | `lucide-react`, `motion` | Technical iconography and subtle UI transitions |
| **Backend** | Node.js, Express 4, `tsx`, Zod | REST API server, request schema validation, unified SPA/API hosting |
| **Database & ORM** | PostgreSQL (`pg`), Drizzle ORM, `drizzle-kit` | Relational platform storage, migrations, parameterized queries |
| **Security** | Node `crypto` (`scrypt`, `AES-256-GCM`, `HMAC-SHA256`) | Password hashing, secret encryption at rest, stateless Bearer tokens |
| **Build Tooling** | Vite 8, `@vitejs/plugin-react`, `@tailwindcss/vite` | Fast ESM bundling and production static asset pipeline |

---

## How to Build

### 1. Prerequisites

- **Node.js** `>= 20.x`
- **PostgreSQL** `>= 15` (local instance, Docker, Supabase, or Cloud SQL)

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your PostgreSQL and security settings:

```bash
cp .env.example .env
```

```env
# PostgreSQL Platform Database (Drizzle ORM)
DB_HOST=127.0.0.1
DB_PORT=5432
DB_USER=manifold_admin
DB_PASSWORD=your_strong_db_password
DB_NAME=manifold_studio
DB_SSL=false
# Optional: set to "true" if connecting with strict CA verification on managed poolers
DB_SSL_REJECT_UNAUTHORIZED=false

# Optional: one-time passcode required to claim the first Super Admin account
ADMIN_BOOTSTRAP_PASSCODE=

# Recommended in production: 32+ char secret for HMAC sessions & AES-256-GCM key derivation
AUTH_SESSION_SECRET=replace-with-32-plus-char-random-secret
```

### 3. Install Dependencies & Initialize Database

```bash
npm install

# Optional: push Drizzle schema explicitly (the server also auto-creates manifold_* tables on startup)
npm run db:push
```

### 4. Verify & Run

```bash
# Typecheck TypeScript across frontend and backend
npm run lint

# Start full-stack dev server (Express API + Vite middleware on port 3000)
npm run dev

# Build optimized frontend bundle to dist/
npm run build
```

---

## How to Deploy

### Option A: Single-Service Node.js / Cloud Run Deployment

Manifold runs as a unified full-stack process (`server.ts`) that serves `/api/*` endpoints and the compiled Vite SPA from `dist/` on port `3000`.

1. **Build the production frontend bundle**:
   ```bash
   npm ci
   npm run build
   ```
2. **Set production environment secrets** on your host (Cloud Run, Fly.io, Railway, ECS, or VM):
   - `NODE_ENV=production`
   - `PORT=3000`
   - `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL=true`
   - `AUTH_SESSION_SECRET` (strong random 32+ character string so sessions and encrypted connector secrets survive restarts)
   - `ADMIN_BOOTSTRAP_PASSCODE` (recommended before exposing a public URL for first-run Super Admin registration)
3. **Start the server**:
   ```bash
   npm start
   ```

### Option B: Containerized Deployment (Dockerfile Example)

```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/src ./src
EXPOSE 3000
CMD ["npm", "start"]
```

### First-Run Post-Deploy Checklist

1. Open `/api/health` and verify `dbStatus.engine` reports `"postgresql"` and `"connected": true`.
2. Open the app UI and complete the **First-Run Super Admin** setup (entering `ADMIN_BOOTSTRAP_PASSCODE` if configured).
3. Navigate to **Connections** in the top bar to bind your Kafka, RabbitMQ, Spark, Elasticsearch, and PostgreSQL endpoints and run live connectivity probes.
4. Navigate to **RBAC** to provision operator/auditor accounts with least-privilege roles.
