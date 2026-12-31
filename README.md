# CrowdGuard AI

CrowdGuard AI is a local-first crowd-safety operations platform. Its dashboard and operational APIs support video intake, crowd analytics, incident review, policy retrieval, and response planning. Model output is explicitly marked as synthetic or model-backed; this project does not ship trained weights or claim live camera coverage.

## Current capabilities

- FastAPI API and Next.js dashboard.
- Signed, expiring JWT sessions in `HttpOnly`, `SameSite=Strict` cookies; salted PBKDF2 password hashes; protected API routes.
- Persistent audit records for HTTP requests and denied authentication, plus an admin audit-log endpoint.
- SQLAlchemy persistence, Alembic migration history, PostgreSQL production configuration, and SQLite local development.
- Persistent video job records with a Redis-backed queue and separate processing workers.
- SQL-persisted knowledge documents/chunks with Qdrant vector search and local FastEmbed embeddings.
- Optional Ultralytics YOLO person detection with Ultralytics' ByteTrack tracker for uploaded video.
- Optional user-provided fire/smoke and weapon model weights; detections require human review.
- Docker deployment for PostgreSQL, Redis, FastAPI, and Next.js.

The project is not certified for life-safety decisions. No model weights are included; validate any externally obtained model against the intended environment before use.

## Run locally

PowerShell:

```powershell
Copy-Item .env.example .env
Set-Location backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
python -m app.auth_cli
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

In another terminal:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Open `http://localhost:3000` and sign in with the administrator account you created using `python -m app.auth_cli`. Do not use shared or default credentials. Local development uses SQLite unless `DATABASE_URL` is set. Start Redis on `localhost:6379` and Qdrant on `localhost:6333` before launching the API; the knowledge index creates its collection and downloads the configured embedding model on first use. In a third terminal, start the video worker:

```powershell
Set-Location backend
python -m app.worker
```

The API requires authentication by default; health and login are the only unauthenticated API routes.

## Enable model inference

The application does not download vision model weights. Obtain and validate weights for your use case, then install the optional vision dependencies:

```powershell
Set-Location backend
pip install -r requirements-vision.txt
```

Set `YOLO_MODEL_PATH` to a compatible YOLO weights file and optionally set `BYTETRACK_MODEL_NAME` (defaults to `bytetrack.yaml`). The model must provide a `person` class for crowd counts. Optional specialized weights can be configured through `FIRE_SMOKE_MODEL_PATH` and `WEAPON_DETECTOR_MODEL_PATH`; their class names must match the supported labels in the backend. Video processing runs inference only when a configured model is present. `CROWDGUARD_ALLOW_STUB_DETECTION=true` enables clearly marked synthetic development observations and must remain false outside development.

Knowledge retrieval uses the local FastEmbed model configured by `EMBEDDING_MODEL` (default `BAAI/bge-small-en-v1.5`) and Qdrant. The model is fetched the first time it is used; provide network access for that initial download or pre-populate FastEmbed's model cache in restricted environments.

Video upload requests are persisted in the SQL database before being queued in Redis. The API and worker must share the same `DATABASE_URL`, `REDIS_URL`, and uploads directory. Failed queue submissions return HTTP 503 rather than silently processing in the API process.

## Production deployment

1. Copy `.env.example` to `.env`.
2. Set `POSTGRES_PASSWORD` to a URL-safe random value, `JWT_SECRET_KEY` to a random secret of at least 32 characters, and set a unique `ADMIN_USERNAME` and `ADMIN_PASSWORD` (12+ characters). Keep `.env` out of source control.
3. Set `ALLOWED_ORIGINS` and `NEXT_PUBLIC_API_BASE_URL` to the actual browser origins. For cookie authentication, serve the dashboard and API on the same site, typically through a TLS reverse proxy.
4. Put validated model weights in `models/` and set their paths as `/models/<filename>`.
5. Start the stack:

```powershell
docker compose up --build -d
docker compose logs -f backend
```

The backend runs `alembic upgrade head` before starting. Production disables schema auto-creation and requires PostgreSQL, a strong JWT key, authentication, and a bootstrapped administrator. Database and model-weight volumes are persistent; database ports are bound to loopback. Configure TLS termination, backups, monitoring, and firewall rules in the hosting environment before exposing the service publicly.

## Migrations

Create a new migration after updating SQLAlchemy models:

```powershell
Set-Location backend
alembic revision --autogenerate -m "describe the schema change"
```

Review generated migration code before applying it. Apply with `alembic upgrade head`; revert one migration with `alembic downgrade -1` only after reviewing its data-loss impact.

## Security and operations notes

- Passwords are never stored in plaintext; the login response does not return the JWT to browser JavaScript.
- The production cookie is Secure, HttpOnly, SameSite Strict, and expires with the access token.
- `GET /api/v1/security/audit-log` requires authentication. Audit records must be treated as operational records and included in backup/retention policy.
- Configure model access and thresholds only with validated weights. Detector readiness means weights are configured, not that a live camera is being monitored.
- Redis is isolated to the Compose network and uses AOF persistence. Use a hardened Redis deployment if it is exposed beyond this single-host stack.
- Qdrant data is stored in a persistent volume. Knowledge documents and chunks are also persisted in SQL; the vector index is rebuilt from SQL on backend startup.
- Dashboards are computed from recorded incidents, camera inventory/telemetry, dispatch actions, audit events, and video jobs. Unsupported inputs (such as live camera streams, staffing rosters, communications channels, and drills) are shown as unavailable until configured; the app no longer seeds example incidents/cameras or synthetic operational board values.
- Register camera inventory with `POST /api/v1/cameras`, then update measured status, occupancy, and health using `PUT /api/v1/cameras/{camera_id}/telemetry`. These endpoints accept operator/integration-reported data; they do not connect a live stream.
- Replace development defaults, use HTTPS, use unique secrets, and test restore procedures before production use.

## Tests and checks

```powershell
Set-Location backend
python -m pytest -q
Set-Location ..\frontend
npm run build
```
