# NetGuard

NetGuard is an offline, CSV-based network intrusion detection dashboard. It classifies each uploaded flow as `BENIGN` or `ATTACK` using the trained XGBoost model. The dashboard shows class counts and rates, model confidence, and the input features for each row. Export downloads the complete analysis as CSV.

## Run locally

Use Python 3.12 and Node.js 22.12+ (or 20.19+ with Node 20). Run the backend from the `NetGuard/` directory:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In a second terminal, from `NetGuard/`:

```bash
cd frontend
npm ci
npm run dev
```

Open <http://127.0.0.1:5173>. The dev server proxies `/api` to `http://127.0.0.1:8000` and reloads on change. To check the production build, use `npm run build` followed by `npm run preview -- --host 127.0.0.1`; Preview serves the compiled frontend and proxies `/api` the same way. If the default ports are occupied, choose another backend port and pass its URL to Vite (for example, `NETGUARD_BACKEND_URL=http://127.0.0.1:8017 npm run dev -- --port 5187`).

Run `npm run build` from `frontend/` to type-check and build `frontend/dist/`. Serve that build with `/api` forwarded to FastAPI, or set `VITE_API_BASE_URL` to the API origin at build time. For a separate API origin, set `NETGUARD_CORS_ORIGINS` on the backend to a comma-separated list of permitted frontend origins. The defaults are `http://localhost:5173` and `http://127.0.0.1:5173`.

## Deploy (Vercel + Render)

The repository ships `render.yaml` for the API and `frontend/vercel.json` for the dashboard.

### 1. API on Render

1. Push the project to GitHub, then in Render choose **New → Blueprint** and select the repository.
2. Render reads `render.yaml` and creates the `netguard-api` web service (free plan, health check on `/api/health`).
3. When asked for `NETGUARD_CORS_ORIGINS`, enter your Vercel URL (you can start with a placeholder and update it after step 2 below). Use the exact origin, comma-separated for several, with no trailing slash.
4. Confirm `https://<service>.onrender.com/api/health` reports `"status":"ok"`.

### 2. Frontend on Vercel

1. In Vercel choose **Add New → Project** and import the same repository.
2. Set **Root Directory** to `frontend`; Vercel detects Vite and uses `vercel.json`.
3. Add the environment variable `VITE_API_BASE_URL=https://<service>.onrender.com`.
4. Deploy, then put the production URL back into Render's `NETGUARD_CORS_ORIGINS` and restart the API.

Free Render services sleep after about 15 minutes of inactivity and take roughly a minute to wake, so open the API URL once shortly before the assessment. During a 30,000-row analysis the API used about 410 MB of memory; Render's free instance has 512 MB, so run one analysis at a time.

## Model artifacts and CSV input

The supplied artifacts are installed in `backend/ml/models/`:

- `xgboost_model.json`: trained XGBoost classifier
- `scaler.joblib`: fitted `StandardScaler`
- `features.json`: ordered input feature names
- `labels.json`: classifier ID to verdict mapping

Restart the backend after replacing artifacts. Use only trusted artifacts; loading Joblib files can execute code.

Upload a comma-delimited UTF-8 file with a header row and up to **50,000 data records** and **25 MiB**. Leading and trailing whitespace in headers is ignored. After trimming, header names must be unique and match [features.json](backend/ml/models/features.json). For example, `Fwd Header Length` and `Fwd Header Length.1` are distinct columns. CSV column order is flexible. Extra columns, including `Label`, are excluded from model inputs.

Following the training notebook, rows with missing, NaN, or infinite values in required features are skipped. Other non-numeric values are validation errors. The dashboard and API report the number of skipped rows separately, and predictions and exports preserve source data row numbers. Valid data is reordered and passed through the saved scaler’s `transform()` before inference. Confidence is reported on a 0–1 scale in the API and export. Summary rates are based on analyzed rows, and no evaluation metrics are computed from `Label`.

## REST API

- `GET /api/health` reports API availability, model readiness, and any missing artifact filenames.
- `POST /api/analyze` accepts the CSV in a `multipart/form-data` field named `file`. It returns the filename, ordered feature names, summary statistics, and predictions with one-based data record numbers and feature values in that order. Analysis runs in batches off the async request loop. Uploads and temporary result data are discarded after the response.

```bash
curl http://127.0.0.1:8000/api/health
curl -F 'file=@network-flows.csv' http://127.0.0.1:8000/api/analyze
```

Interactive API documentation is at <http://127.0.0.1:8000/docs>.
