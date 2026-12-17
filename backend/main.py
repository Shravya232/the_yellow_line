import cv2
import json
import asyncio
import os
import base64
import csv
import random
import time
import threading
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from ultralytics import YOLO
import uvicorn
from datetime import datetime, timedelta

from announcer import AnnouncementController, SharedSpeaker, CameraSpeaker

# Optional video enhancer (enhancer.py in the same folder)
try:
    from enhancer import enhance
except ImportError:
    enhance = None

app = FastAPI()

# ── CORS ─────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ══ SETTINGS (change these, not the code below) ═══════════════════
MODEL_PATH = "best_enhanced.pt.pt"            # Final enchanced model
ENHANCE = False                   # True only together with the model trained on enhanced frames
CONF = 0.25                       # detection confidence threshold
COUNT_WHOLE_FRAME = True          # True = count everyone the camera sees (no zone)

CAMERA = "CAM_01"
PLATFORM = "Platform 2"

# Density thresholds per camera/platform.
# area_m2 = visible floor area covered by the camera, in square metres.
# While area_m2 is None, the old count thresholds (Low 0-5, Moderate 6-12, Critical 13+) are used.
# Once you measure the area, set it and choose the bands (persons per m2); the values below are placeholders.
PLATFORM_CONFIG = {
    "CAM_01": {"platform": "Platform 2", "area_m2": None,
               "moderate_density": 0.3, "critical_density": 0.6},
}

# ── Load YOLOv8 model ─────────────────────────────────────────────
model = YOLO(MODEL_PATH)
model_lock = threading.Lock()          # one inference at a time, shared by all cameras
shared_speaker = SharedSpeaker()       # one speaker for the whole station

def run_model(img):
    with model_lock:
        return model(img, classes=[0], conf=CONF, verbose=False)

# ── File paths ────────────────────────────────────────────────────
DATA_DIR = "data"
EVENTS_CSV = os.path.join(DATA_DIR, "crowd_events.csv")
os.makedirs(DATA_DIR, exist_ok=True)

# ── In-memory alert log (for live display) ────────────────────────
alert_log = []

# ── CSV: Initialize file with headers if not exists ───────────────
def init_csv():
    if not os.path.exists(EVENTS_CSV):
        with open(EVENTS_CSV, "w", newline="") as f:
            writer = csv.writer(f)
            writer.writerow([
                "date", "start_time", "end_time",
                "camera", "platform", "level", "peak_count", "duration_seconds"
            ])

init_csv()

# ── CSV: Save a crowd event ───────────────────────────────────────
def save_event(date, start_time, end_time, camera, platform, level, peak_count):
    try:
        fmt = "%H:%M:%S"
        start = datetime.strptime(start_time, fmt)
        end = datetime.strptime(end_time, fmt)
        duration = int((end - start).total_seconds())
        if duration < 1:
            duration = 1
        with open(EVENTS_CSV, "a", newline="") as f:
            writer = csv.writer(f)
            writer.writerow([date, start_time, end_time, camera, platform, level, peak_count, duration])
    except Exception as e:
        print(f"CSV write error: {e}")

# ── CSV: Read all events ──────────────────────────────────────────
def read_events():
    events = []
    if not os.path.exists(EVENTS_CSV):
        return events
    with open(EVENTS_CSV, "r") as f:
        reader = csv.DictReader(f)
        for row in reader:
            events.append(row)
    return events

