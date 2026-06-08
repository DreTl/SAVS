import os

from dotenv import load_dotenv

load_dotenv()

from app import create_app, prepare_database

app = create_app()

if __name__ == "__main__":
    prepare_database(app)
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=True)
