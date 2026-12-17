import React, { useState, useEffect, useRef, useCallback } from "react";
import { BACKEND, WS_BACKEND } from "../config";
import { usePlatformStates } from "../ScheduleContext";
import "./LiveMonitor.css";

/* Four camera tiles, each with its own video and its own WebSocket to the backend.
   Cameras and their assigned videos come from the Admin page (saved in the browser). */

const ADMIN_KEY = "yl_admin_cameras";
const FRAME_SKIP = 6;              // each camera processes every 6th frame, so four streams stay smooth
const WINDOW_MS = 30000;           // alert log: one row per 30-second window

const FALLBACK_CAMERAS = [
    { id: "CAM_01", name: "Platform 2 north", location: "Platform 2", sourceType: "Video file", source: "", enabled: true, area: "", moderate: 0.3, critical: 0.6 },
    { id: "CAM_02", name: "Platform 1 centre", location: "Platform 1", sourceType: "Video file", source: "", enabled: true, area: "", moderate: 0.3, critical: 0.6 },
    { id: "CAM_03", name: "Platform 3 centre", location: "Platform 3", sourceType: "Video file", source: "", enabled: true, area: "", moderate: 0.3, critical: 0.6 },
    { id: "CAM_04", name: "Overbridge 1", location: "Foot overbridge 1", sourceType: "Video file", source: "", enabled: true, area: "", moderate: 0.3, critical: 0.6 },
];

const LEVEL = {
    low: { label: "LOW", color: "#22c55e" },
    moderate: { label: "MODERATE", color: "#f59e0b" },
    critical: { label: "CRITICAL", color: "#ef4444" },
};

const levelFromAvg = (avg) => (avg <= 5 ? "low" : avg <= 12 ? "moderate" : "critical");

function loadCameras() {
    try {
        const saved = JSON.parse(localStorage.getItem(ADMIN_KEY));
        if (Array.isArray(saved) && saved.length) return saved.filter((c) => c.enabled !== false).slice(0, 4);
    } catch (e) { /* ignore */ }
    return FALLBACK_CAMERAS;
}

function saveSource(camId, filename) {
    try {
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(ADMIN_KEY)); } catch (e) { /* ignore */ }
        if (!Array.isArray(saved) || !saved.length) saved = FALLBACK_CAMERAS;
        localStorage.setItem(ADMIN_KEY, JSON.stringify(
            saved.map((c) => (c.id === camId ? { ...c, sourceType: "Video file", source: filename } : c))
        ));
    } catch (e) { /* ignore */ }
}

const platformNumber = (location) => {
    const m = /^Platform (\d+)$/.exec(location || "");
    return m ? Number(m[1]) : null;
};

