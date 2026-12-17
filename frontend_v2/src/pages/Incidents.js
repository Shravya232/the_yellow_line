import React, { useState } from "react";
import "./Incidents.css";

/* ------------------------------------------------------------------
   DEMO DATA. Incident records, staff IDs (G-07, R-12 ...) and lost-and-found
   items are made up for the demo. In a real deployment these come from the
   station's own log. The "Reference cases" tab is different: those are real,
   public news reports, shown for context only.
------------------------------------------------------------------- */
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgoStr = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

const TYPES = ["Overcrowding", "Person near platform edge", "Medical emergency", "Lost child",
    "Unattended baggage", "Dispute", "Camera / equipment fault", "Fire alarm"];
const SEVERITIES = ["Low", "Medium", "High", "Critical"];
const STATUSES = ["Open", "In progress", "Resolved"];
const PLACES = [...Array.from({ length: 10 }, (_, i) => `Platform ${i + 1}`), "Entry 1", "Foot overbridge 1", "Subway 1"];

const SEV_COLOR = { Low: "#22c55e", Medium: "#f59e0b", High: "#fb923c", Critical: "#ef4444" };
const STATUS_COLOR = { Open: "#ef4444", "In progress": "#f59e0b", Resolved: "#22c55e" };

const mk = (n, daysAgo, time, place, type, severity, people, description, action, handledBy, status, timeline) => ({
    id: `INC-${1000 + n}`, date: daysAgoStr(daysAgo), time, place, type, severity, people,
    description, action, handledBy, status,
    timeline: timeline.map(([t, text]) => ({ t, text })),
});

const INITIAL_INCIDENTS = [
    mk(12, 0, "08:42", "Platform 2", "Overcrowding", "Critical", "About 40 passengers",
        "Dense crowd near the platform edge as a train was approaching (peak count 31).",
        "Announcement confirmed; two guards sent to the platform edge.", "Guards G-07, G-11", "In progress",
        [["08:42", "System alert: Critical crowd on Platform 2 (peak 31)"], ["08:43", "Operator confirmed the approaching-train announcement"], ["08:46", "Guards G-07 and G-11 deployed to the edge"]]),
    mk(11, 0, "07:15", "Platform 1", "Person near platform edge", "High", "1 passenger",
        "Passenger standing beyond the yellow line while a train approached.",
        "Announcement made; guard moved the passenger back.", "Guard G-03", "Resolved",
        [["07:15", "Operator noticed a passenger beyond the line"], ["07:16", "Announcement confirmed"], ["07:18", "Guard G-03 moved the passenger behind the line"]]),
    mk(10, 1, "19:20", "Platform 3", "Medical emergency", "High", "1 passenger",
        "Passenger fainted in the waiting crowd.",
        "First aid given, ambulance called, passenger taken to hospital.", "Station medical team", "Resolved",
        [["19:20", "Guard reported a passenger down"], ["19:23", "Medical team reached the spot"], ["19:41", "Passenger taken to hospital"]]),
    mk(9, 1, "17:55", "Foot overbridge 1", "Overcrowding", "Medium", "About 60 passengers",
        "Slow-moving crowd on the overbridge after two trains arrived together.",
        "Guards controlled the flow at both ends of the bridge.", "Guards G-05, G-09", "Resolved",
        [["17:55", "System alert: Moderate crowd"], ["17:58", "Guards placed at both ends"], ["18:20", "Crowd cleared"]]),
    mk(8, 2, "12:10", "Platform 4", "Unattended baggage", "Medium", "None",
        "Unattended bag reported near a bench.",
        "Checked by the security team; owner traced and bag returned.", "RPF constable R-12", "Resolved",
        [["12:10", "Passenger reported a bag"], ["12:15", "Area cleared"], ["12:32", "Owner found, bag returned"]]),
    mk(7, 3, "21:05", "Platform 2", "Lost child", "High", "1 child, 2 family members",
        "Child separated from the family during boarding.",
        "Announcement made; child reunited with the family at the help desk.", "Guard G-02", "Resolved",
        [["21:05", "Family reported the child missing"], ["21:07", "Announcement made"], ["21:14", "Child found and reunited"]]),
    mk(6, 3, "09:30", "Entry 1", "Overcrowding", "Medium", "About 80 passengers",
        "Queue at the main entry spilled onto the access road.",
        "Extra guard placed to open a second lane.", "Guard G-01", "Resolved",
        [["09:30", "Operator noticed the queue"], ["09:36", "Second lane opened"]]),
    mk(5, 4, "14:25", "Platform 5", "Camera / equipment fault", "Low", "None",
        "Camera on Platform 5 went offline.",
        "Technician informed and the camera restarted.", "Technician T-02", "Resolved",
        [["14:25", "System flagged the camera offline"], ["14:50", "Camera restarted and back online"]]),
    mk(4, 5, "06:50", "Platform 1", "Dispute", "Low", "2 passengers",
        "Argument over a seat; no injury.",
        "Guard separated them and calmed the situation.", "Guard G-03", "Resolved",
        [["06:50", "Guard intervened"], ["06:55", "Resolved on the spot"]]),
    mk(3, 6, "18:40", "Platform 6", "Camera / equipment fault", "Medium", "None",
        "Public address speaker near Platform 6 is not working.",
        "Work order raised with the maintenance team.", "Technician T-04", "Open",
        [["18:40", "Fault reported by the operator"], ["18:45", "Work order raised"]]),
    mk(2, 7, "16:05", "Platform 3", "Person near platform edge", "Medium", "2 passengers",
        "Two passengers walking close to the edge while a train arrived.",
        "Announcement made; guard warned them.", "Guard G-05", "Resolved",
        [["16:05", "Operator noticed the passengers"], ["16:06", "Announcement confirmed"]]),
    mk(1, 8, "10:20", "Platform 7", "Fire alarm", "Low", "None",
        "Smoke detector triggered by dust; false alarm.",
        "Checked by fire-safety staff and reset.", "Fire-safety staff F-01", "Resolved",
        [["10:20", "Alarm triggered"], ["10:30", "Checked, false alarm"]]),
];

