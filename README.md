# NetGuard

NetGuard is a network intrusion detection dashboard. Upload a network flow CSV and it classifies each record as `BENIGN` or `ATTACK` using a trained XGBoost model, showing class counts, rates, model confidence, and the input features for each row. The analysis can be exported as CSV.

## Run locally

Backend (Python 3.12), from the project root:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Frontend (Node.js 22.12+), in a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open <http://127.0.0.1:5173>.

## CSV input

Upload a UTF-8 CSV with a header row, up to **50,000 records** and **25 MiB**. Column order is flexible, but header names must match the model's feature names (see [features.json](backend/ml/models/features.json)). Rows with missing or infinite values are skipped and reported separately.

## API

- `GET /api/health` reports API availability and model readiness.
- `POST /api/analyze` accepts the CSV in a `multipart/form-data` field named `file` and returns summary statistics and predictions.

Interactive API documentation is at <http://127.0.0.1:8000/docs>.
