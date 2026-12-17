import React, { useState, useEffect } from "react";
import { BACKEND } from "../config";
import "./Admin.css";

/* Everything on this page is saved in the browser (localStorage), so edits survive a refresh.
   Station Overview, Live Monitor and the backend do not read these settings yet; the
   "Copy" buttons give you the code to paste into the backend until we connect them. */

const PLACES = [
    ...Array.from({ length: 10 }, (_, i) => `Platform ${i + 1}`),
    "Entry 1", "Entry 2", "Entry 3", "Exit 1", "Exit 2", "Exit 3",
    "Foot overbridge 1", "Foot overbridge 2", "Subway 1", "Help desk",
];

const DEFAULT_STATION = {
    name: "KSR Bengaluru City Junction (Majestic)", code: "SBC", zone: "South Western Railway",
    platforms: 10, entries: 3, exits: 3, crossovers: 2, underground: 1, layoutImage: "/station_layout.png",
};

const DEFAULT_CAMERAS = [
    { id: "CAM_01", name: "Platform 2 north", location: "Platform 2", sourceType: "Video file", source: "", enabled: true, area: "", moderate: 0.3, critical: 0.6 },
    { id: "CAM_02", name: "Platform 1 centre", location: "Platform 1", sourceType: "Video file", source: "", enabled: true, area: "", moderate: 0.3, critical: 0.6 },
    { id: "CAM_03", name: "Platform 3 centre", location: "Platform 3", sourceType: "Video file", source: "", enabled: true, area: "", moderate: 0.3, critical: 0.6 },
    { id: "CAM_04", name: "Overbridge 1", location: "Foot overbridge 1", sourceType: "Video file", source: "", enabled: true, area: "", moderate: 0.3, critical: 0.6 },
];

const DEFAULT_GUARDS = [
    { id: "G-01", role: "Guard", shift: "Morning", location: "Entry 1", on: true },
    { id: "G-02", role: "Guard", shift: "Morning", location: "Platform 2", on: true },
    { id: "G-03", role: "Guard", shift: "Morning", location: "Platform 1", on: true },
    { id: "G-05", role: "Guard", shift: "Morning", location: "Platform 3", on: true },
    { id: "G-07", role: "Guard", shift: "Morning", location: "Platform 2", on: true },
    { id: "G-09", role: "Guard", shift: "Morning", location: "Foot overbridge 1", on: true },
    { id: "G-11", role: "Guard", shift: "Morning", location: "Platform 2", on: true },
    { id: "R-12", role: "RPF", shift: "Morning", location: "Platform 4", on: true },
    { id: "F-01", role: "Fire safety", shift: "Morning", location: "Help desk", on: true },
    { id: "T-02", role: "Technician", shift: "Morning", location: "Help desk", on: true },
    { id: "M-01", role: "Medical", shift: "Morning", location: "Help desk", on: true },
    { id: "G-14", role: "Guard", shift: "Night", location: "Entry 1", on: false },
];

const STATES = [["none", "No train nearby"], ["approaching", "Train approaching"], ["at_platform", "Train at platform"]];
const LEVELS = [["moderate", "Moderate crowd"], ["critical", "Critical crowd"]];

const DEFAULT_TEMPLATES = {
    en: {
        none: {
            moderate: "Attention passengers. The platform is getting crowded. Please move along the platform and keep the walkways clear.",
            critical: "Attention passengers. The platform is very crowded. Please move to less crowded areas and follow the instructions of railway staff.",
        },
        approaching: {
            moderate: "Attention passengers. A train is arriving. Please stand behind the yellow line and keep away from the platform edge.",
            critical: "Urgent. A train is arriving. Passengers, please step back from the platform edge immediately.",
        },
        at_platform: {
            moderate: "Attention passengers. Please let others get off the train before you board, and mind the gap between the train and the platform.",
            critical: "Attention passengers. Please do not rush or push while boarding. Allow passengers to get off first and mind the gap.",
        },
    },
    hi: { none: { moderate: "", critical: "" }, approaching: { moderate: "", critical: "" }, at_platform: { moderate: "", critical: "" } },
    kn: { none: { moderate: "", critical: "" }, approaching: { moderate: "", critical: "" }, at_platform: { moderate: "", critical: "" } },
};
const LANGS = [["en", "English", "en-IN"], ["hi", "हिन्दी", "hi-IN"], ["kn", "ಕನ್ನಡ", "kn-IN"]];

