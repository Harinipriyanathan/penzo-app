import React from 'react';

/**
 * PENZO brand logo: concentric saving-goal target rings with an upward growth arrow.
 * Clean scalable SVG designed for both Light (Off-Cream & Blue) and Dark (Charcoal Blue-Purple) themes.
 */
export default function BrandLogo({ size = 36, inverted = false }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        background: inverted
          ? 'rgba(255, 255, 255, 0.16)'
          : 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)',
        border: inverted ? '1px solid rgba(255, 255, 255, 0.28)' : 'none',
        display: 'grid',
        placeItems: 'center',
        flexShrink: 0,
        boxShadow: inverted
          ? '0 8px 22px rgba(0, 0, 0, 0.24)'
          : '0 6px 16px rgba(37, 99, 235, 0.28)',
      }}
    >
      <svg
        width={Math.round(size * 0.64)}
        height={Math.round(size * 0.64)}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="PENZO logo"
      >
        {/* Outer saving-goal target ring */}
        <circle cx="15" cy="17" r="10.5" stroke="#ffffff" strokeWidth="2.4" strokeOpacity="0.92" />
        {/* Inner target ring */}
        <circle cx="15" cy="17" r="5.5" stroke="#ffffff" strokeWidth="2.1" strokeOpacity="0.85" />
        {/* Bullseye center coin dot */}
        <circle cx="15" cy="17" r="2.2" fill="#facc15" />
        {/* Upward financial growth arrow hitting target */}
        <path
          d="M16.5 15.5L26 6M26 6H20.5M26 6V11.5"
          stroke="#4ade80"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
