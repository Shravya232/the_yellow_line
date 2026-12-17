import React, { useState, useEffect } from "react";
import "./StationOverview.css";

/* ------------------------------------------------------------------
   SAMPLE DATA - replace with the real station details.
   Only the 4 demo cameras (CAM_01 to CAM_04) are assigned; everything
   else shows as "not monitored". Later this comes from the Admin page
   and the backend.
------------------------------------------------------------------- */
const STATION_NAME = "KSR Bengaluru (Majestic)";
const GUARDS_ON_DUTY = 16;                      // sample number

// Station layout: put your image in frontend_v2/public/ with this name.
// For a video instead, set LAYOUT_VIDEO to e.g. "/station_layout.mp4".
const LAYOUT_IMAGE = "/station_layout.png";
const LAYOUT_VIDEO = "";

const LOCATIONS = [
    { id: "P1", type: "platform", name: "Platform 1", cameras: ["CAM_02"], base: 7 },
    { id: "P2", type: "platform", name: "Platform 2", cameras: ["CAM_01"], base: 15 },
    { id: "P3", type: "platform", name: "Platform 3", cameras: ["CAM_03"], base: 4 },
    { id: "P4", type: "platform", name: "Platform 4", cameras: [], base: 0 },
    { id: "P5", type: "platform", name: "Platform 5", cameras: [], base: 0 },
    { id: "P6", type: "platform", name: "Platform 6", cameras: [], base: 0 },
    { id: "P7", type: "platform", name: "Platform 7", cameras: [], base: 0 },
    { id: "P8", type: "platform", name: "Platform 8", cameras: [], base: 0 },
    { id: "P9", type: "platform", name: "Platform 9", cameras: [], base: 0 },
    { id: "P10", type: "platform", name: "Platform 10", cameras: [], base: 0 },
    { id: "EN1", type: "entry", name: "Entry 1 (Main)", cameras: [], base: 0 },
    { id: "EN2", type: "entry", name: "Entry 2", cameras: [], base: 0 },
    { id: "EN3", type: "entry", name: "Entry 3", cameras: [], base: 0 },
    { id: "EX1", type: "exit", name: "Exit 1", cameras: [], base: 0 },
    { id: "EX2", type: "exit", name: "Exit 2", cameras: [], base: 0 },
    { id: "EX3", type: "exit", name: "Exit 3", cameras: [], base: 0 },
    { id: "CR1", type: "crossover", name: "Foot overbridge 1", cameras: ["CAM_04"], base: 9 },
    { id: "CR2", type: "crossover", name: "Foot overbridge 2", cameras: [], base: 0 },
    { id: "UG1", type: "underground", name: "Subway 1", cameras: [], base: 0 },
];

const GROUPS = [
    ["platform", "Platforms"],
    ["entry", "Entries"],
    ["exit", "Exits"],
    ["crossover", "Crossovers"],
    ["underground", "Underground ways"],
];

const LEVELS = {
    low: { label: "LOW", color: "#22c55e", bg: "#052e16" },
    moderate: { label: "MODERATE", color: "#f59e0b", bg: "#2d1d02" },
    critical: { label: "CRITICAL", color: "#ef4444", bg: "#2d0606" },
};

const ACTIONS = {
    low: "Routine monitoring. No action needed.",
    moderate: "Station staff to observe the area. Prepare an announcement if a train is approaching.",
    critical: "Deploy additional staff now and control the crowd at entry points. Announcement on operator confirmation.",
    none: "Not monitored. Assign a camera to this location (Admin, camera management).",
};

const GUARDS_FOR = { low: 1, moderate: 2, critical: 4, none: 1 };

function levelOf(n) {
    if (n <= 5) return "low";
    if (n <= 12) return "moderate";
    return "critical";
}

