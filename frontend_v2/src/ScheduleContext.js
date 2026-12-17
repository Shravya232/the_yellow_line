import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

// Shared train-schedule clock. It lives above the pages, so the simulated clock keeps
// running when you move from the Train Schedule page to the Live Monitor.

/* ---- pure logic start ---- */
export const PLATFORMS = 10;
export const APPROACH_MIN = 10;        // a train appears on the approach 10 minutes before it arrives
export const DEPART_MIN = 6;           // and takes 6 minutes to clear the board after leaving
export const ANNOUNCE_WINDOW_MIN = 5;  // announcement window opens 5 minutes before arrival
export const X_LEFT = 30, X_STOP = 640, X_RIGHT = 1170;

export const CITIES = ["Mysuru", "Chennai", "Hyderabad", "Mumbai", "Delhi", "Kochi", "Coimbatore",
    "Tirupati", "Mangaluru", "Pune", "Vasco da Gama", "Howrah", "Visakhapatnam", "Salem"];
export const KINDS = ["Express", "Superfast", "Intercity", "Passenger", "Mail"];

function seeded(seed) {
    let s = seed;
    return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

// SIMULATED timetable: made-up trains so the demo works without a live feed.
export function buildSchedule() {
    const rnd = seeded(7);
    const trains = [];
    let t = 4 * 60;                       // first arrival at 04:00
    let i = 0;
    while (t < 23 * 60 + 40) {
        const city = CITIES[Math.floor(rnd() * CITIES.length)];
        const kind = KINDS[Math.floor(rnd() * KINDS.length)];
        const inbound = rnd() > 0.5;
        const dwell = 8 + Math.floor(rnd() * 20);
        const delay = rnd() > 0.8 ? 5 + Math.floor(rnd() * 15) : 0;
        trains.push({
            id: "T" + (101 + i),
            name: `${city} ${kind}`,
            origin: inbound ? city : "KSR Bengaluru",
            dest: inbound ? "KSR Bengaluru" : city,
            arr: t, dep: t + dwell, delay,
            platform: (i % PLATFORMS) + 1,
        });
        t += 18 + Math.floor(rnd() * 25);   // next train 18-42 minutes later
        i += 1;
    }
    return trains;
}

export function phaseOf(tr, simMin) {
    const arr = tr.arr + tr.delay, dep = tr.dep + tr.delay;
    if (simMin < arr - APPROACH_MIN) return "scheduled";
    if (simMin < arr) return "approaching";
    if (simMin < dep) return "at_platform";
    if (simMin < dep + DEPART_MIN) return "departing";
    return "departed";
}

export function xOf(tr, simMin, phase) {
    const arr = tr.arr + tr.delay, dep = tr.dep + tr.delay;
    if (phase === "approaching") {
        const p = (simMin - (arr - APPROACH_MIN)) / APPROACH_MIN;
        return X_LEFT + (X_STOP - X_LEFT) * (1 - Math.pow(1 - p, 2));      // slows down as it arrives
    }
    if (phase === "at_platform") return X_STOP;
    if (phase === "departing") {
        const p = (simMin - dep) / DEPART_MIN;
        return X_STOP + (X_RIGHT - X_STOP) * (p * p);                      // speeds up as it leaves
    }
    return null;
}

export function fmt(min) {
    const m = ((Math.floor(min) % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
}

export const SCHEDULE = buildSchedule();

function initialSimSec() {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const next = SCHEDULE.find((t) => t.arr + t.delay > nowMin) || SCHEDULE[0];
    return Math.max(0, next.arr + next.delay - 12) * 60;      // start just before an arrival
}

const ClockCtx = createContext(null);
const StateCtx = createContext(null);

export function ScheduleProvider({ children }) {
    const [simSec, setSimSec] = useState(initialSimSec);
    const [playing, setPlaying] = useState(true);
    const [speed, setSpeed] = useState(60);

    useEffect(() => {
        if (!playing) return undefined;
        const id = setInterval(() => setSimSec((s) => (s + speed * 0.25) % 86400), 250);
        return () => clearInterval(id);
    }, [playing, speed]);

    const simMin = simSec / 60;
    const rows = SCHEDULE.map((tr) => {
        const phase = phaseOf(tr, simMin);
        return { ...tr, phase, minutesTo: tr.arr + tr.delay - simMin, x: xOf(tr, simMin, phase) };
    });

    // Per-platform state used by the Live Monitor: none | approaching | at_platform
    const platformStates = {};
    for (let p = 1; p <= PLATFORMS; p++) {
        const atPf = rows.find((r) => r.platform === p && r.phase === "at_platform");
        const appr = rows.find((r) => r.platform === p && r.phase === "approaching" && r.minutesTo <= ANNOUNCE_WINDOW_MIN);
        platformStates[p] = atPf ? { state: "at_platform", trainId: atPf.id }
            : appr ? { state: "approaching", trainId: appr.id }
                : { state: "none", trainId: null };
    }
    // Keep this object stable unless something really changed, so the Live Monitor does not re-render every tick
    const statesKey = JSON.stringify(platformStates);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const statesValue = useMemo(() => platformStates, [statesKey]);

    const clockValue = { simSec, setSimSec, playing, setPlaying, speed, setSpeed, rows, platformStates };
    return (
        <ClockCtx.Provider value={clockValue}>
            <StateCtx.Provider value={statesValue}>{children}</StateCtx.Provider>
        </ClockCtx.Provider>
    );
}

export function useScheduleClock() { return useContext(ClockCtx); }
export function usePlatformStates() { return useContext(StateCtx); }