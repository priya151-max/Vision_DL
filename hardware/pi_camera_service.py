"""
VisionDL Pi Camera Service v2.0
- Fixes: blurry 400 error (now uses JSON body for blurry path)
- Fixes: SSE user-email mismatch (now sends x-user-email header on all requests)
- New:   /status endpoint for Pi connection badge in the frontend
- New:   auto-retry on transient network errors
- New:   configurable multi-frame best-frame selection
"""

import json
import os
import re
import threading
import time
from collections import OrderedDict
from datetime import datetime
from pathlib import Path

import cv2
import numpy as np
import pytesseract
import requests
from flask import Flask, Response, jsonify
from PIL import Image

try:
    from picamera2 import Picamera2
except Exception:
    Picamera2 = None

try:
    from gpiozero import Button
except Exception:
    Button = None

# ── Configuration (all overridable via environment variables) ──────────────────
BACKEND_UPLOAD_URL = os.getenv("VISIONDL_BACKEND_UPLOAD_URL", "http://127.0.0.1:8080/upload")
USER_EMAIL = os.getenv("VISIONDL_USER_EMAIL", "guest@visiondl.local")
GPIO_PIN = int(os.getenv("VISIONDL_GPIO_PIN", "17"))
CAPTURE_DIR = Path(os.getenv("VISIONDL_CAPTURE_DIR", "captures"))
FRAME_WIDTH = int(os.getenv("VISIONDL_FRAME_WIDTH", "1280"))
FRAME_HEIGHT = int(os.getenv("VISIONDL_FRAME_HEIGHT", "720"))
BLUR_THRESHOLD = float(os.getenv("VISIONDL_BLUR_THRESHOLD", "90"))
STREAM_DELAY = float(os.getenv("VISIONDL_STREAM_DELAY", "0.08"))
NUM_FRAMES = int(os.getenv("VISIONDL_NUM_FRAMES", "3"))     # frames to capture and pick best from
DEBOUNCE_SEC = float(os.getenv("VISIONDL_DEBOUNCE_SEC", "2.0"))
MAX_RETRIES = int(os.getenv("VISIONDL_MAX_RETRIES", "2"))

# ── Flask app + shared state ──────────────────────────────────────────────────
app = Flask(__name__)
camera_lock = threading.Lock()
capture_lock = threading.Lock()
latest_result = {"ok": True, "message": "VisionDL hardware ready", "timestamp": datetime.now().isoformat()}
gpio_button = None
last_button_capture = 0
scan_count = 0
start_time = time.time()

# ── Camera ────────────────────────────────────────────────────────────────────