const INITIAL_ITEMS = [
    { id: "LF-307", item: "Black backpack", place: "Platform 2, bench", date: daysAgoStr(0), by: "Guard G-07", stored: "Help desk, shelf A", status: "Unclaimed" },
    { id: "LF-306", item: "Silver mobile phone", place: "Platform 3", date: daysAgoStr(1), by: "Guard G-05", stored: "Help desk, locker 2", status: "Unclaimed" },
    { id: "LF-305", item: "Blue umbrella", place: "Foot overbridge 1", date: daysAgoStr(2), by: "Guard G-09", stored: "Help desk, shelf B", status: "Unclaimed" },
    { id: "LF-304", item: "Brown wallet", place: "Platform 1", date: daysAgoStr(2), by: "Guard G-03", stored: "Help desk, locker 1", status: "Claimed" },
    { id: "LF-303", item: "Spectacles case", place: "Entry 1", date: daysAgoStr(3), by: "Guard G-01", stored: "Help desk, shelf B", status: "Claimed" },
    { id: "LF-302", item: "Laptop bag", place: "Platform 4", date: daysAgoStr(4), by: "RPF constable R-12", stored: "RPF office", status: "Handed to RPF" },
    { id: "LF-301", item: "Child's toy", place: "Platform 2", date: daysAgoStr(5), by: "Guard G-02", stored: "Help desk, shelf A", status: "Unclaimed" },
];
const ITEM_STATUS_COLOR = { Unclaimed: "#f59e0b", Claimed: "#22c55e", "Handed to RPF": "#38bdf8" };

// Real, public news reports (context only; not logged by this system; no personal details)
const REFERENCE_CASES = [
    {
        id: "REF-1", date: "19 Aug 2023", place: "KSR Bengaluru City station, Platform 3", type: "Fire",
        summary: "Smoke and then fire were noticed in two air-conditioned coaches of the Udyan Express, which had arrived from Mumbai and was standing at the platform. The fire brigade put it out. The coaches were empty, so nobody was hurt, and the cause was under investigation.",
        why: "An emergency at the station this project studies, and a reminder that staff must be alerted quickly.",
        source: "PTI, via Udayavani",
        url: "https://www.udayavani.com/english-news/bengaluru-fire-onboard-udyan-express-at-sangolli-rayanna-railway-station",
    },
    {
        id: "REF-2", date: "Date not shown in the page excerpt", place: "Tekal station, Malur taluk, Kolar district (near Bengaluru)", type: "Fatal track-crossing accident",
        summary: "A 25-year-old passenger died when a Shatabdi Express ran through the station while passengers who had got off two stationary trains were crossing the tracks. Two women were injured. Passengers protested, saying no public-address announcement had been made about the express arriving on platform 2.",
        why: "Shows the danger of passengers near the tracks without a warning. The approaching-train announcement and the edge-safety detection in this project address exactly this. The report names the victim; the name is left out here.",
        source: "Deccan Herald",
        url: "https://www.deccanherald.com/india/karnataka/lucky-escape-for-many-as-shatabdi-express-runs-over-man-in-kolar-1089834.html",
    },
    {
        id: "REF-3", date: "15 Feb 2025", place: "New Delhi Railway Station, foot overbridge stairs to platforms 14 and 15", type: "Fatal crowd crush",
        summary: "A stampede on the stairs of a foot overbridge killed 18 people and injured 15. The inquiry findings the Railway Minister gave to the Rajya Sabha said passenger density on the bridge had been rising gradually since about 8:15 pm, and a passenger's falling headload passed pressure down onto the stairs, making people trip.",
        why: "A crowd building up on a foot overbridge is the kind of situation that density monitoring on crossovers is meant to flag early, so staff can act before it turns dangerous.",
        source: "The Tribune (Railway Minister's written reply in the Rajya Sabha)",
        url: "https://www.tribuneindia.com/news/india/probe-found-person-with-big-headload-fell-on-others-led-to-stampede-at-new-delhi-station-govt",
    },
];

