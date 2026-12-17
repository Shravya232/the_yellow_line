import React from "react";
import { BrowserRouter as Router, Routes, Route, useLocation } from "react-router-dom";

import Navbar from "./components/Navbar";
import Home from "./pages/Home";
import StationOverview from "./pages/StationOverview";
import LiveMonitor from "./pages/LiveMonitor";
import TrainSchedule from "./pages/TrainSchedule";
import Predictions from "./pages/Predictions";
import Incidents from "./pages/Incidents";
import AdminControls from "./pages/AdminControls";
import { ScheduleProvider } from "./ScheduleContext";

import "./legacy.css";   // copy of the v1 App.css (styles for Live Monitor and Predictions)
import "./theme.css";

function Shell() {
    const { pathname } = useLocation();
    const isHome = pathname === "/";

    return (
        <div className={isHome ? "home-shell" : "app-shell"}>
            {!isHome && <Navbar />}
            <main className={isHome ? "home-main" : "app-main"}>
                <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/station" element={<StationOverview />} />
                    <Route path="/monitor" element={<LiveMonitor />} />
                    <Route path="/schedule" element={<TrainSchedule />} />
                    <Route path="/predictions" element={<Predictions />} />
                    <Route path="/incidents" element={<Incidents />} />
                    <Route path="/admin" element={<AdminControls />} />
                </Routes>
            </main>
        </div>
    );
}

export default function App() {
    return (
        <ScheduleProvider>
            <Router>
                <Shell />
            </Router>
        </ScheduleProvider>
    );
}