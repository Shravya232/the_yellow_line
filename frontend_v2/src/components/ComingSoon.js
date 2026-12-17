import React from "react";

export default function ComingSoon({ title, children }) {
    return (
        <div className="coming-soon">
            <span className="tag">NEXT STEP</span>
            <h2>{title}</h2>
            <p>{children}</p>
        </div>
    );
}
