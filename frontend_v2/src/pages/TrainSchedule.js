import React, { useState } from "react";
import "./TrainSchedule.css";
import { PLATFORMS, APPROACH_MIN, ANNOUNCE_WINDOW_MIN, fmt, useScheduleClock } from "../ScheduleContext";

const PHASE_TEXT = {
    scheduled: "Scheduled", approaching: "Approaching", at_platform: "At platform",
    departing: "Departing", departed: "Departed",
};
const PHASE_COLOR = { approaching: "#f59e0b", at_platform: "#ef4444", departing: "#22c55e" };
const APPROACH_MSG = "Attention passengers. A train is arriving. Please stand behind the yellow line and keep away from the platform edge.";

export default function TrainSchedule() {
    const { simSec, setSimSec, playing, setPlaying, speed, setSpeed, rows, platformStates } = useScheduleClock();
    const [selectedId, setSelectedId] = useState(null);

    const simMin = simSec / 60;
    const hh = String(Math.floor(simSec / 3600)).padStart(2, "0");
    const mm = String(Math.floor((simSec % 3600) / 60)).padStart(2, "0");
    const ss = String(Math.floor(simSec % 60)).padStart(2, "0");

    const onBoard = rows.filter((r) => r.x !== null);
    const windowOpen = rows.filter((r) => r.phase === "approaching" && r.minutesTo <= ANNOUNCE_WINDOW_MIN);
    const selected = rows.find((r) => r.id === selectedId) || null;
    const p2 = platformStates[2].state;      // Platform 2 is the platform of the demo camera (CAM_01)

    const rowY = (p) => 70 + (p - 1) * 46;
    const jumpTo = (tr) => {
        setSimSec((tr.arr + tr.delay - APPROACH_MIN + 1) * 60);
        setPlaying(true);
    };

    return (
        <div className="ts-page">
            <div className="ts-head">
                <div>
                    <h2 className="ts-title">Train Schedule</h2>
                    <p className="ts-sub">KSR Bengaluru (SBC) · control-room view</p>
                </div>
                <span className="ts-demo">SIMULATED SCHEDULE</span>
            </div>

            <div className="ts-controls">
                <div className="ts-clock">{hh}:{mm}<small>:{ss}</small></div>
                <button className="ts-btn" onClick={() => setPlaying((p) => !p)}>{playing ? "⏸ Pause" : "▶ Play"}</button>
                <label className="ts-speed">Speed
                    <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                        <option value={1}>x1 (real time)</option>
                        <option value={30}>x30</option>
                        <option value={60}>x60</option>
                        <option value={120}>x120</option>
                    </select>
                </label>
                <button className="ts-btn" onClick={() => {
                    const next = rows.find((r) => r.arr + r.delay > simMin + APPROACH_MIN) || rows[0];
                    jumpTo(next);
                }}>⏭ Next arrival</button>
                <span className="ts-p2">Platform 2 status: <strong className={"ts-p2-" + p2}>{p2.replace("_", " ").toUpperCase()}</strong></span>
            </div>

            {windowOpen.length > 0 && (
                <div className="ts-banner">
                    <strong>📢 Announcement window open</strong>
                    {windowOpen.map((r) => (
                        <p key={r.id}>
                            {r.id} {r.name} arrives at Platform {r.platform} in {Math.max(1, Math.ceil(r.minutesTo))} min.
                            Suggested announcement: “{APPROACH_MSG}”
                        </p>
                    ))}
                </div>
            )}

            <div className="ts-board-wrap">
                <svg viewBox="0 0 1200 560" className="ts-board" role="img" aria-label="Platform and track diagram">
                    <rect x="470" y="14" width="340" height="26" fill="none" stroke="#38bdf8" strokeWidth="1.5" />
                    <text x="640" y="32" textAnchor="middle" className="ts-station">KSR BENGALURU · SBC</text>

                    {Array.from({ length: PLATFORMS }, (_, k) => k + 1).map((p) => {
                        const y = rowY(p);
                        const occupied = rows.some((r) => r.platform === p && r.phase === "at_platform");
                        return (
                            <g key={p}>
                                {/* platform = darker band, track = lighter line */}
                                <rect x="0" y={y + 9} width="1200" height="14" fill="#05070a" />
                                <rect x="470" y={y + 9} width="340" height="14" fill="#10161d" />
                                <line x1="0" y1={y} x2="1200" y2={y} stroke="#6ee7a8" strokeWidth="2" opacity="0.75" />
                                {occupied && <line x1="480" y1={y} x2="800" y2={y} stroke="#ef4444" strokeWidth="4" />}
                                <rect x="4" y={y - 12} width="46" height="20" fill="#0b0f14" stroke="#38bdf8" strokeWidth="1" />
                                <text x="27" y={y + 3} textAnchor="middle" className="ts-pf">PF {p}</text>
                            </g>
                        );
                    })}

                    {onBoard.map((r) => {
                        const y = rowY(r.platform);
                        const isSel = r.id === selectedId;
                        return (
                            <g key={r.id} transform={`translate(${r.x},${y})`} className="ts-train" onClick={() => setSelectedId(r.id)}>
                                <title>{`${r.id} ${r.name} · Platform ${r.platform} · ${PHASE_TEXT[r.phase]}`}</title>
                                <rect x="-50" y="-10" width="100" height="20" rx="4" fill={PHASE_COLOR[r.phase]}
                                    stroke={isSel ? "#38bdf8" : "#0b0f14"} strokeWidth={isSel ? 3 : 1} />
                                <text x="0" y="4" textAnchor="middle" className="ts-train-no">{r.id}</text>
                            </g>
                        );
                    })}
                </svg>
                <div className="ts-legend">
                    <span><i style={{ background: "#f59e0b" }} />Approaching</span>
                    <span><i style={{ background: "#ef4444" }} />At platform (track occupied)</span>
                    <span><i style={{ background: "#22c55e" }} />Departing</span>
                    <span className="ts-legend-note">Dark bands are platforms; light lines are tracks. Click a train.</span>
                </div>
            </div>

            <div className="ts-detail">
                {selected ? (
                    <>
                        <div className="ts-detail-head">
                            <h3>{selected.id} · {selected.name}</h3>
                            <span className="ts-pill" style={{ borderColor: PHASE_COLOR[selected.phase] || "#6b7280", color: PHASE_COLOR[selected.phase] || "#9ca3af" }}>
                                {PHASE_TEXT[selected.phase]}
                            </span>
                        </div>
                        <div className="ts-detail-grid">
                            <div><span>Route</span>{selected.origin} → {selected.dest}</div>
                            <div><span>Platform</span>{selected.platform}</div>
                            <div><span>Scheduled</span>{fmt(selected.arr)} arr · {fmt(selected.dep)} dep</div>
                            <div><span>Delay</span>{selected.delay ? `+${selected.delay} min` : "On time"}</div>
                            <div><span>Direction</span>
                                {selected.phase === "approaching" ? "Towards the platform"
                                    : selected.phase === "at_platform" ? "At the platform"
                                        : selected.phase === "departing" ? "Away from the platform"
                                            : selected.phase === "departed" ? "Has left the station" : "Not on the board yet"}
                            </div>
                            <div><span>Expected</span>
                                {selected.minutesTo > 0
                                    ? `Arrives in ${Math.ceil(selected.minutesTo)} min (${fmt(selected.arr + selected.delay)})`
                                    : `Arrived ${fmt(selected.arr + selected.delay)}`}
                            </div>
                        </div>
                        {selected.phase === "approaching" && selected.minutesTo <= ANNOUNCE_WINDOW_MIN && (
                            <p className="ts-detail-note">Announcement window is open for this train.</p>
                        )}
                        <button className="ts-btn" onClick={() => jumpTo(selected)}>Show this train arriving</button>
                    </>
                ) : (
                    <p className="ts-muted">Click a train on the board or a row in the table to see its details.</p>
                )}
            </div>

            <div className="ts-table-wrap">
                <table className="ts-table">
                    <thead>
                        <tr><th>Train</th><th>Name</th><th>Origin</th><th>Destination</th><th>Arr</th><th>Dep</th><th>PF</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                        {rows.map((r) => (
                            <tr key={r.id} className={r.id === selectedId ? "ts-row-sel" : ""} onClick={() => setSelectedId(r.id)}>
                                <td>{r.id}</td>
                                <td>{r.name}</td>
                                <td>{r.origin}</td>
                                <td>{r.dest}</td>
                                <td>{fmt(r.arr + r.delay)}{r.delay ? <small className="ts-late"> +{r.delay}</small> : null}</td>
                                <td>{fmt(r.dep + r.delay)}</td>
                                <td>{r.platform}</td>
                                <td style={{ color: PHASE_COLOR[r.phase] || "#9ca3af" }}>{PHASE_TEXT[r.phase]}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}