# ── Synthetic data: Generate 7 days of realistic events ──────────
def generate_synthetic_data():
    events = read_events()
    # Only generate if CSV is empty or only has headers
    if len(events) > 0:
        return

    print("Generating 7 days of synthetic crowd event data...")
    today = datetime.now()

    # Realistic hourly crowd patterns for Indian railway station
    # Format: hour -> (base_density, variance)
    hourly_pattern = {
        6:  (3, 1), 7:  (6, 2), 8:  (10, 3), 9:  (8, 2),
        10: (4, 1), 11: (3, 1), 12: (5, 2), 13: (4, 1),
        14: (3, 1), 15: (4, 1), 16: (6, 2), 17: (9, 2),
        18: (11, 3), 19: (8, 2), 20: (5, 2), 21: (3, 1)
    }

    platforms = ["Platform 1", "Platform 2", "Platform 3"]
    cameras = {"Platform 1": "CAM_01", "Platform 2": "CAM_02", "Platform 3": "CAM_03"}

    for day_offset in range(7, 0, -1):
        date = (today - timedelta(days=day_offset)).strftime("%Y-%m-%d")
        for hour, (base, variance) in hourly_pattern.items():
            for platform in platforms:
                # Generate 1-3 events per hour per platform
                num_events = random.randint(1, 3)
                for _ in range(num_events):
                    minute = random.randint(0, 55)
                    start_min = minute
                    duration = random.randint(30, 300)  # 30 sec to 5 min
                    end_min = start_min + duration // 60
                    end_sec = duration % 60

                    start_time = f"{hour:02d}:{start_min:02d}:{random.randint(0,59):02d}"
                    end_time = f"{hour:02d}:{min(end_min, 59):02d}:{end_sec:02d}"

                    # Add platform variance
                    plat_multiplier = {"Platform 1": 0.9, "Platform 2": 1.2, "Platform 3": 0.8}
                    peak = max(1, int((base + random.randint(-variance, variance)) * plat_multiplier[platform]))

                    if peak <= 5:
                        level = "low"
                    elif peak <= 12:
                        level = "moderate"
                    else:
                        level = "critical"

                    # Only store moderate and critical events
                    if level in ["moderate", "critical"]:
                        save_event(date, start_time, end_time,
                                   cameras[platform], platform, level, peak)

    print(f"Synthetic data generated in {EVENTS_CSV}")

generate_synthetic_data()

# ── Helpers ───────────────────────────────────────────────────────
def classify_density(count, cam=CAMERA):
    cfg = PLATFORM_CONFIG.get(cam, {})
    area = cfg.get("area_m2")
    if area:                                   # density-based (persons per m2)
        density = count / area
        if density >= cfg["critical_density"]:
            return "critical"
        if density >= cfg["moderate_density"]:
            return "moderate"
        return "low"
    if count <= 5:                             # fallback: absolute counts
        return "low"
    elif count <= 12:
        return "moderate"
    else:
        return "critical"

def get_zone(frame_width, frame_height):
    if COUNT_WHOLE_FRAME:
        return 0, 0, frame_width - 1, frame_height - 1
    x1 = int(frame_width * 0.05)
    y1 = int(frame_height * 0.55)
    x2 = int(frame_width * 0.95)
    y2 = int(frame_height * 0.98)
    return x1, y1, x2, y2

def in_zone(bx, by, zone):
    x1, y1, x2, y2 = zone
    return x1 <= bx <= x2 and y1 <= by <= y2

# ── List uploaded videos (for the camera dropdowns) ───────────────
@app.get("/videos")
def list_videos():
    os.makedirs("videos", exist_ok=True)
    exts = (".mp4", ".mov", ".avi", ".mkv", ".webm")
    return {"videos": sorted(f for f in os.listdir("videos") if f.lower().endswith(exts))}

# ── Upload video ──────────────────────────────────────────────────
@app.post("/upload")
async def upload_video(file: UploadFile = File(...)):
    os.makedirs("videos", exist_ok=True)
    video_path = f"videos/{file.filename}"
    with open(video_path, "wb") as f:
        content = await file.read()
        f.write(content)
    return {"filename": file.filename, "path": video_path, "status": "uploaded"}

# ── Alert log endpoint ────────────────────────────────────────────
@app.get("/alerts")
def get_alerts():
    return {"alerts": alert_log[-50:]}