const EMPTY_FORM = { place: "Platform 2", type: "Overcrowding", severity: "Medium", people: "", description: "", action: "", handledBy: "" };
const EMPTY_LF = { item: "", place: "", by: "", stored: "Help desk" };

export default function Incidents() {
    const [tab, setTab] = useState("log");
    const [incidents, setIncidents] = useState(INITIAL_INCIDENTS);
    const [selectedId, setSelectedId] = useState(null);
    const [filters, setFilters] = useState({ place: "All", severity: "All", status: "All", from: "", to: "", q: "" });
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [items, setItems] = useState(INITIAL_ITEMS);
    const [lfFilter, setLfFilter] = useState("All");
    const [showLf, setShowLf] = useState(false);
    const [lf, setLf] = useState(EMPTY_LF);

    const setF = (k, v) => setFilters((f) => ({ ...f, [k]: v }));

    const visible = incidents
        .filter((i) => (filters.place === "All" || i.place === filters.place)
            && (filters.severity === "All" || i.severity === filters.severity)
            && (filters.status === "All" || i.status === filters.status)
            && (!filters.from || i.date >= filters.from)
            && (!filters.to || i.date <= filters.to)
            && (!filters.q || `${i.id} ${i.type} ${i.description} ${i.handledBy}`.toLowerCase().includes(filters.q.toLowerCase())))
        .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));

    const count = (s) => incidents.filter((i) => i.status === s).length;
    const selected = incidents.find((i) => i.id === selectedId) || null;

    const changeStatus = (id, status) => {
        setIncidents((list) => list.map((i) => i.id === id
            ? { ...i, status, timeline: [...i.timeline, { t: nowHM(), text: `Status changed to ${status}` }] }
            : i));
    };

    const addIncident = (e) => {
        e.preventDefault();
        const nextNum = Math.max(...incidents.map((i) => Number(i.id.split("-")[1]))) + 1;
        const inc = {
            id: `INC-${nextNum}`, date: ymd(new Date()), time: nowHM(),
            place: form.place, type: form.type, severity: form.severity,
            people: form.people || "Not recorded", description: form.description || "No description",
            action: form.action || "None yet", handledBy: form.handledBy || "Unassigned", status: "Open",
            timeline: [{ t: nowHM(), text: "Incident logged by the operator" }],
        };
        setIncidents((list) => [inc, ...list]);
        setForm(EMPTY_FORM);
        setShowForm(false);
        setSelectedId(inc.id);
    };

    const addItem = (e) => {
        e.preventDefault();
        if (!lf.item.trim()) return;
        const nextNum = Math.max(...items.map((i) => Number(i.id.split("-")[1]))) + 1;
        setItems((list) => [{
            id: `LF-${nextNum}`, item: lf.item, place: lf.place || "Not recorded", date: ymd(new Date()),
            by: lf.by || "Unassigned", stored: lf.stored || "Help desk", status: "Unclaimed",
        }, ...list]);
        setLf(EMPTY_LF);
        setShowLf(false);
    };
    const setItemStatus = (id, status) => setItems((list) => list.map((i) => (i.id === id ? { ...i, status } : i)));
    const visibleItems = items.filter((i) => lfFilter === "All" || i.status === lfFilter);

    return (
        <div className="inc-page">
            <div className="inc-head">
                <div>
                    <h2 className="inc-title">Incidents</h2>
                    <p className="inc-sub">Audit log, lost and found, and reference cases</p>
                </div>
                <span className="inc-demo">DEMO DATA</span>
            </div>

            <div className="inc-tabs">
                {[["log", "Incident log"], ["lost", "Lost & found"], ["ref", "Reference cases"]].map(([k, label]) => (
                    <button key={k} className={"inc-tab" + (tab === k ? " inc-tab-on" : "")} onClick={() => setTab(k)}>{label}</button>
                ))}
            </div>

            {tab === "log" && (
                <>
                    <div className="inc-summary">
                        <div className="inc-card"><span className="inc-num">{incidents.length}</span><span className="inc-lab">Total</span></div>
                        <div className="inc-card"><span className="inc-num" style={{ color: STATUS_COLOR.Open }}>{count("Open")}</span><span className="inc-lab">Open</span></div>
                        <div className="inc-card"><span className="inc-num" style={{ color: STATUS_COLOR["In progress"] }}>{count("In progress")}</span><span className="inc-lab">In progress</span></div>
                        <div className="inc-card"><span className="inc-num" style={{ color: STATUS_COLOR.Resolved }}>{count("Resolved")}</span><span className="inc-lab">Resolved</span></div>
                    </div>

                    <div className="inc-filters">
                        <select value={filters.place} onChange={(e) => setF("place", e.target.value)}>
                            <option value="All">All locations</option>
                            {PLACES.map((p) => <option key={p}>{p}</option>)}
                        </select>
                        <select value={filters.severity} onChange={(e) => setF("severity", e.target.value)}>
                            <option value="All">All severities</option>
                            {SEVERITIES.map((s) => <option key={s}>{s}</option>)}
                        </select>
                        <select value={filters.status} onChange={(e) => setF("status", e.target.value)}>
                            <option value="All">All statuses</option>
                            {STATUSES.map((s) => <option key={s}>{s}</option>)}
                        </select>
                        <label>From <input type="date" value={filters.from} onChange={(e) => setF("from", e.target.value)} /></label>
                        <label>To <input type="date" value={filters.to} onChange={(e) => setF("to", e.target.value)} /></label>
                        <input className="inc-search" placeholder="Search…" value={filters.q} onChange={(e) => setF("q", e.target.value)} />
                        <button className="inc-btn inc-btn-main" onClick={() => setShowForm((s) => !s)}>＋ Log incident</button>
                    </div>

                    {showForm && (
                        <form className="inc-form" onSubmit={addIncident}>
                            <select value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })}>{PLACES.map((p) => <option key={p}>{p}</option>)}</select>
                            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
                            <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>{SEVERITIES.map((s) => <option key={s}>{s}</option>)}</select>
                            <input placeholder="People involved (e.g. 2 passengers)" value={form.people} onChange={(e) => setForm({ ...form, people: e.target.value })} />
                            <input placeholder="Handled by (staff ID)" value={form.handledBy} onChange={(e) => setForm({ ...form, handledBy: e.target.value })} />
                            <input className="inc-wide" placeholder="What happened" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                            <input className="inc-wide" placeholder="Action taken" value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })} />
                            <button className="inc-btn inc-btn-main" type="submit">Save incident</button>
                        </form>
                    )}

                    <div className="inc-body">
                        <div className="inc-table-wrap">
                            <table className="inc-table">
                                <thead>
                                    <tr><th>ID</th><th>Date</th><th>Time</th><th>Location</th><th>Type</th><th>Severity</th><th>People</th><th>Handled by</th><th>Status</th></tr>
                                </thead>
                                <tbody>
                                    {visible.map((i) => (
                                        <tr key={i.id} className={i.id === selectedId ? "inc-row-sel" : ""} onClick={() => setSelectedId(i.id)}>
                                            <td>{i.id}</td><td>{i.date}</td><td>{i.time}</td><td>{i.place}</td><td>{i.type}</td>
                                            <td><span className="inc-chip" style={{ color: SEV_COLOR[i.severity], borderColor: SEV_COLOR[i.severity] }}>{i.severity}</span></td>
                                            <td>{i.people}</td><td>{i.handledBy}</td>
                                            <td><span className="inc-chip" style={{ color: STATUS_COLOR[i.status], borderColor: STATUS_COLOR[i.status] }}>{i.status}</span></td>
                                        </tr>
                                    ))}
                                    {visible.length === 0 && <tr><td colSpan={9} className="inc-empty">No incidents match these filters.</td></tr>}
                                </tbody>
                            </table>
                        </div>

                        <aside className="inc-detail">
                            {selected ? (
                                <>
                                    <p className="inc-detail-id">{selected.id} · {selected.date} {selected.time}</p>
                                    <h3>{selected.type}</h3>
                                    <p className="inc-detail-line"><span>Location</span>{selected.place}</p>
                                    <p className="inc-detail-line"><span>Severity</span>{selected.severity}</p>
                                    <p className="inc-detail-line"><span>People involved</span>{selected.people}</p>
                                    <p className="inc-detail-line"><span>What happened</span>{selected.description}</p>
                                    <p className="inc-detail-line"><span>Action taken</span>{selected.action}</p>
                                    <p className="inc-detail-line"><span>Handled by</span>{selected.handledBy}</p>
                                    <label className="inc-detail-line"><span>Status</span>
                                        <select value={selected.status} onChange={(e) => changeStatus(selected.id, e.target.value)}>
                                            {STATUSES.map((s) => <option key={s}>{s}</option>)}
                                        </select>
                                    </label>
                                    <h4>Timeline</h4>
                                    <ul className="inc-timeline">
                                        {selected.timeline.map((t, k) => <li key={k}><b>{t.t}</b> {t.text}</li>)}
                                    </ul>
                                </>
                            ) : (
                                <p className="inc-muted">Click an incident to see its details and timeline.</p>
                            )}
                        </aside>
                    </div>
                </>
            )}

            {tab === "lost" && (
                <>
                    <div className="inc-filters">
                        <select value={lfFilter} onChange={(e) => setLfFilter(e.target.value)}>
                            <option value="All">All items</option>
                            {Object.keys(ITEM_STATUS_COLOR).map((s) => <option key={s}>{s}</option>)}
                        </select>
                        <button className="inc-btn inc-btn-main" onClick={() => setShowLf((s) => !s)}>＋ Add item</button>
                    </div>
                    {showLf && (
                        <form className="inc-form" onSubmit={addItem}>
                            <input placeholder="Item (e.g. red umbrella)" value={lf.item} onChange={(e) => setLf({ ...lf, item: e.target.value })} />
                            <input placeholder="Found at" value={lf.place} onChange={(e) => setLf({ ...lf, place: e.target.value })} />
                            <input placeholder="Found by (staff ID)" value={lf.by} onChange={(e) => setLf({ ...lf, by: e.target.value })} />
                            <input placeholder="Stored at" value={lf.stored} onChange={(e) => setLf({ ...lf, stored: e.target.value })} />
                            <button className="inc-btn inc-btn-main" type="submit">Save item</button>
                        </form>
                    )}
                    <div className="inc-table-wrap">
                        <table className="inc-table">
                            <thead><tr><th>ID</th><th>Item</th><th>Found at</th><th>Date found</th><th>Found by</th><th>Stored at</th><th>Status</th><th>Action</th></tr></thead>
                            <tbody>
                                {visibleItems.map((i) => (
                                    <tr key={i.id}>
                                        <td>{i.id}</td><td>{i.item}</td><td>{i.place}</td><td>{i.date}</td><td>{i.by}</td><td>{i.stored}</td>
                                        <td><span className="inc-chip" style={{ color: ITEM_STATUS_COLOR[i.status], borderColor: ITEM_STATUS_COLOR[i.status] }}>{i.status}</span></td>
                                        <td>
                                            {i.status === "Unclaimed" && (
                                                <>
                                                    <button className="inc-btn" onClick={() => setItemStatus(i.id, "Claimed")}>Mark claimed</button>{" "}
                                                    <button className="inc-btn" onClick={() => setItemStatus(i.id, "Handed to RPF")}>Hand to RPF</button>
                                                </>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            {tab === "ref" && (
                <div className="inc-refs">
                    <p className="inc-ref-note">
                        Real incidents from public news reports, shown for context. They were not logged by this system, and personal details are left out. Check each source before quoting it.
                    </p>
                    {REFERENCE_CASES.map((c) => (
                        <div key={c.id} className="inc-ref">
                            <div className="inc-ref-head">
                                <h3>{c.type}</h3>
                                <span className="inc-chip" style={{ color: "#38bdf8", borderColor: "#38bdf8" }}>{c.id}</span>
                            </div>
                            <p className="inc-ref-meta">{c.date} · {c.place}</p>
                            <p>{c.summary}</p>
                            <p className="inc-ref-why"><b>Why it matters here:</b> {c.why}</p>
                            <p className="inc-ref-src">Source: <a href={c.url} target="_blank" rel="noreferrer">{c.source}</a></p>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
