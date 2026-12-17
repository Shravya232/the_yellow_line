import React from "react";
import { NavLink, Link } from "react-router-dom";
import "./Navbar.css";

const LINKS = [
    { to: "/", label: "Home" },
    { to: "/station", label: "Station Overview" },
    { to: "/monitor", label: "Live Monitor" },
    { to: "/schedule", label: "Train Schedule" },
    { to: "/predictions", label: "Predictions" },
    { to: "/incidents", label: "Incidents" },
    { to: "/admin", label: "Admin" },
];

export default function Navbar() {
    return (
        <header className="v2-nav">
            <Link to="/" className="v2-nav-brand">
                <span className="v2-nav-bar" />
                <span className="v2-nav-title">THE YELLOW LINE</span>
            </Link>

            <nav className="v2-nav-links">
                {LINKS.map((l) => (
                    <NavLink key={l.to} to={l.to} end={l.to === "/"}
                        className={({ isActive }) => (isActive ? "v2-link v2-link-active" : "v2-link")}>
                        {l.label}
                    </NavLink>
                ))}
            </nav>

            <div className="v2-nav-status">
                <span className="v2-dot" />
                <span>System Active</span>
            </div>
        </header>
    );
}