# ── Predictions from real CSV data ────────────────────────────────
@app.get("/predictions")
def get_predictions():
    events = read_events()

    if not events:
        # Fallback
        hours = ["6AM","7AM","8AM","9AM","10AM","11AM","12PM",
                 "1PM","2PM","3PM","4PM","5PM","6PM","7PM","8PM","9PM"]
        density = [3, 6, 9, 8, 4, 3, 5, 4, 3, 4, 6, 9, 10, 8, 5, 3]
        return {"predictions": [{"hour": h, "density": d} for h, d in zip(hours, density)]}

    # Aggregate peak counts by hour across all days
    hour_peaks = {}
    for event in events:
        try:
            hour = int(event["start_time"][:2])
            peak = int(event["peak_count"])
            if hour not in hour_peaks:
                hour_peaks[hour] = []
            hour_peaks[hour].append(peak)
        except:
            continue

    # Build predictions for hours 6–21
    hour_labels = {
        6:"6AM", 7:"7AM", 8:"8AM", 9:"9AM", 10:"10AM", 11:"11AM",
        12:"12PM", 13:"1PM", 14:"2PM", 15:"3PM", 16:"4PM", 17:"5PM",
        18:"6PM", 19:"7PM", 20:"8PM", 21:"9PM"
    }

    predictions = []
    for h in range(6, 22):
        if h in hour_peaks:
            avg = int(sum(hour_peaks[h]) / len(hour_peaks[h]))
        else:
            avg = 2  # default low if no data
        predictions.append({"hour": hour_labels.get(h, f"{h}:00"), "density": avg})

    return {"predictions": predictions}

# ── Platform risk summary from CSV ────────────────────────────────
@app.get("/platform-summary")
def get_platform_summary():
    events = read_events()
    summary = {}

    for event in events:
        platform = event.get("platform", "Unknown")
        level = event.get("level", "low")
        peak = int(event.get("peak_count", 0))

        if platform not in summary:
            summary[platform] = {"moderate": 0, "critical": 0, "peak": 0}

        summary[platform][level] = summary[platform].get(level, 0) + 1
        summary[platform]["peak"] = max(summary[platform]["peak"], peak)

    result = []
    for platform, data in summary.items():
        dominant = "critical" if data["critical"] > data["moderate"] else "moderate"
        result.append({
            "platform": platform,
            "risk_level": dominant,
            "peak_count": data["peak"],
            "total_events": data["moderate"] + data["critical"]
        })

    return {"summary": result}