/* ------------------------------------------------------------------ one camera */
function CameraTile({ cam, videos, onUploaded, trainState, onRequest, onStaff, onSpeaking, onLog, register }) {
    const [file, setFile] = useState(cam.source || "");
    const [detecting, setDetecting] = useState(false);
    const [count, setCount] = useState(0);
    const [level, setLevel] = useState("low");
    const [hasFrame, setHasFrame] = useState(false);
    const [error, setError] = useState(null);
    const [uploading, setUploading] = useState(false);

    const wsRef = useRef(null);
    const canvasRef = useRef(null);
    const fileRef = useRef(file);
    const trainRef = useRef(trainState);
    const windowRef = useRef(null);
    const reqRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => { fileRef.current = file; }, [file]);

    const draw = useCallback((b64, dets, size, lvl) => {
        const canvas = canvasRef.current;
        if (!canvas || !size) return;
        const ctx = canvas.getContext("2d");
        const img = new Image();
        img.onload = () => {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const sx = canvas.width / size.width, sy = canvas.height / size.height;
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = LEVEL[lvl].color;
            dets.forEach((d) => ctx.strokeRect(d.x1 * sx, d.y1 * sy, (d.x2 - d.x1) * sx, (d.y2 - d.y1) * sy));
        };
        img.src = `data:image/jpeg;base64,${b64}`;
    }, []);

    const flushWindow = useCallback(() => {
        const w = windowRef.current;
        windowRef.current = null;
        if (!w || w.n === 0) return;
        const avg = Math.round(w.sum / w.n);
        const lvl = levelFromAvg(avg);
        if (lvl === "low") return;                                   // the alert log shows alerts only
        onLog({ key: `${cam.id}-${Date.now()}`, time: `${w.startLabel} – ${w.endLabel}`, camId: cam.id, location: cam.location, level: lvl, avg, peak: w.peak });
    }, [cam.id, cam.location, onLog]);

    const cleanup = useCallback(() => {
        flushWindow();
        wsRef.current = null;
        reqRef.current = null;
        setDetecting(false);
        onRequest(cam.id, null);
        onStaff(cam.id, null);
        onSpeaking(cam.id, false);
    }, [cam.id, flushWindow, onRequest, onStaff, onSpeaking]);

    const send = useCallback((action) => {
        const ws = wsRef.current;
        if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ action }));
    }, []);

    const start = useCallback(() => {
        if (!fileRef.current || wsRef.current) return;
        setError(null);
        setDetecting(true);
        const ws = new WebSocket(`${WS_BACKEND}/ws/detect`);
        wsRef.current = ws;
        ws.onopen = () => {
            ws.send(JSON.stringify({ filename: fileRef.current, camera: cam.id, platform: cam.location, frame_skip: FRAME_SKIP }));
            ws.send(JSON.stringify({ action: "train_" + trainRef.current }));
        };
        ws.onmessage = (event) => {
            const data = JSON.parse(event.data);
            if (data.status === "done") { ws.close(); return; }
            if (data.error) { setError(data.error); ws.close(); return; }

            setCount(data.count);
            setLevel(data.level);
            setHasFrame(true);
            if (data.frame_b64) draw(data.frame_b64, data.detections || [], data.frame_size, data.level);

            // 30-second average for the alert log
            const now = Date.now();
            if (!windowRef.current) windowRef.current = { startMs: now, startLabel: data.timestamp, endLabel: data.timestamp, sum: 0, n: 0, peak: 0 };
            const w = windowRef.current;
            w.sum += data.count; w.n += 1; w.peak = Math.max(w.peak, data.count); w.endLabel = data.timestamp;
            if (now - w.startMs >= WINDOW_MS) flushWindow();

            // announcement request for the sidebar (only when it changes)
            const req = data.announcement ? { text: data.announcement, level: data.level } : null;
            if ((req && req.text) !== (reqRef.current && reqRef.current.text)) {
                reqRef.current = req;
                onRequest(cam.id, req);
            }
            onStaff(cam.id, data.staff_alert || null);
            onSpeaking(cam.id, !!data.speaking);
        };
        ws.onerror = () => { setError("Connection error. Is the backend running?"); };
        ws.onclose = () => { cleanup(); };
    }, [cam.id, cam.location, draw, flushWindow, cleanup, onRequest, onStaff, onSpeaking]);

    const stop = useCallback(() => {
        send("stop");
        if (wsRef.current) wsRef.current.close();
    }, [send]);

    // let the page start, stop and answer announcement requests for this camera
    useEffect(() => {
        register(cam.id, { start, stop, send });
        return () => register(cam.id, null);
    }, [cam.id, start, stop, send, register]);

    // close the stream when leaving the page
    useEffect(() => () => { if (wsRef.current) { try { wsRef.current.send(JSON.stringify({ action: "stop" })); } catch (e) { /* ignore */ } wsRef.current.close(); } }, []);

    // follow the train status chosen for this camera
    useEffect(() => {
        trainRef.current = trainState;
        send("train_" + trainState);
    }, [trainState, send]);

    const chooseFile = (name) => { setFile(name); saveSource(cam.id, name); };

    const upload = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        setUploading(true);
        setError(null);
        const form = new FormData();
        form.append("file", f);
        try {
            const res = await fetch(`${BACKEND}/upload`, { method: "POST", body: form });
            const data = await res.json();
            onUploaded();
            chooseFile(data.filename);
        } catch (err) {
            setError("Upload failed. Is the backend running?");
        }
        setUploading(false);
        e.target.value = "";
    };

    const lv = LEVEL[level];
    return (
        <div className="lm4-tile" style={detecting ? { borderColor: lv.color } : undefined}>
            <div className="lm4-tile-head">
                <span className="lm4-cam">{cam.id}</span>
                <span className="lm4-loc">{cam.name} · {cam.location}</span>
                <span className="lm4-state" style={{ color: detecting ? "#22c55e" : "#6b7280" }}>{detecting ? "● LIVE" : "○ IDLE"}</span>
            </div>

            <div className="lm4-canvas-wrap">
                <canvas ref={canvasRef} width={640} height={360} className="lm4-canvas" />
                {!hasFrame && <div className="lm4-idle">{file ? "Press Start" : "Choose a video for this camera"}</div>}
                {detecting && (
                    <div className="lm4-overlay">
                        <span className="lm4-count" style={{ color: lv.color }}>{count}</span>
                        <span className="lm4-chip" style={{ color: lv.color, borderColor: lv.color }}>{lv.label}</span>
                    </div>
                )}
            </div>

            <div className="lm4-tile-foot">
                <select value={file} disabled={detecting} onChange={(e) => chooseFile(e.target.value)}>
                    <option value="">Choose video…</option>
                    {videos.map((v) => <option key={v} value={v}>{v}</option>)}
                    {file && !videos.includes(file) && <option value={file}>{file} (not on server)</option>}
                </select>
                <input ref={inputRef} type="file" accept="video/*" style={{ display: "none" }} onChange={upload} />
                <button className="lm4-btn" disabled={detecting || uploading} onClick={() => inputRef.current.click()}>{uploading ? "Uploading…" : "Upload"}</button>
                {detecting
                    ? <button className="lm4-btn lm4-btn-stop" onClick={stop}>Stop</button>
                    : <button className="lm4-btn lm4-btn-go" disabled={!file} onClick={start}>Start</button>}
            </div>
            {error && <p className="lm4-error">{error}</p>}
        </div>
    );
}