/* ---- pure helpers start ---- */
function thresholdCounts(cam) {
    const area = Number(cam.area);
    if (!area || area <= 0) return null;
    return { moderate: Math.ceil(area * Number(cam.moderate)), critical: Math.ceil(area * Number(cam.critical)) };
}

function buildPlatformConfig(cameras) {
    const lines = cameras.map((c) => {
        const area = Number(c.area) > 0 ? Number(c.area) : "None";
        return `    "${c.id}": {"platform": "${c.location}", "area_m2": ${area}, "moderate_density": ${Number(c.moderate)}, "critical_density": ${Number(c.critical)}},`;
    });
    return "PLATFORM_CONFIG = {\n" + lines.join("\n") + "\n}";
}

function buildMessages(en) {
    const body = STATES.map(([sk]) => {
        const inner = LEVELS.map(([lk]) => `        "${lk}": ${JSON.stringify(en[sk][lk])},`).join("\n");
        return `    "${sk}": {\n${inner}\n    },`;
    }).join("\n");
    return "MESSAGES = {\n" + body + "\n}";
}
/* ---- pure helpers end ---- */

function usePersisted(key, initial) {
    const [value, setValue] = useState(() => {
        try {
            const saved = localStorage.getItem(key);
            return saved ? JSON.parse(saved) : initial;
        } catch (e) { return initial; }
    });
    useEffect(() => {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    }, [key, value]);
    return [value, setValue];
}

function CopyBox({ text, label }) {
    const [msg, setMsg] = useState("");
    const copy = async () => {
        try { await navigator.clipboard.writeText(text); setMsg("Copied"); } catch (e) { setMsg("Copy failed: select the text below"); }
        setTimeout(() => setMsg(""), 2500);
    };
    return (
        <div className="ad-copy">
            <div className="ad-copy-head">
                <span>{label}</span>
                <button className="ad-btn" onClick={copy}>Copy</button>
                {msg && <small>{msg}</small>}
            </div>
            <pre>{text}</pre>
        </div>
    );
}

