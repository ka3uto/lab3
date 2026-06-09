import logging
import math
from flask import Flask, render_template
from flask_socketio import SocketIO, emit
from cache import MemoryCache

ROWS = 60
COLS = 100
STATS_KEY = "grid_stats"
grid = [[0 for _ in range(COLS)] for _ in range(ROWS)]
cache = MemoryCache()

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("collaborative-grid")
app = Flask(__name__)
app.config["SECRET_KEY"] = "collaborative-grid-lab3"
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")


def active_cells():
    return [{"row": r, "col": c} for r in range(ROWS) for c in range(COLS) if grid[r][c]]


def calculate_stats():
    logger.info("Перерахунок статистики поля")
    total = ROWS * COLS
    active = sum(sum(row) for row in grid)
    inactive = total - active
    entropy = 0.0
    for value in (active, inactive):
        if value:
            probability = value / total
            entropy -= probability * math.log2(probability)
    return {"total": total, "active": active, "inactive": inactive, "fill_percent": round(active / total * 100, 2), "entropy": round(entropy, 4)}


def get_stats():
    return cache.get_or_set(STATS_KEY, calculate_stats)


def refresh_stats():
    return cache.set(STATS_KEY, calculate_stats())


cache.set(STATS_KEY, calculate_stats())


@app.get("/")
def index():
    return render_template("index.html")


@socketio.on("connect")
def handle_connect():
    emit("state_init", {"rows": ROWS, "cols": COLS, "active": active_cells(), "stats": get_stats()})


@socketio.on("toggle_cell")
def handle_toggle_cell(payload):
    row = payload.get("row") if isinstance(payload, dict) else None
    col = payload.get("col") if isinstance(payload, dict) else None
    if not isinstance(row, int) or not isinstance(col, int) or row < 0 or row >= ROWS or col < 0 or col >= COLS:
        emit("server_error", {"message": "Некоректні координати клітинки."})
        return
    grid[row][col] = 0 if grid[row][col] else 1
    stats = refresh_stats()
    emit("cell_updated", {"row": row, "col": col, "state": grid[row][col]}, broadcast=True)
    emit("stats_updated", stats, broadcast=True)



import json
import os
from pathlib import Path
from flask import jsonify, request

try:
    from pywebpush import webpush, WebPushException
except Exception:
    webpush = None
    WebPushException = Exception

SUBSCRIPTIONS_FILE = Path("subscriptions.json")
VAPID_PUBLIC_KEY_FILE = Path("vapid_public_key.txt")
VAPID_PRIVATE_KEY_FILE = Path("private_key.pem")


def load_text_file(path):
    return path.read_text(encoding="utf-8").strip() if path.exists() else ""


app.config["VAPID_PUBLIC_KEY"] = os.getenv("VAPID_PUBLIC_KEY", load_text_file(VAPID_PUBLIC_KEY_FILE))
app.config["VAPID_PRIVATE_KEY"] = os.getenv("VAPID_PRIVATE_KEY", str(VAPID_PRIVATE_KEY_FILE) if VAPID_PRIVATE_KEY_FILE.exists() else "")
app.config["VAPID_CLAIMS"] = {"sub": os.getenv("VAPID_SUBJECT", "mailto:student@example.com")}


def load_subscriptions():
    if not SUBSCRIPTIONS_FILE.exists():
        return []
    return json.loads(SUBSCRIPTIONS_FILE.read_text(encoding="utf-8"))


def save_subscriptions(items):
    SUBSCRIPTIONS_FILE.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")


@app.get("/manifest.webmanifest")
def manifest():
    return app.send_static_file("manifest.webmanifest")


@app.get("/service-worker.js")
def service_worker():
    response = app.send_static_file("service-worker.js")
    response.headers["Cache-Control"] = "no-cache"
    return response


@app.get("/vapid-public-key")
def vapid_public_key():
    return jsonify({"publicKey": app.config["VAPID_PUBLIC_KEY"]})


@app.post("/api/push/subscribe")
def subscribe_push():
    subscription = request.get_json(force=True)
    items = load_subscriptions()
    if subscription not in items:
        items.append(subscription)
        save_subscriptions(items)
    return jsonify({"ok": True, "subscriptions": len(items)})


@app.post("/api/push/startup")
def send_startup_push():
    if not webpush or not app.config["VAPID_PUBLIC_KEY"] or not app.config["VAPID_PRIVATE_KEY"]:
        return jsonify({"ok": False, "message": "VAPID-ключі не налаштовані. PWA-кешування працює."})
    sent = 0
    payload = json.dumps({"title": "Collaborative Grid", "body": "Застосунок запущено та готовий до роботи."}, ensure_ascii=False)
    for subscription in load_subscriptions():
        try:
            webpush(subscription_info=subscription, data=payload, vapid_private_key=app.config["VAPID_PRIVATE_KEY"], vapid_claims=app.config["VAPID_CLAIMS"])
            sent += 1
        except WebPushException as exc:
            logger.warning("Push не доставлено: %s", exc)
    return jsonify({"ok": True, "sent": sent})

if __name__ == "__main__":
    socketio.run(app, host="127.0.0.1", port=5000, debug=True, allow_unsafe_werkzeug=True)

