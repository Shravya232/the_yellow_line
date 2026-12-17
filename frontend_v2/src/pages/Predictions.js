import React, { useState, useEffect } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, ReferenceLine } from "recharts";
import { BACKEND } from "../config";
import "./Predictions.css";

/* ---- pure helpers start ---- */
const LEVELS = {
    low: { label: "LOW", color: "#22c55e" },
    moderate: { label: "MODERATE", color: "#f59e0b" },
    critical: { label: "CRITICAL", color: "#ef4444" },
};
const GUARDS_FOR = { moderate: 2, critical: 4 };

function levelOf(v) {
    const n = Math.round(v);
    if (n <= 5) return "low";
    if (n <= 12) return "moderate";
    return "critical";
}

function hourOf(label) {                       // "6AM" -> 6, "1PM" -> 13
    const m = /^(\d+)(AM|PM)$/.exec(label);
    if (!m) return null;
    let h = Number(m[1]) % 12;
    if (m[2] === "PM") h += 12;
    return h;
}

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hh = (h) => `${String(h).padStart(2, "0")}:00`;

function dayInfo(dateStr, specialDays, weekendFactor) {
    const special = specialDays.find((s) => s.date === dateStr);
    if (special) return { kind: "special", name: special.name, factor: Number(special.factor) || 1 };
    const [y, m, d] = dateStr.split("-").map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    if (dow === 0 || dow === 6) return { kind: "weekend", name: "Weekend", factor: weekendFactor };
    return { kind: "weekday", name: "Weekday", factor: 1 };
}

// Group neighbouring busy hours into windows
function buildWindows(series) {
    const out = [];
    let cur = null;
    series.forEach(({ hour, value }) => {
        const lvl = levelOf(value);
        if (lvl === "low") { if (cur) { out.push(cur); cur = null; } return; }
        if (!cur) cur = { from: hour, to: hour + 1, level: lvl, peak: value };
        else {
            cur.to = hour + 1;
            cur.peak = Math.max(cur.peak, value);
            if (lvl === "critical") cur.level = "critical";
        }
    });
    if (cur) out.push(cur);
    return out;
}
/* ---- pure helpers end ---- */

const FALLBACK = [3, 6, 9, 8, 4, 3, 5, 4, 3, 4, 6, 9, 10, 8, 5, 3].map((d, i) => ({ hour: 6 + i, density: d }));
const FALLBACK_PLATFORMS = [
    { platform: "Platform 1", risk_level: "moderate", peak_count: 10, total_events: 0 },
    { platform: "Platform 2", risk_level: "critical", peak_count: 14, total_events: 0 },
    { platform: "Platform 3", risk_level: "low", peak_count: 8, total_events: 0 },
];

// Assumed values: replace them once real data exists. Dates for 2026 festivals were checked online; keep checking before use.
const DEFAULT_SPECIAL = [
    { date: "2026-11-01", name: "Karnataka Rajyotsava", factor: 1.2 },
    { date: "2026-11-08", name: "Deepavali", factor: 1.5 },
    { date: "2026-12-25", name: "Christmas", factor: 1.3 },
    { date: "2026-12-31", name: "New Year's Eve", factor: 1.4 },
];
const DEFAULT_ASSUMPTIONS = { weekend: 1.2, ticket: 1.0 };

const ACTIONS = {
    moderate: [
        "Keep guards on standby near the stairs and the platform edge.",
        "Prepare the train-approaching announcement.",
        "Watch this platform on the Live Monitor.",
    ],
    critical: [
        "Place extra guards before the window starts.",
        "Control the flow at entries and foot overbridges.",
        "Announce platform changes early and confirm every train-approaching announcement.",
        "Consider holding back entry to the platform at the peak minutes.",
    ],
};