class Camera:
    def __init__(self):
        self.picam = None
        if Picamera2:
            try:
                self.picam = Picamera2()
                config = self.picam.create_video_configuration(
                    main={"size": (FRAME_WIDTH, FRAME_HEIGHT), "format": "RGB888"},
                    controls={"FrameRate": 12},
                )
                self.picam.configure(config)
                self.picam.start()
                time.sleep(1.5)
                print(f"Picamera2 started at {FRAME_WIDTH}x{FRAME_HEIGHT}")
            except Exception as e:
                print(f"Picamera2 init failed: {e}")
                self.picam = None

    def read(self):
        if self.picam:
            return self.picam.capture_array()
        frame = np.zeros((FRAME_HEIGHT, FRAME_WIDTH, 3), dtype=np.uint8)
        cv2.putText(frame, "Picamera2 unavailable", (34, 220), cv2.FONT_HERSHEY_SIMPLEX, 1, (255, 255, 255), 2)
        cv2.putText(frame, "Run on Raspberry Pi 4B", (34, 270), cv2.FONT_HERSHEY_SIMPLEX, 0.82, (245, 158, 11), 2)
        ts = datetime.now().strftime("%H:%M:%S")
        cv2.putText(frame, ts, (FRAME_WIDTH - 140, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (100, 200, 100), 2)
        return frame


camera = Camera()

# ── Image utils ───────────────────────────────────────────────────────────────

def blur_score(frame):
    gray = cv2.cvtColor(frame, cv2.COLOR_RGB2GRAY)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def ocr(frame):
    gray = cv2.cvtColor(frame, cv2.COLOR_RGB2GRAY)
    resized = cv2.resize(gray, None, fx=1.8, fy=1.8, interpolation=cv2.INTER_CUBIC)
    filtered = cv2.bilateralFilter(resized, 9, 75, 75)
    thresholded = cv2.adaptiveThreshold(
        filtered, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 31, 11
    )
    data = pytesseract.image_to_data(
        Image.fromarray(thresholded),
        config="--oem 3 --psm 6",
        output_type=pytesseract.Output.DICT,
    )
    words = []
    for token, conf in zip(data.get("text", []), data.get("conf", [])):
        token = str(token).strip()
        try:
            confidence = float(conf)
        except Exception:
            confidence = -1
        if token and confidence >= 45:
            words.append(token)
    return " ".join(words).strip()


def normalize(text):
    text = text.lower()
    text = text.replace("sucrose", "sugar").replace("casein", "milk").replace("soya", "soy")
    text = re.sub(r"[^a-z0-9,%\s-]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def merge_text(results):
    parts = OrderedDict()
    for result in results:
        for token in re.split(r"[,;\n]|\s{2,}", normalize(result)):
            token = token.strip(" -")
            if len(token) >= 3:
                parts[token] = None
    return ", ".join(parts.keys())


def read_frame():
    with camera_lock:
        return camera.read()


def encode(frame):
    ok, encoded = cv2.imencode(
        ".jpg", cv2.cvtColor(frame, cv2.COLOR_RGB2BGR),
        [int(cv2.IMWRITE_JPEG_QUALITY), 72]
    )
    if not ok:
        raise RuntimeError("JPEG encode failed")
    return encoded.tobytes()


def save_frame(frame):
    CAPTURE_DIR.mkdir(parents=True, exist_ok=True)
    path = CAPTURE_DIR / f"visiondl_{datetime.now().strftime('%Y%m%d_%H%M%S')}.jpg"
    cv2.imwrite(
        str(path),
        cv2.cvtColor(frame, cv2.COLOR_RGB2BGR),
        [int(cv2.IMWRITE_JPEG_QUALITY), 86],
    )
    return path

# ── Upload helper (shared headers) ───────────────────────────────────────────

def _common_headers():
    """Headers sent on every request to the backend."""
    return {"x-user-email": USER_EMAIL}


def _post_with_retry(url, attempt_fn, max_retries=MAX_RETRIES):
    """Call attempt_fn() which returns a requests.Response; retry on transient errors."""
    last_err = None
    for attempt in range(max_retries + 1):
        try:
            response = attempt_fn()
            response.raise_for_status()
            return response.json()
        except requests.exceptions.RequestException as e:
            last_err = e
            if attempt < max_retries:
                print(f"  upload attempt {attempt+1} failed ({e}), retrying in 2s …")
                time.sleep(2)
    raise last_err

# ── Core capture + analyse + upload ──────────────────────────────────────────

def capture_analyze_upload():
    global latest_result, scan_count

    if capture_lock.locked():
        return {"ok": False, "message": "Capture already running"}

    with capture_lock:
        frames, scores = [], []
        for _ in range(NUM_FRAMES):
            frame = read_frame()
            frames.append(frame)
            scores.append(blur_score(frame))
            time.sleep(0.35)

        blurry = any(score < BLUR_THRESHOLD for score in scores)
        print(f"Blur scores: {[round(s, 2) for s in scores]}")

        # Pick sharpest frame
        best_idx = scores.index(max(scores))
        best_frame = frames[best_idx]
        saved_path = save_frame(best_frame)
        print(f"Captured best frame: {saved_path.name} (score: {max(scores):.2f})")

        headers = _common_headers()

        # ── BUG FIX: blurry path now sends JSON (not multipart without a file) ──
        if blurry:
            payload = {
                "product": "Ingredient Label",
                "ocr_text": "blurry image",
                "is_blurry": True,
                "user_email": USER_EMAIL,
            }
            result = _post_with_retry(
                BACKEND_UPLOAD_URL,
                lambda: requests.post(
                    BACKEND_UPLOAD_URL,
                    json=payload,           # ← JSON body, not multipart
                    headers={**headers, "Content-Type": "application/json"},
                    timeout=20,
                ),
            )
        else:
            # OCR all frames, merge unique tokens
            texts = [ocr(f) for f in frames]
            merged = merge_text(texts)
            print(f"OCR merged: {merged[:120]!r}")

            data = {"ocr_text": merged, "is_blurry": "false", "user_email": USER_EMAIL}
            with saved_path.open("rb") as image_file:
                result = _post_with_retry(
                    BACKEND_UPLOAD_URL,
                    lambda: requests.post(
                        BACKEND_UPLOAD_URL,
                        data=data,
                        files={"image": image_file},
                        headers=headers,    # ← x-user-email always sent
                        timeout=40,
                    ),
                )

        latest_result = result
        scan_count += 1
        print(result)
        return result

# ── MJPEG stream ──────────────────────────────────────────────────────────────

def mjpeg():
    while True:
        try:
            yield (
                b"--frame\r\nContent-Type: image/jpeg\r\n\r\n"
                + encode(read_frame())
                + b"\r\n"
            )
            time.sleep(STREAM_DELAY)
        except GeneratorExit:
            break
        except Exception as error:
            print(f"stream error: {error}")
            time.sleep(0.5)

# ── Flask routes ──────────────────────────────────────────────────────────────

@app.get("/stream")
def stream():
    return Response(mjpeg(), mimetype="multipart/x-mixed-replace; boundary=frame")


@app.post("/capture")
def capture_endpoint():
    """Trigger a capture manually (for testing without the button)."""
    result = capture_analyze_upload()
    return jsonify(result)


@app.get("/health")
def health():
    uptime_s = int(time.time() - start_time)
    return jsonify({
        "ok": True,
        "camera": "picamera2" if (Picamera2 and camera.picam) else "placeholder",
        "gpio": bool(Button),
        "backend": BACKEND_UPLOAD_URL,
        "user_email": USER_EMAIL,
        "scan_count": scan_count,
        "uptime_seconds": uptime_s,
        "latest_result": latest_result,
    })


@app.get("/status")
def status():
    """Lightweight ping used by the frontend connection badge."""
    return jsonify({
        "ok": True,
        "camera": bool(Picamera2 and camera.picam),
        "user_email": USER_EMAIL,
        "latest_result": latest_result,
    })

# ── GPIO button listener ──────────────────────────────────────────────────────

def on_button():
    global last_button_capture
    now = time.time()
    if capture_lock.locked() or now - last_button_capture < DEBOUNCE_SEC:
        return
    last_button_capture = now
    print("GPIO17 pressed; capturing ingredient label")
    try:
        capture_analyze_upload()
    except Exception as error:
        print(f"capture failed: {error}")


def poll_button():
    was_pressed = False
    while True:
        try:
            pressed = bool(gpio_button and gpio_button.is_pressed)
            if pressed and not was_pressed:
                was_pressed = True
                threading.Thread(target=on_button, daemon=True).start()
            elif not pressed:
                was_pressed = False
            time.sleep(0.03)
        except Exception as error:
            print(f"GPIO polling error: {error}")
            time.sleep(0.5)


def start_gpio():
    global gpio_button
    if not Button:
        print("gpiozero unavailable; use POST /capture for testing")
        return
    gpio_button = Button(GPIO_PIN, pull_up=True, bounce_time=0.08)
    threading.Thread(target=poll_button, daemon=True).start()
    print(f"GPIO listener ready on BCM GPIO{GPIO_PIN} (physical pin 11)")
    print(f"Initial GPIO state: {'pressed' if gpio_button.is_pressed else 'not pressed'}")
    print(f"Results sent as user: {USER_EMAIL}")

# ── Entry point ───────────────────────────────────────────────────────────────

if __name__ == "__main__":
    start_gpio()
    # Bind on all interfaces so the laptop browser can reach the MJPEG stream
    app.run(host="0.0.0.0", port=5001, threaded=True)