/* ------------------------------------------------------------------ the page */
export default function LiveMonitor() {
    const [cameras] = useState(loadCameras);
    const [videos, setVideos] = useState([]);
    const [trainMode, setTrainMode] = useState("auto");               // auto | none | approaching | at_platform
    const [requests, setRequests] = useState({});                     // camId -> { text, level }
    const [staff, setStaff] = useState({});                           // camId -> text
    const [speaking, setSpeaking] = useState({});                     // camId -> bool
    const [logs, setLogs] = useState([]);
    const tiles = useRef({});
    const platformStates = usePlatformStates();

    const loadVideos = useCallback(() => {
        fetch(`${BACKEND}/videos`).then((r) => r.json()).then((d) => setVideos(d.videos || [])).catch(() => setVideos([]));
    }, []);
    useEffect(() => { loadVideos(); }, [loadVideos]);

    const register = useCallback((id, api) => { if (api) tiles.current[id] = api; else delete tiles.current[id]; }, []);

    const onRequest = useCallback((id, req) => setRequests((prev) => {
        const cur = prev[id];
        if (!req && !cur) return prev;
        if (req && cur && cur.text === req.text) return prev;
        const next = { ...prev };
        if (req) next[id] = req; else delete next[id];
        return next;
    }), []);
    const onStaff = useCallback((id, text) => setStaff((prev) => {
        if ((prev[id] || null) === (text || null)) return prev;
        const next = { ...prev };
        if (text) next[id] = text; else delete next[id];
        return next;
    }), []);
    const onSpeaking = useCallback((id, on) => setSpeaking((prev) => {
        if (!!prev[id] === on) return prev;
        const next = { ...prev };
        if (on) next[id] = true; else delete next[id];
        return next;
    }), []);
    const onLog = useCallback((entry) => setLogs((prev) => [entry, ...prev].slice(0, 40)), []);

    const trainFor = (cam) => {
        if (trainMode !== "auto") return trainMode;
        const p = platformNumber(cam.location);
        return (p && platformStates[p] && platformStates[p].state) || "none";
    };

    const answer = (id, action) => {
        const api = tiles.current[id];
        if (api) api.send(action);
        onRequest(id, null);
    };
    const startAll = () => Object.values(tiles.current).forEach((a) => a.start());
    const stopAll = () => Object.values(tiles.current).forEach((a) => a.stop());

    const camName = (id) => (cameras.find((c) => c.id === id) || {}).location || "";
    const requestList = Object.entries(requests);
    const staffList = Object.entries(staff);
    const speakingIds = Object.keys(speaking);

    return (
        <div className="lm4-page">
            <div className="lm4-top">
                <div>
                    <h2 className="lm4-title">Live Monitor</h2>
                    <p className="lm4-sub">{cameras.length} cameras · each camera processes every {FRAME_SKIP}th frame</p>
                </div>
                <div className="lm4-top-actions">
                    <button className="lm4-btn lm4-btn-go" onClick={startAll}>▶ Start all</button>
                    <button className="lm4-btn lm4-btn-stop" onClick={stopAll}>■ Stop all</button>
                </div>
            </div>

            <div className="lm4-layout">
                <div className="lm4-grid">
                    {cameras.map((cam) => (
                        <CameraTile key={cam.id} cam={cam} videos={videos} onUploaded={loadVideos}
                            trainState={trainFor(cam)} onRequest={onRequest} onStaff={onStaff}
                            onSpeaking={onSpeaking} onLog={onLog} register={register} />
                    ))}
                </div>

                <aside className="lm4-side">
                    <section className="lm4-box">
                        <h4>Train status</h4>
                        <div className="lm4-seg">
                            {[["auto", "Auto (schedule)"], ["none", "No train"], ["approaching", "Approaching"], ["at_platform", "At platform"]].map(([k, label]) => (
                                <button key={k} className={"lm4-segbtn" + (trainMode === k ? " lm4-segbtn-on" : "")} onClick={() => setTrainMode(k)}>{label}</button>
                            ))}
                        </div>
                        <p className="lm4-hint">
                            {trainMode === "auto"
                                ? "Each camera follows the schedule for its own platform. Cameras that are not on a platform use “No train”."
                                : "One status for all cameras."}
                        </p>
                    </section>

                    <section className="lm4-box">
                        <h4>Announcement requests <span className="lm4-badge">{requestList.length}</span></h4>
                        {speakingIds.length > 0 && <p className="lm4-speaking">🔊 Playing for {speakingIds.join(", ")}</p>}
                        {requestList.length === 0 && <p className="lm4-muted">No announcement is waiting.</p>}
                        {requestList.map(([id, r]) => (
                            <div key={id} className="lm4-req" style={{ borderColor: LEVEL[r.level].color }}>
                                <p className="lm4-req-head"><b>{id}</b> · {camName(id)} · <span style={{ color: LEVEL[r.level].color }}>{LEVEL[r.level].label}</span></p>
                                <p className="lm4-req-text">“{r.text}”</p>
                                <div className="lm4-req-actions">
                                    <button className="lm4-btn lm4-btn-go" onClick={() => answer(id, "announce")}>Confirm &amp; announce</button>
                                    <button className="lm4-btn" onClick={() => answer(id, "skip")}>Skip</button>
                                </div>
                            </div>
                        ))}
                    </section>

                    {staffList.length > 0 && (
                        <section className="lm4-box lm4-box-staff">
                            <h4>Staff alerts</h4>
                            {staffList.map(([id, t]) => <p key={id} className="lm4-staff"><b>{id}</b> · {camName(id)}: {t}</p>)}
                        </section>
                    )}

                    <section className="lm4-box">
                        <h4>Alert log <small>(30-second summaries)</small></h4>
                        {logs.length === 0 && <p className="lm4-muted">No alerts yet.</p>}
                        <div className="lm4-log">
                            {logs.map((l) => (
                                <div key={l.key} className="lm4-log-row">
                                    <span className="lm4-log-time">{l.time}</span>
                                    <span className="lm4-log-cam">{l.camId}</span>
                                    <span className="lm4-chip" style={{ color: LEVEL[l.level].color, borderColor: LEVEL[l.level].color }}>{LEVEL[l.level].label}</span>
                                    <span className="lm4-log-num">avg {l.avg} · max {l.peak}</span>
                                </div>
                            ))}
                        </div>
                    </section>
                </aside>
            </div>
        </div>
    );
}