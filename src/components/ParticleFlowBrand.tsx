export function ParticleFlowBrand() {
  return (
    <div className="pf-brand pf-blend">
      <svg
        width="42"
        height="42"
        viewBox="0 0 44 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pf-logo-mark"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="pf-ring-grad" x1="4" y1="4" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="45%" stopColor="#aa88ff" />
            <stop offset="100%" stopColor="#5b3bff" />
          </linearGradient>
          <linearGradient id="pf-orbit-a" x1="6" y1="22" x2="38" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#aa88ff" stopOpacity="0.2" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="100%" stopColor="#7c5cff" stopOpacity="0.3" />
          </linearGradient>
          <linearGradient id="pf-orbit-b" x1="22" y1="6" x2="22" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#e6dbff" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#aa88ff" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#4f36e6" stopOpacity="0.2" />
          </linearGradient>
          <radialGradient id="pf-core-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="35%" stopColor="#cdb8ff" stopOpacity="0.8" />
            <stop offset="70%" stopColor="#aa88ff" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#aa88ff" stopOpacity="0" />
          </radialGradient>
          <filter id="pf-soft-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="1.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Soft ambient radial energy behind emblem */}
        <circle cx="22" cy="22" r="15" fill="url(#pf-core-glow)" />

        {/* Subtle outer precision ring */}
        <circle cx="22" cy="22" r="19.5" stroke="#ffffff" strokeOpacity="0.18" strokeWidth="1" />

        {/* Rotating gradient energy arcs + accent node */}
        <g className="pf-logo-orbit" filter="url(#pf-soft-glow)">
          <path
            d="M 22 2.5 A 19.5 19.5 0 0 1 40.9 26.8"
            stroke="url(#pf-ring-grad)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M 22 41.5 A 19.5 19.5 0 0 1 3.1 17.2"
            stroke="url(#pf-ring-grad)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeOpacity="0.75"
          />
          <circle cx="38.2" cy="11.4" r="1.7" fill="#ffffff" />
          <circle cx="5.8" cy="32.6" r="1.4" fill="#aa88ff" />
        </g>

        {/* Counter-rotating diagonal particle flow orbits */}
        <g className="pf-logo-orbit-reverse">
          <ellipse
            cx="22"
            cy="22"
            rx="15"
            ry="6.6"
            transform="rotate(-28 22 22)"
            stroke="url(#pf-orbit-a)"
            strokeWidth="1.35"
          />
          <ellipse
            cx="22"
            cy="22"
            rx="15"
            ry="6.6"
            transform="rotate(34 22 22)"
            stroke="url(#pf-orbit-b)"
            strokeWidth="1.25"
          />
          <circle cx="34.2" cy="15.2" r="1.5" fill="#d9ccff" />
          <circle cx="10.4" cy="28.6" r="1.2" fill="#ffffff" />
          <circle cx="29.6" cy="31.5" r="1.25" fill="#aa88ff" />
        </g>

        {/* Crisp 4-point faceted core spark */}
        <path
          d="M 22 12.2 L 24.4 19.6 L 31.8 22 L 24.4 24.4 L 22 31.8 L 19.6 24.4 L 12.2 22 L 19.6 19.6 Z"
          fill="#ffffff"
          filter="url(#pf-soft-glow)"
        />
        <circle cx="22" cy="22" r="2.2" fill="#aa88ff" />
        <circle cx="22" cy="22" r="1.1" fill="#ffffff" />
      </svg>
      <div>
        <div
          style={{
            fontSize: '20px',
            lineHeight: 1.05,
            color: '#ffffff',
            letterSpacing: '0.04em',
          }}
        >
          Particle Flow
        </div>
        <div
          style={{
            fontSize: '11px',
            lineHeight: 1.15,
            color: 'var(--muted)',
            marginTop: '2px',
          }}
        >
          Motion research (audio sync)
        </div>
      </div>
    </div>
  );
}