export default function AdminControls() {
    const [tab, setTab] = useState("station");
    const [station, setStation] = usePersisted("yl_admin_station", DEFAULT_STATION);
    const [cameras, setCameras] = usePersisted("yl_admin_cameras", DEFAULT_CAMERAS);
    const [guards, setGuards] = usePersisted("yl_admin_guards", DEFAULT_GUARDS);
    const [templates, setTemplates] = usePersisted("yl_admin_templates", DEFAULT_TEMPLATES);
    const [lang, setLang] = useState("en");
    const [backend, setBackend] = useState({ state: "checking", ms: null });

    const setSt = (k, v) => setStation((s) => ({ ...s, [k]: v }));
    const setCam = (i, patch) => setCameras((list) => list.map((c, k) => (k === i ? { ...c, ...patch } : c)));
    const setGuard = (i, patch) => setGuards((list) => list.map((g, k) => (k === i ? { ...g, ...patch } : g)));

    const addCamera = () => {
        const nums = cameras.map((c) => Number(String(c.id).replace(/\D/g, "")) || 0);
        const next = String(Math.max(0, ...nums) + 1).padStart(2, "0");
        setCameras((l) => [...l, { id: `CAM_${next}`, name: "New camera", location: "Platform 1", sourceType: "Video file", source: "", enabled: true, area: "", moderate: 0.3, critical: 0.6 }]);
    };
    const addGuard = () => setGuards((l) => [...l, { id: `G-${String(l.length + 20)}`, role: "Guard", shift: "Morning", location: "Platform 1", on: true }]);

    const setTemplate = (sk, lk, text) =>
        setTemplates((t) => ({ ...t, [lang]: { ...t[lang], [sk]: { ...t[lang][sk], [lk]: text } } }));

    const speak = (text) => {
        if (!text || !("speechSynthesis" in window)) return;
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = LANGS.find((l) => l[0] === lang)[2];
        window.speechSynthesis.speak(u);
    };

    const checkBackend = () => {
        setBackend({ state: "checking", ms: null });
        const t0 = performance.now();
        fetch(`${BACKEND}/alerts`)
            .then((r) => (r.ok ? setBackend({ state: "online", ms: Math.round(performance.now() - t0) }) : setBackend({ state: "offline", ms: null })))
            .catch(() => setBackend({ state: "offline", ms: null }));
    };
    useEffect(() => { checkBackend(); }, []);

    const onDuty = guards.filter((g) => g.on);
    const byLocation = PLACES.map((p) => [p, onDuty.filter((g) => g.location === p).length]).filter(([, n]) => n > 0);

    const TABS = [["station", "Station data"], ["cameras", "Cameras"], ["thresholds", "Thresholds"], ["guards", "Guards & allotment"], ["templates", "Announcements"], ["system", "System"]];

    return (
        <div className="ad-page">
            <div className="ad-head">
                <div>
                    <h2 className="ad-title">Admin controls</h2>
                    <p className="ad-sub">Station data, cameras, thresholds, guards, announcement wording and system status</p>
                </div>
                <span className="ad-demo">SAVED IN THIS BROWSER</span>
            </div>

            <div className="ad-tabs">
                {TABS.map(([k, label]) => (
                    <button key={k} className={"ad-tab" + (tab === k ? " ad-tab-on" : "")} onClick={() => setTab(k)}>{label}</button>
                ))}
            </div>

            {tab === "station" && (
                <div className="ad-panel">
                    <p className="ad-note">Entries, exits, crossovers and underground ways are sample numbers. Correct them with the real ones.</p>
                    <div className="ad-grid">
                        {[["name", "Station name"], ["code", "Station code"], ["zone", "Railway zone"], ["layoutImage", "Layout image path (in public/)"]].map(([k, label]) => (
                            <label key={k} className="ad-field"><span>{label}</span>
                                <input value={station[k]} onChange={(e) => setSt(k, e.target.value)} /></label>
                        ))}
                        {[["platforms", "Platforms"], ["entries", "Entries"], ["exits", "Exits"], ["crossovers", "Crossovers (foot overbridges)"], ["underground", "Underground ways"]].map(([k, label]) => (
                            <label key={k} className="ad-field"><span>{label}</span>
                                <input type="number" min="0" value={station[k]} onChange={(e) => setSt(k, Number(e.target.value))} /></label>
                        ))}
                    </div>
                    <button className="ad-btn" onClick={() => setStation(DEFAULT_STATION)}>Reset to defaults</button>
                </div>
            )}

            {tab === "cameras" && (
                <div className="ad-panel">
                    <p className="ad-note">
                        Assign each camera a location and a source. For the demo, use a video file name (a file you uploaded in the Live Monitor).
                        For a real camera, choose "RTSP stream" and enter its address.
                    </p>
                    <div className="ad-table-wrap">
                        <table className="ad-table">
                            <thead><tr><th>On</th><th>ID</th><th>Name</th><th>Location</th><th>Source type</th><th>Video file / stream address</th><th /></tr></thead>
                            <tbody>
                                {cameras.map((c, i) => (
                                    <tr key={i}>
                                        <td><input type="checkbox" checked={c.enabled} onChange={(e) => setCam(i, { enabled: e.target.checked })} /></td>
                                        <td><input className="ad-sm" value={c.id} onChange={(e) => setCam(i, { id: e.target.value })} /></td>
                                        <td><input value={c.name} onChange={(e) => setCam(i, { name: e.target.value })} /></td>
                                        <td><select value={c.location} onChange={(e) => setCam(i, { location: e.target.value })}>{PLACES.map((p) => <option key={p}>{p}</option>)}</select></td>
                                        <td><select value={c.sourceType} onChange={(e) => setCam(i, { sourceType: e.target.value })}><option>Video file</option><option>RTSP stream</option></select></td>
                                        <td><input className="ad-wide" placeholder={c.sourceType === "Video file" ? "e.g. 32_crowded_waiting.mp4" : "rtsp://user:password@address/stream"} value={c.source} onChange={(e) => setCam(i, { source: e.target.value })} /></td>
                                        <td><button className="ad-btn" onClick={() => setCameras((l) => l.filter((_, k) => k !== i))}>Remove</button></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <button className="ad-btn ad-btn-main" onClick={addCamera}>＋ Add camera</button>
                    <p className="ad-note">Camera passwords in stream addresses should not be shared or committed to your code.</p>
                </div>
            )}

            {tab === "thresholds" && (
                <div className="ad-panel">
                    <p className="ad-note">
                        A given crowd means different things on different platforms, so thresholds follow the visible floor area of each camera.
                        Enter the area in square metres and the density bands (people per m²). The counts show where Moderate and Critical begin.
                        With no area, the backend uses its default counts (Moderate from 6 people, Critical from 13). The density bands here are
                        placeholders; choose them from crowd-density references.
                    </p>
                    <div className="ad-table-wrap">
                        <table className="ad-table">
                            <thead><tr><th>Camera</th><th>Location</th><th>Visible area (m²)</th><th>Moderate (per m²)</th><th>Critical (per m²)</th><th>Moderate from</th><th>Critical from</th></tr></thead>
                            <tbody>
                                {cameras.map((c, i) => {
                                    const t = thresholdCounts(c);
                                    return (
                                        <tr key={i}>
                                            <td>{c.id}</td><td>{c.location}</td>
                                            <td><input className="ad-sm" type="number" min="0" value={c.area} onChange={(e) => setCam(i, { area: e.target.value })} /></td>
                                            <td><input className="ad-sm" type="number" step="0.05" min="0" value={c.moderate} onChange={(e) => setCam(i, { moderate: e.target.value })} /></td>
                                            <td><input className="ad-sm" type="number" step="0.05" min="0" value={c.critical} onChange={(e) => setCam(i, { critical: e.target.value })} /></td>
                                            <td>{t ? `${t.moderate} people` : "6 (default)"}</td>
                                            <td>{t ? `${t.critical} people` : "13 (default)"}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <CopyBox label="Paste this into backend main.py (replace PLATFORM_CONFIG), then restart the backend" text={buildPlatformConfig(cameras)} />
                </div>
            )}

            {tab === "guards" && (
                <div className="ad-panel">
                    <p className="ad-note">Staff are listed by ID and role only. Use IDs, not personal details.</p>
                    <div className="ad-summary">
                        <div className="ad-card"><span className="ad-num">{guards.length}</span><span className="ad-lab">On the roster</span></div>
                        <div className="ad-card"><span className="ad-num" style={{ color: "#22c55e" }}>{onDuty.length}</span><span className="ad-lab">On duty</span></div>
                        <div className="ad-card"><span className="ad-num">{byLocation.length}</span><span className="ad-lab">Locations covered</span></div>
                    </div>
                    <div className="ad-table-wrap">
                        <table className="ad-table">
                            <thead><tr><th>On duty</th><th>ID</th><th>Role</th><th>Shift</th><th>Allotted to</th><th /></tr></thead>
                            <tbody>
                                {guards.map((g, i) => (
                                    <tr key={i}>
                                        <td><input type="checkbox" checked={g.on} onChange={(e) => setGuard(i, { on: e.target.checked })} /></td>
                                        <td><input className="ad-sm" value={g.id} onChange={(e) => setGuard(i, { id: e.target.value })} /></td>
                                        <td><select value={g.role} onChange={(e) => setGuard(i, { role: e.target.value })}>{["Guard", "RPF", "Medical", "Technician", "Fire safety"].map((r) => <option key={r}>{r}</option>)}</select></td>
                                        <td><select value={g.shift} onChange={(e) => setGuard(i, { shift: e.target.value })}>{["Morning", "Afternoon", "Night"].map((s) => <option key={s}>{s}</option>)}</select></td>
                                        <td><select value={g.location} onChange={(e) => setGuard(i, { location: e.target.value })}>{PLACES.map((p) => <option key={p}>{p}</option>)}</select></td>
                                        <td><button className="ad-btn" onClick={() => setGuards((l) => l.filter((_, k) => k !== i))}>Remove</button></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <button className="ad-btn ad-btn-main" onClick={addGuard}>＋ Add staff</button>
                    <h4 className="ad-h4">Allotment now (on duty)</h4>
                    <div className="ad-chips">
                        {byLocation.length ? byLocation.map(([p, n]) => <span key={p} className="ad-chip">{p}: {n}</span>) : <span className="ad-note">Nobody is on duty.</span>}
                    </div>
                </div>
            )}

            {tab === "templates" && (
                <div className="ad-panel">
                    <p className="ad-note">
                        The wording read out for each train status and crowd level. The operator still confirms before anything is spoken.
                        Hindi and Kannada are empty: add translations and have a fluent speaker check them. Your browser's voice can preview them,
                        but the backend's speech engine needs a matching voice installed to speak them.
                    </p>
                    <div className="ad-langs">
                        {LANGS.map(([k, label]) => (
                            <button key={k} className={"ad-tab" + (lang === k ? " ad-tab-on" : "")} onClick={() => setLang(k)}>{label}</button>
                        ))}
                    </div>
                    {STATES.map(([sk, slabel]) => (
                        <div key={sk} className="ad-tpl-group">
                            <h4 className="ad-h4">{slabel}</h4>
                            {LEVELS.map(([lk, llabel]) => (
                                <div key={lk} className="ad-tpl">
                                    <span>{llabel}</span>
                                    <textarea rows={2} value={templates[lang][sk][lk]} onChange={(e) => setTemplate(sk, lk, e.target.value)} />
                                    <button className="ad-btn" onClick={() => speak(templates[lang][sk][lk])}>▶ Preview</button>
                                </div>
                            ))}
                        </div>
                    ))}
                    <button className="ad-btn" onClick={() => setTemplates(DEFAULT_TEMPLATES)}>Reset all wording</button>
                    <CopyBox label="English wording as backend code (replace MESSAGES in announcer.py, then restart the backend)" text={buildMessages(templates.en)} />
                </div>
            )}

            {tab === "system" && (
                <div className="ad-panel">
                    <div className="ad-status">
                        <span>Backend ({BACKEND})</span>
                        <strong style={{ color: backend.state === "online" ? "#22c55e" : backend.state === "offline" ? "#ef4444" : "#f59e0b" }}>
                            {backend.state === "online" ? `Online · ${backend.ms} ms` : backend.state === "offline" ? "Offline" : "Checking…"}
                        </strong>
                        <button className="ad-btn" onClick={checkBackend}>Check again</button>
                    </div>
                    <h4 className="ad-h4">Current system settings (set in the backend code)</h4>
                    <table className="ad-table ad-table-small">
                        <tbody>
                            <tr><td>Frames processed</td><td>every 3rd frame</td></tr>
                            <tr><td>Detection confidence</td><td>0.25</td></tr>
                            <tr><td>Alert log window (Live Monitor)</td><td>30 seconds, average and peak</td></tr>
                            <tr><td>Announcements per train status</td><td>at most 2</td></tr>
                            <tr><td>Wait before prompting again</td><td>30 seconds</td></tr>
                            <tr><td>Announcement window before arrival</td><td>5 minutes</td></tr>
                            <tr><td>Counting</td><td>everyone in the frame</td></tr>
                        </tbody>
                    </table>
                    <h4 className="ad-h4">Recent system log (demo)</h4>
                    <ul className="ad-log">
                        <li><b>08:00</b> Backend started, model loaded</li>
                        <li><b>08:02</b> CAM_01 connected</li>
                        <li><b>08:02</b> CAM_02 connected</li>
                        <li><b>08:42</b> Critical crowd on Platform 2, operator prompted</li>
                        <li><b>14:25</b> CAM_02 went offline, restarted after 25 min</li>
                    </ul>
                </div>
            )}
        </div>
    );
}
