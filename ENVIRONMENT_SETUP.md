# VOLTIX Environment Setup

## 1. Backend Setup
```powershell
cd backend
.\.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python init_db.py
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### Backend Environment Variables (`backend/.env`)
- `ENVIRONMENT`: `development` or `production` (simulation disabled in `production`)
- `DATABASE_URL`: `sqlite:///./voltix.db` (or PostgreSQL URL)
- `CORS_ORIGINS`: Comma-separated frontend origins
- `GATEWAY_TOKEN`: Optional shared `X-Gateway-Token` for hardware gateway
- `DEVICE_OFFLINE_TIMEOUT_SECONDS`: Seconds before `ONLINE` transitions to `OFFLINE` (default `30`)
- `ENABLE_SIMULATION`: Optional override (`true`/`false`)
- `LOG_LEVEL`: `INFO` | `WARNING` | `DEBUG`

## 2. Frontend Setup
```powershell
npm install
copy .env.example .env
npm run dev
```

## 3. Dev-Only Telemetry Simulator
```powershell
cd backend
.\.venv\Scripts\python.exe scripts\simulate_esp32.py --scenario normal --count 20 --interval 1.0
```
