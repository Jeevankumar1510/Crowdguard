# CrowdGuard Frontend

This is the Next.js dashboard for the CrowdGuard AI backend.

## Local development

1. Install dependencies:

```powershell
npm ci
```

2. Start the backend on `http://localhost:8000`.

3. Start the dashboard:

```powershell
npm run dev
```

Open `http://localhost:3000` and sign in with the administrator account created by the backend authentication CLI.

## API configuration

Set `NEXT_PUBLIC_API_BASE_URL` in the project `.env` file when the backend is not available at `http://localhost:8000`.

```dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

The dashboard sends browser credentials to the backend with `credentials: "include"`. In production, the frontend and API should share the same origin through HTTPS or a reverse proxy so the HttpOnly authentication cookie is accepted.

## Validation

```powershell
npm run lint
npm run build
```

## Docker

The project root Compose configuration builds and serves the dashboard on the configured frontend port:

```powershell
Set-Location ..
docker compose up --build -d
```