function usePersisted(key, initial) {
    const [value, setValue] = useState(() => {
        try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : initial; } catch (e) { return initial; }
    });
    useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ } }, [key, value]);
    return [value, setValue];
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function Predictions() {
    const today = new Date();
    const [base, setBase] = useState(FALLBACK);
    const [platforms, setPlatforms] = useState(FALLBACK_PLATFORMS);
    const [online, setOnline] = useState(null);
    const [platform, setPlatform] = useState("All");
    const [date, setDate] = useState(ymd(today));
    const [month, setMonth] = useState({ y: today.getFullYear(), m: today.getMonth() });
    const [assume, setAssume] = usePersisted("yl_pred_assumptions", DEFAULT_ASSUMPTIONS);
    const [special, setSpecial] = usePersisted("yl_pred_special", DEFAULT_SPECIAL);
    const [form, setForm] = useState({ date: "", name: "", factor: 1.3 });

    useEffect(() => {
        fetch(`${BACKEND}/predictions`)
            .then((r) => r.json())
            .then((d) => {
                const rows = (d.predictions || []).map((p) => ({ hour: hourOf(p.hour), density: Number(p.density) })).filter((p) => p.hour !== null);
                if (rows.length) { setBase(rows); setOnline(true); } else setOnline(false);
            })
            .catch(() => setOnline(false));
        fetch(`${BACKEND}/platform-summary`)
            .then((r) => r.json())
            .then((d) => { if ((d.summary || []).length) setPlatforms(d.summary); })
            .catch(() => { /* keep the sample */ });
    }, []);

    // Platform factor from the event log: that platform's peak compared with the average peak
    const meanPeak = platforms.reduce((a, p) => a + p.peak_count, 0) / Math.max(1, platforms.length);
    const platformFactor = (name) => {
        if (name === "All") return 1;
        const p = platforms.find((x) => x.platform === name);
        return p && meanPeak ? p.peak_count / meanPeak : 1;
    };

    const info = dayInfo(date, special, assume.weekend);
    const factorFor = (dateStr) => dayInfo(dateStr, special, assume.weekend).factor * Number(assume.ticket) * platformFactor(platform);

    const series = base.filter((b) => b.hour >= 6 && b.hour <= 21)
        .map((b) => ({ hour: b.hour, label: hh(b.hour), value: Math.round(b.density * factorFor(date) * 10) / 10 }));
    const peak = series.reduce((m, s) => Math.max(m, s.value), 0);
    const windows = buildWindows(series);
    const baseMax = base.reduce((m, b) => Math.max(m, b.density), 0);

    // Calendar
    const first = new Date(month.y, month.m, 1);
    const offset = (first.getDay() + 6) % 7;                       // week starts on Monday
    const daysIn = new Date(month.y, month.m + 1, 0).getDate();
    const cells = [...Array(offset).fill(null), ...Array.from({ length: daysIn }, (_, i) => i + 1)];
    const shiftMonth = (delta) => setMonth(({ y, m }) => { const d = new Date(y, m + delta, 1); return { y: d.getFullYear(), m: d.getMonth() }; });

    const addSpecial = (e) => {
        e.preventDefault();
        if (!form.date || !form.name.trim()) return;
        setSpecial((l) => [...l.filter((s) => s.date !== form.date), { ...form, factor: Number(form.factor) || 1 }].sort((a, b) => a.date.localeCompare(b.date)));
        setForm({ date: "", name: "", factor: 1.3 });
    };

    // Quieter platform for the "move trains" suggestion
    const quieter = [...platforms].sort((a, b) => a.peak_count - b.peak_count)[0];

    return (
        <div className="pred-page">
            <div className="pred-head">
                <div>
                    <h2 className="pred-title">Crowd Predictions</h2>
                    <p className="pred-sub">Expected crowd by hour, with day-type adjustments and suggested actions</p>
                </div>
                <span className="pred-chip">
                    {online === false ? "BACKEND OFFLINE: BUILT-IN SAMPLE" : "DEMO HISTORY: SYNTHETIC + TEST-VIDEO EVENTS"}
                </span>
            </div>

            <div className="pred-controls">
                <label>Platform
                    <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
                        <option>All</option>
                        {platforms.map((p) => <option key={p.platform}>{p.platform}</option>)}
                    </select>
                </label>
                <label>Date <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
                <span className="pred-daytype" style={{ borderColor: info.kind === "special" ? "#ef4444" : info.kind === "weekend" ? "#f59e0b" : "#374151" }}>
                    {info.name} · ×{(info.factor).toFixed(2)}
                </span>
            </div>

            <div className="pred-summary">
                <div className="pred-card"><span className="pred-num" style={{ color: LEVELS[levelOf(peak)].color }}>{Math.round(peak)}</span><span className="pred-lab">Highest expected count</span></div>
                <div className="pred-card"><span className="pred-num">{windows.length}</span><span className="pred-lab">Busy windows</span></div>
                <div className="pred-card"><span className="pred-num" style={{ fontSize: 18 }}>{windows.length ? windows.map((w) => `${hh(w.from)}–${hh(w.to)}`).join(", ") : "None"}</span><span className="pred-lab">When to be ready</span></div>
            </div>

            <div className="pred-box">
                <p className="pred-box-title">Expected crowd by hour · {platform} · {date}</p>
                <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={series} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                        <XAxis dataKey="label" tick={{ fill: "#9ca3af", fontSize: 11 }} />
                        <YAxis tick={{ fill: "#9ca3af", fontSize: 12 }} domain={[0, (max) => Math.max(15, Math.ceil(max))]} />
                        <Tooltip contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8 }} labelStyle={{ color: "#f9fafb" }} itemStyle={{ color: "#9ca3af" }} />
                        <ReferenceLine y={5.5} stroke="#22c55e" strokeDasharray="4 4" />
                        <ReferenceLine y={12.5} stroke="#ef4444" strokeDasharray="4 4" />
                        <Bar dataKey="value" name="Expected people" radius={[4, 4, 0, 0]}>
                            {series.map((s, i) => <Cell key={i} fill={LEVELS[levelOf(s.value)].color} />)}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
                <div className="pred-legend">
                    <span><i style={{ background: "#22c55e" }} />Low (0–5)</span>
                    <span><i style={{ background: "#f59e0b" }} />Moderate (6–12)</span>
                    <span><i style={{ background: "#ef4444" }} />Critical (13+)</span>
                </div>
            </div>

            <div className="pred-two">
                <div className="pred-box">
                    <div className="pred-cal-head">
                        <button className="pred-btn" onClick={() => shiftMonth(-1)}>‹</button>
                        <strong>{MONTHS[month.m]} {month.y}</strong>
                        <button className="pred-btn" onClick={() => shiftMonth(1)}>›</button>
                    </div>
                    <div className="pred-cal">
                        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d} className="pred-cal-dow">{d}</span>)}
                        {cells.map((day, i) => {
                            if (!day) return <span key={`e${i}`} />;
                            const ds = `${month.y}-${String(month.m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                            const lvl = levelOf(baseMax * factorFor(ds));
                            const di = dayInfo(ds, special, assume.weekend);
                            return (
                                <button key={ds} title={`${ds} · ${di.name} · ${LEVELS[lvl].label}`}
                                    className={"pred-day" + (ds === date ? " pred-day-sel" : "")}
                                    style={{ background: LEVELS[lvl].color + "33", borderColor: LEVELS[lvl].color }}
                                    onClick={() => setDate(ds)}>
                                    <span>{day}</span>
                                    {di.kind === "special" && <small>★</small>}
                                </button>
                            );
                        })}
                    </div>
                    <p className="pred-note">Colour = highest expected crowd that day for the selected platform. ★ marks a special day.</p>
                </div>

                <div className="pred-box">
                    <p className="pred-box-title">What changes the prediction (assumed factors)</p>
                    <div className="pred-assume">
                        <label>Weekend factor <input type="number" step="0.05" min="0.5" max="3" value={assume.weekend} onChange={(e) => setAssume({ ...assume, weekend: Number(e.target.value) })} /></label>
                        <label>Ticket-sales factor <input type="number" step="0.05" min="0.5" max="3" value={assume.ticket} onChange={(e) => setAssume({ ...assume, ticket: Number(e.target.value) })} /></label>
                    </div>
                    <p className="pred-note">These are assumptions, not measurements. Set the ticket factor by hand until ticket data is connected (for example 1.2 when bookings are 20% above normal). Platform differences come from the event log.</p>

                    <p className="pred-box-title" style={{ marginTop: 14 }}>Special days</p>
                    <ul className="pred-special">
                        {special.map((s) => (
                            <li key={s.date}>
                                <span>{s.date} · {s.name} · ×{Number(s.factor).toFixed(2)}</span>
                                <button className="pred-btn" onClick={() => setSpecial((l) => l.filter((x) => x.date !== s.date))}>Remove</button>
                            </li>
                        ))}
                    </ul>
                    <form className="pred-form" onSubmit={addSpecial}>
                        <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                        <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                        <input type="number" step="0.05" min="0.5" max="3" value={form.factor} onChange={(e) => setForm({ ...form, factor: e.target.value })} />
                        <button className="pred-btn pred-btn-main" type="submit">Add</button>
                    </form>
                </div>
            </div>

            <div className="pred-box">
                <p className="pred-box-title">Suggested actions for {date} · {platform}</p>
                {info.kind !== "weekday" && (
                    <p className="pred-tip">
                        {info.kind === "special" ? `${info.name}: ` : "Weekend: "}
                        expect heavier travel than a normal day. Plan extra staff for the whole day and put a crowd advisory on the station displays.
                    </p>
                )}
                {windows.length === 0 && <p className="pred-muted">No busy window expected. Routine monitoring is enough.</p>}
                {windows.map((w) => (
                    <div key={w.from} className="pred-window" style={{ borderColor: LEVELS[w.level].color }}>
                        <div className="pred-window-head">
                            <strong>{hh(w.from)} – {hh(w.to)}</strong>
                            <span className="pred-level" style={{ color: LEVELS[w.level].color, borderColor: LEVELS[w.level].color }}>{LEVELS[w.level].label}</span>
                            <span className="pred-muted">peak about {Math.round(w.peak)} people · suggested guards {GUARDS_FOR[w.level]}</span>
                        </div>
                        <ul>{ACTIONS[w.level].map((a) => <li key={a}>{a}</li>)}</ul>
                    </div>
                ))}
                {platform !== "All" && platformFactor(platform) > 1.1 && quieter && quieter.platform !== platform && (
                    <p className="pred-tip">{platform} is busier than average. If the timetable allows, move some arrivals to {quieter.platform}, which sees less crowding.</p>
                )}
            </div>

            <div className="pred-box">
                <p className="pred-box-title">Platform-wise risk summary (from the event log)</p>
                <table className="pred-table">
                    <thead><tr><th>Platform</th><th>Risk level</th><th>Highest count</th><th>Crowd events</th><th>Share of average</th></tr></thead>
                    <tbody>
                        {platforms.map((p) => (
                            <tr key={p.platform}>
                                <td>{p.platform}</td>
                                <td><span className="pred-level" style={{ color: LEVELS[p.risk_level].color, borderColor: LEVELS[p.risk_level].color }}>{LEVELS[p.risk_level].label}</span></td>
                                <td>{p.peak_count}</td><td>{p.total_events}</td>
                                <td>{meanPeak ? `${Math.round((p.peak_count / meanPeak) * 100)}%` : "–"}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <p className="pred-note">Expected crowd = average hourly peak from the event log × platform share × day factor × ticket factor. The history is a synthetic baseline plus events from test videos, so it shows how the pipeline works and is not a forecast of the real station. A month of recorded data is needed for real patterns.</p>
            </div>
        </div>
    );
}