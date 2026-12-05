import os
import sqlite3
from pathlib import Path

from dotenv import load_dotenv

root = Path(__file__).resolve().parent.parent
load_dotenv(root / ".env")
url = os.getenv("DATABASE_URL", "")
print("DATABASE_URL =", url)

path = url.split(":///", 1)[-1]
db = (root / path).resolve()
print("File DB:", db, "| tồn tại:", db.exists())
if db.exists():
    con = sqlite3.connect(db)
    tables = [r[0] for r in con.execute("select name from sqlite_master where type='table'")]
    print(len(tables), "bảng:", tables[:8], "...")