# ── WebSocket detection stream ────────────────────────────────────
@app.websocket("/ws/detect")
async def detect_stream(websocket: WebSocket):
    await websocket.accept()

    speaker = None
    announcer = AnnouncementController()
    commands = asyncio.Queue()
    closed = asyncio.Event()          # set when the client stops or disconnects
    receiver_task = None
    cap = None

    try:
        data = await websocket.receive_text()
        config = json.loads(data)
        filename = config.get("filename")
        video_path = f"videos/{filename}"
        # Which camera this stream is (several cameras can stream at the same time)
        camera = config.get("camera") or CAMERA
        platform = config.get("platform") or PLATFORM
        frame_skip = max(1, int(config.get("frame_skip") or 3))     # process every Nth frame
        speaker = CameraSpeaker(shared_speaker, camera)

        if not os.path.exists(video_path):
            await websocket.send_text(json.dumps({"error": "Video not found"}))
            await websocket.close()
            return

        # Listen for operator commands while streaming:
        #   {"action": "announce"} | {"action": "skip"} | {"action": "stop"}
        #   {"action": "train_none"} | {"action": "train_approaching"} | {"action": "train_at_platform"}
        async def receiver():
            try:
                while True:
                    msg = await websocket.receive_text()
                    try:
                        action = json.loads(msg).get("action")
                    except Exception:
                        continue
                    if action == "stop":
                        closed.set()
                        return
                    await commands.put(action)
            except Exception:         # disconnect or socket closed
                closed.set()

        receiver_task = asyncio.create_task(receiver())

        cap = cv2.VideoCapture(video_path)
        frame_count = 0

        # Event tracking
        current_event_level = None
        current_event_start = None
        current_event_peak = 0
        current_event_date = datetime.now().strftime("%Y-%m-%d")

        while cap.isOpened() and not closed.is_set():
            # Operator commands: announce | skip | train_none | train_approaching | train_at_platform
            while not commands.empty():
                action = commands.get_nowait()
                if isinstance(action, str) and action.startswith("train_"):
                    acts = announcer.set_train_state(action[len("train_"):], speaker.is_speaking())
                else:
                    acts = announcer.on_command(action, time.monotonic())
                for act in acts:
                    if act[0] == "speak":
                        speaker.say(act[1])
                    elif act[0] == "stop":
                        speaker.stop()

            ret, frame = cap.read()
            if not ret:
                # Save final event if one is open
                if current_event_level and current_event_start:
                    save_event(
                        current_event_date,
                        current_event_start,
                        datetime.now().strftime("%H:%M:%S"),
                        camera, platform,
                        current_event_level,
                        current_event_peak
                    )
                speaker.stop()
                await websocket.send_text(json.dumps({"status": "done"}))
                break

            frame_count += 1
            if frame_count % frame_skip != 0:
                await asyncio.sleep(0.01)
                continue

            h, w = frame.shape[:2]
            zone = get_zone(w, h)
            x1z, y1z, x2z, y2z = zone

            # Optional enhancement before detection (the original frame is still what we display)
            det_frame = await asyncio.to_thread(enhance, frame) if (ENHANCE and enhance is not None) else frame

            results = await asyncio.to_thread(run_model, det_frame)     # keeps the server responsive for the other cameras
            persons_counted = []
            all_detections = []

            for result in results:
                for box in result.boxes:
                    bx = int((box.xyxy[0][0] + box.xyxy[0][2]) / 2)
                    by = int((box.xyxy[0][1] + box.xyxy[0][3]) / 2)
                    conf = float(box.conf[0])
                    inside = in_zone(bx, by, zone)
                    detection = {
                        "x1": int(box.xyxy[0][0]),
                        "y1": int(box.xyxy[0][1]),
                        "x2": int(box.xyxy[0][2]),
                        "y2": int(box.xyxy[0][3]),
                        "conf": round(conf, 2),
                        "in_zone": inside
                    }
                    all_detections.append(detection)
                    if inside:
                        persons_counted.append(detection)

            count = len(persons_counted)
            level = classify_density(count, camera)
            timestamp = datetime.now().strftime("%H:%M:%S")

            # ── Event-based logging ──────────────────────────────
            if level in ["moderate", "critical"]:
                if current_event_level is None:
                    # New event started
                    current_event_level = level
                    current_event_start = timestamp
                    current_event_peak = count
                else:
                    # Ongoing event — update peak and level if escalated
                    current_event_peak = max(current_event_peak, count)
                    if level == "critical":
                        current_event_level = "critical"

                # Add to live alert log for display
                alert_log.append({
                    "time": timestamp,
                    "camera": camera,
                    "platform": platform,
                    "level": level,
                    "count": count
                })
                # Keep live log trimmed
                if len(alert_log) > 100:
                    alert_log.pop(0)

            else:
                # Density dropped to low — close and save the event
                if current_event_level and current_event_start:
                    save_event(
                        current_event_date,
                        current_event_start,
                        timestamp,
                        camera, platform,
                        current_event_level,
                        current_event_peak
                    )
                    current_event_level = None
                    current_event_start = None
                    current_event_peak = 0

            # ── Announcements (operator confirms; stops when the crowd clears) ──
            for act in announcer.on_level(level, time.monotonic(), speaker.is_speaking()):
                if act[0] == "speak":
                    speaker.say(act[1])
                elif act[0] == "stop":
                    speaker.stop()

            # ── Encode frame and send ─────────────────────────────
            _, buffer = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 60])
            frame_b64 = base64.b64encode(buffer).decode('utf-8')

            payload = {
                "status": "detecting",
                "frame": frame_count,
                "frame_b64": frame_b64,
                "count": count,
                "level": level,
                "timestamp": timestamp,
                "detections": all_detections,
                "zone": {"x1": x1z, "y1": y1z, "x2": x2z, "y2": y2z},
                "frame_size": {"width": w, "height": h},
                "announcement": announcer.prompt_text(),       # text only while waiting for the operator
                "announcement_state": announcer.state,         # idle | prompt | cooldown
                "train_state": announcer.train_state,          # none | approaching | at_platform
                "staff_alert": announcer.staff_alert_text(level),   # on-screen only, never spoken
                "speaking": speaker.is_speaking()
            }

            await websocket.send_text(json.dumps(payload))
            await asyncio.sleep(0.033)

    except WebSocketDisconnect:
        print("Client disconnected")
    except Exception as e:
        print(f"Error: {e}")
        try:
            await websocket.send_text(json.dumps({"error": str(e)}))
        except:
            pass
    finally:
        # Always silence this camera and clean up, however the stream ended
        if speaker is not None:
            speaker.stop()
        if receiver_task is not None:
            receiver_task.cancel()
        if cap is not None:
            cap.release()

# ── Run ───────────────────────────────────────────────────────────
if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)