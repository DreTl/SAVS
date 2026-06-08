#!/bin/sh
set -e

echo "Waiting for database..."
until python - <<'PY'
import os
import sys
import time

from sqlalchemy import create_engine, text

url = os.environ.get("DATABASE_URL", "")
if not url.startswith("postgresql"):
    sys.exit(0)

engine = create_engine(url)
for _ in range(30):
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        sys.exit(0)
    except Exception:
        time.sleep(1)
sys.exit(1)
PY
do
  sleep +1
done

echo "Applying database migrations..."
flask db upgrade

if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
  echo "Seeding demo data if needed..."
  flask seed-demo
fi

exec python - <<'PY'
import os
from dotenv import load_dotenv
load_dotenv()
from app import create_app
app = create_app()
app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=False)
PY
