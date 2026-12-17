import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import "./Home.css";

// Station details shown on the Home page (edit here)
const LOCATION = "Gubbi Thotadappa Road, Bengaluru, Karnataka";
const STATION_INFO = [
    { label: "STATION", value: "KSR Bengaluru (Majestic)" },
    { label: "CODE", value: "SBC" },
    { label: "ZONE", value: "South Western Railway" },
    { label: "PLATFORMS", value: "10" },
    { label: "CAMERAS (DEMO)", value: "4" },
];

const NAV = [
    { to: "/station", title: "Station Overview", sub: "Platforms, cameras, density per zone" },
    { to: "/monitor", title: "Live Monitor", sub: "Real-time detection and alerts" },
    { to: "/schedule", title: "Train Schedule", sub: "Arrivals, departures, platform state" },
    { to: "/predictions", title: "Predictions", sub: "Hourly crowd patterns" },
    { to: "/incidents", title: "Incidents", sub: "Logged events and lost and found" },
    { to: "/admin", title: "Admin", sub: "Cameras, thresholds, templates" },
];

export default function Home() {
    return (
        <div className="home">
            {/* Vande Bharat video as the full-screen background (public/vande_bharat.mp4) */}
            <video className="home-video" src="/vande_bharat.mp4" autoPlay muted loop playsInline />
            <div className="home-overlay" />

            <motion.div className="home-content"
                initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}>
                <div className="home-brand">
                    <span className="home-bar" />
                    <h1>THE YELLOW LINE</h1>
                </div>
                <p className="home-tagline">AI-based platform edge safety monitoring for Indian Railway stations</p>
                <p style={{ margin: "0 0 26px", fontSize: 14, color: "#f59e0b", letterSpacing: 1 }}>
                    📍 {LOCATION}
                </p>

                <div className="home-stats">
                    {STATION_INFO.map((s) => (
                        <div key={s.label} className="home-stat">
                            <span className="home-stat-label" style={{ letterSpacing: 1.5 }}>{s.label}</span>
                            <span className="home-stat-value" style={{ fontSize: 18 }}>{s.value}</span>
                        </div>
                    ))}
                </div>

                <div className="home-nav">
                    {NAV.map((n, i) => (
                        <motion.div key={n.to}
                            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.4 + i * 0.07, duration: 0.5 }}>
                            <Link to={n.to} className="home-card">
                                <span className="home-card-title">{n.title}</span>
                                <span className="home-card-sub">{n.sub}</span>
                            </Link>
                        </motion.div>
                    ))}
                </div>
            </motion.div>
        </div>
    );
}