export default function StationOverview() {
    const [counts, setCounts] = useState(() =>
        Object.fromEntries(LOCATIONS.map((l) => [l.id, l.base]))
    );
    const [selectedId, setSelectedId] = useState("P2");
    const [layoutMissing, setLayoutMissing] = useState(false);
    const [layoutOpen, setLayoutOpen] = useState(false);

    // Demo only: small random movement so the page feels live.
    // When the backend exposes per-camera density, replace this with a fetch.
    useEffect(() => {
        const t = setInterval(() => {
            setCounts((prev) => {
                const next = { ...prev };
                LOCATIONS.forEach((l) => {
                    if (l.cameras.length) {
                        const delta = Math.floor(Math.random() * 5) - 2;
                        next[l.id] = Math.max(0, Math.min(l.base + 8, prev[l.id] + delta));
                    }
                });
                return next;
            });
        }, 4000);
        return () => clearInterval(t);
    }, []);

    const rows = LOCATIONS.map((l) => {
        const monitored = l.cameras.length > 0;
        const persons = monitored ? counts[l.id] : null;
        const level = monitored ? levelOf(persons) : "none";
        return { ...l, monitored, persons, level, guards: GUARDS_FOR[level] };
    });

    const countOf = (type) => rows.filter((r) => r.type === type).length;
    const totalCameras = rows.reduce((a, r) => a + r.cameras.length, 0);
    const monitoredCount = rows.filter((r) => r.monitored).length;
    const guardsSuggested = rows.reduce((a, r) => a + r.guards, 0);
    const selected = rows.find((r) => r.id === selectedId) || rows[0];
    const sel = LEVELS[selected.level];

    return (
        <div className="so-page">
            <div className="so-head">
                <div>
                    <h2 className="so-title">Station Overview</h2>
                    <p className="so-sub">{STATION_NAME}</p>
                </div>
                <span className="so-demo">DEMO DATA</span>
            </div>

            <div className="so-summary">
                {[
                    ["Platforms", countOf("platform")],
                    ["Entries", countOf("entry")],
                    ["Exits", countOf("exit")],
                    ["Crossovers", countOf("crossover")],
                    ["Underground ways", countOf("underground")],
                    ["Cameras", totalCameras],
                ].map(([label, value]) => (
                    <div key={label} className="so-sum-card">
                        <span className="so-sum-value">{value}</span>
                        <span className="so-sum-label">{label}</span>
                    </div>
                ))}
            </div>

            <section className="so-layout">
                <h3 className="so-group-title">Station layout</h3>
                {LAYOUT_VIDEO ? (
                    <video className="so-layout-media" src={LAYOUT_VIDEO} controls muted loop playsInline />
                ) : layoutMissing ? (
                    <div className="so-layout-empty">
                        Add your station layout image as <code>public/station_layout.png</code> and refresh this page.
                    </div>
                ) : (
                    <img className="so-layout-media so-layout-click" src={LAYOUT_IMAGE} alt="Station layout"
                        title="Click to enlarge"
                        onError={() => setLayoutMissing(true)} onClick={() => setLayoutOpen(true)} />
                )}
            </section>

            {layoutOpen && (
                <div className="so-modal" onClick={() => setLayoutOpen(false)}>
                    <img src={LAYOUT_IMAGE} alt="Station layout" />
                    <span className="so-modal-hint">Click anywhere to close</span>
                </div>
            )}

            <div className="so-body">
                <div className="so-left">
                    {GROUPS.map(([type, title]) => (
                        <section key={type} className="so-group">
                            <h3 className="so-group-title">{title}</h3>
                            <div className="so-grid">
                                {rows.filter((r) => r.type === type).map((r) => {
                                    const lv = LEVELS[r.level];
                                    return (
                                        <button key={r.id}
                                            className={"so-loc" + (r.id === selected.id ? " so-loc-active" : "")}
                                            style={r.monitored ? { borderColor: r.id === selected.id ? lv.color : undefined } : undefined}
                                            onClick={() => setSelectedId(r.id)}>
                                            <span className="so-loc-name">{r.name}</span>
                                            {r.monitored ? (
                                                <>
                                                    <span className="so-loc-count" style={{ color: lv.color }}>
                                                        {r.persons} <small>persons</small>
                                                    </span>
                                                    <span className="so-chip" style={{ color: lv.color, borderColor: lv.color }}>{lv.label}</span>
                                                </>
                                            ) : (
                                                <span className="so-loc-none">No camera</span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>
                    ))}
                </div>

                <aside className="so-right">
                    <div className="so-detail" style={selected.monitored ? { borderColor: sel.color } : undefined}>
                        <p className="so-detail-type">{selected.type.toUpperCase()}</p>
                        <h3 className="so-detail-name">{selected.name}</h3>

                        {selected.monitored ? (
                            <div className="so-detail-dens" style={{ background: sel.bg, borderColor: sel.color }}>
                                <span style={{ color: sel.color, fontWeight: 700 }}>● {sel.label}</span>
                                <span style={{ color: sel.color, fontSize: 22, fontWeight: 700 }}>
                                    {selected.persons} <small style={{ fontSize: 12 }}>persons</small>
                                </span>
                            </div>
                        ) : (
                            <p className="so-muted">Current density unavailable.</p>
                        )}

                        <h4 className="so-h4">Cameras ({selected.cameras.length})</h4>
                        {selected.cameras.length ? (
                            <ul className="so-cams">
                                {selected.cameras.map((c) => (
                                    <li key={c}><span>{c}</span><span className="so-online">● Online</span></li>
                                ))}
                            </ul>
                        ) : (
                            <p className="so-muted">No cameras assigned.</p>
                        )}

                        <h4 className="so-h4">Action needed</h4>
                        <p className="so-text">{ACTIONS[selected.level]}</p>

                        <h4 className="so-h4">Suggested guards here</h4>
                        <p className="so-text"><strong>{selected.guards}</strong></p>
                    </div>

                    <div className="so-guards">
                        <h4 className="so-h4" style={{ marginTop: 0 }}>Guard allocation</h4>
                        <div className="so-guard-row"><span>Suggested in total</span><strong>{guardsSuggested}</strong></div>
                        <div className="so-guard-row"><span>On duty (sample)</span><strong>{GUARDS_ON_DUTY}</strong></div>
                        <div className="so-guard-row">
                            <span>Status</span>
                            <strong style={{ color: guardsSuggested > GUARDS_ON_DUTY ? "#ef4444" : "#22c55e" }}>
                                {guardsSuggested > GUARDS_ON_DUTY
                                    ? `Short by ${guardsSuggested - GUARDS_ON_DUTY}`
                                    : "Enough"}
                            </strong>
                        </div>
                        <p className="so-muted" style={{ marginTop: 8 }}>
                            Monitored locations: {monitoredCount} of {rows.length}
                        </p>
                    </div>
                </aside>
            </div>
        </div>
    );
}