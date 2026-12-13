/**
 * Animated GEO satellite ↔ ground-station link demonstration.
 * Shows uplink, downlink, dish tracking, and packet flow.
 */
export function SatLinkScene() {
  return (
    <div className="sat-scene" aria-hidden="true">
      <svg
        className="sat-scene__svg"
        viewBox="0 0 900 720"
        role="img"
        aria-label="Animated satellite communicating with a ground station"
      >
        <defs>
          <radialGradient id="satSky" cx="62%" cy="28%" r="68%">
            <stop offset="0%" stopColor="#14304a" stopOpacity="0.35" />
            <stop offset="55%" stopColor="#0a1826" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#050c14" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="earthBody" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1a4a3a" stopOpacity="0.75" />
            <stop offset="45%" stopColor="#0f2f28" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#071510" stopOpacity="0.2" />
          </linearGradient>
          <linearGradient id="atmos" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5ec8ff" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#5ec8ff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="upBeam" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#c4a35a" stopOpacity="0.05" />
            <stop offset="40%" stopColor="#c4a35a" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#f0d78c" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="downBeam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.9" />
            <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.05" />
          </linearGradient>
          <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="dishGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect width="900" height="720" fill="url(#satSky)" />

        {Array.from({ length: 48 }).map((_, i) => {
          const x = ((i * 97) % 880) + 10;
          const y = ((i * 53) % 420) + 8;
          const r = i % 5 === 0 ? 1.4 : 0.7;
          return (
            <circle
              key={i}
              className="sat-scene__star"
              cx={x}
              cy={y}
              r={r}
              fill="#dbeafe"
              style={{ animationDelay: `${(i % 12) * 0.35}s` }}
            />
          );
        })}

        <path
          className="sat-scene__orbit"
          d="M 120 250 C 280 40, 620 40, 820 220"
          fill="none"
          stroke="rgba(196,163,90,0.22)"
          strokeWidth="1.2"
          strokeDasharray="4 8"
        />

        <g>
          <ellipse cx="450" cy="820" rx="620" ry="280" fill="url(#earthBody)" />
          <ellipse cx="450" cy="780" rx="600" ry="70" fill="url(#atmos)" />
          <path
            d="M 40 620 C 180 560, 320 590, 450 570 C 600 545, 740 580, 880 610"
            fill="none"
            stroke="rgba(110,180,140,0.25)"
            strokeWidth="18"
          />
        </g>

        <g className="sat-scene__beams">
          <path
            className="sat-scene__beam sat-scene__beam--up"
            d="M 248 548 L 618 188 L 668 208 L 278 568 Z"
            fill="url(#upBeam)"
          />
          <path
            className="sat-scene__beam sat-scene__beam--down"
            d="M 292 560 L 702 220 L 742 242 L 318 575 Z"
            fill="url(#downBeam)"
          />
          <path
            id="uplinkPath"
            className="sat-scene__link sat-scene__link--up"
            d="M 265 555 C 380 420, 520 280, 640 198"
            fill="none"
            stroke="#c4a35a"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            id="downlinkPath"
            className="sat-scene__link sat-scene__link--down"
            d="M 720 230 C 580 300, 430 430, 305 565"
            fill="none"
            stroke="#7dd3fc"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>

        {[0, 1, 2].map((i) => (
          <g key={`up-${i}`} filter="url(#softGlow)">
            <circle r="4.5" fill="#f0d78c">
              <animateMotion
                dur="2.8s"
                begin={`${i * 0.9}s`}
                repeatCount="indefinite"
                path="M 265 555 C 380 420, 520 280, 640 198"
              />
            </circle>
            <rect width="10" height="5" rx="1" fill="#c4a35a" opacity="0.85" x="-5" y="-2.5">
              <animateMotion
                dur="2.8s"
                begin={`${i * 0.9 + 0.15}s`}
                repeatCount="indefinite"
                path="M 265 555 C 380 420, 520 280, 640 198"
              />
            </rect>
          </g>
        ))}

        {[0, 1, 2].map((i) => (
          <g key={`dn-${i}`} filter="url(#softGlow)">
            <circle r="4.5" fill="#bae6fd">
              <animateMotion
                dur="2.6s"
                begin={`${i * 0.85}s`}
                repeatCount="indefinite"
                path="M 720 230 C 580 300, 430 430, 305 565"
              />
            </circle>
            <rect width="10" height="5" rx="1" fill="#38bdf8" opacity="0.9" x="-5" y="-2.5">
              <animateMotion
                dur="2.6s"
                begin={`${i * 0.85 + 0.12}s`}
                repeatCount="indefinite"
                path="M 720 230 C 580 300, 430 430, 305 565"
              />
            </rect>
          </g>
        ))}

        {/* Ground station */}
        <g>
          <rect x="168" y="575" width="150" height="58" rx="4" fill="#1a2433" stroke="#3a4d66" strokeWidth="1.5" />
          <rect x="180" y="588" width="36" height="22" rx="2" fill="#0ea5e9" opacity="0.35" />
          <rect x="226" y="588" width="36" height="22" rx="2" fill="#0ea5e9" opacity="0.2" />
          <rect x="272" y="588" width="28" height="22" rx="2" fill="#c4a35a" opacity="0.25" />
          <text
            x="243"
            y="648"
            textAnchor="middle"
            fill="#9fb0c4"
            fontSize="11"
            fontFamily="Space Grotesk, sans-serif"
            letterSpacing="0.08em"
          >
            GROUND STATION
          </text>

          <rect x="248" y="520" width="14" height="58" rx="2" fill="#2a374a" />
          <circle cx="255" cy="520" r="8" fill="#3a4d66" />

          {/* Dish tracks the bird */}
          <g transform="translate(255 500)">
            <g className="sat-scene__dish-face">
              <ellipse
                cx="0"
                cy="0"
                rx="58"
                ry="24"
                fill="#243246"
                stroke="#7dd3fc"
                strokeWidth="2"
                filter="url(#dishGlow)"
              />
              <ellipse cx="0" cy="2" rx="42" ry="16" fill="#152033" stroke="#4b6280" strokeWidth="1" />
              <ellipse className="sat-scene__dish-pulse" cx="0" cy="2" rx="18" ry="7" fill="#7dd3fc" opacity="0.35" />
              <line x1="0" y1="8" x2="0" y2="28" stroke="#94a3b8" strokeWidth="2" />
              <circle cx="0" cy="30" r="4" fill="#c4a35a" />
            </g>
          </g>

          <text
            x="330"
            y="535"
            fill="#c4a35a"
            fontSize="10"
            fontFamily="IBM Plex Mono, monospace"
            className="sat-scene__label-up"
          >
            UPLINK
          </text>
          <text
            x="330"
            y="552"
            fill="#7dd3fc"
            fontSize="10"
            fontFamily="IBM Plex Mono, monospace"
            className="sat-scene__label-down"
          >
            DOWNLINK
          </text>
        </g>

        {/* Satellite */}
        <g transform="translate(680 200)">
          <g className="sat-scene__sat-bob">
            <g className="sat-scene__panels">
              <rect x="-108" y="-18" width="72" height="36" rx="2" fill="#0c4a6e" stroke="#38bdf8" strokeWidth="1.2" />
              <rect x="36" y="-18" width="72" height="36" rx="2" fill="#0c4a6e" stroke="#38bdf8" strokeWidth="1.2" />
              {[0, 1, 2].map((c) => (
                <g key={c}>
                  <line
                    x1={-100 + c * 22}
                    y1="-18"
                    x2={-100 + c * 22}
                    y2="18"
                    stroke="#38bdf8"
                    strokeOpacity="0.35"
                  />
                  <line
                    x1={44 + c * 22}
                    y1="-18"
                    x2={44 + c * 22}
                    y2="18"
                    stroke="#38bdf8"
                    strokeOpacity="0.35"
                  />
                </g>
              ))}
              <line x1="-36" y1="0" x2="-18" y2="0" stroke="#94a3b8" strokeWidth="3" />
              <line x1="18" y1="0" x2="36" y2="0" stroke="#94a3b8" strokeWidth="3" />
            </g>

            <rect x="-18" y="-22" width="36" height="44" rx="3" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.5" />
            <rect x="-12" y="-14" width="10" height="8" rx="1" fill="#0ea5e9" className="sat-scene__sat-led" />
            <rect
              x="2"
              y="-14"
              width="10"
              height="8"
              rx="1"
              fill="#c4a35a"
              className="sat-scene__sat-led sat-scene__sat-led--warm"
            />

            <line x1="0" y1="22" x2="0" y2="42" stroke="#cbd5e1" strokeWidth="2" />
            <circle cx="0" cy="46" r="5" fill="#7dd3fc" filter="url(#softGlow)" className="sat-scene__sat-pulse" />
            <path d="M -16 38 Q 0 28 16 38" fill="none" stroke="#7dd3fc" strokeWidth="1.5" opacity="0.7" />

            <text
              x="0"
              y="-36"
              textAnchor="middle"
              fill="#e7e2d6"
              fontSize="11"
              fontFamily="Space Grotesk, sans-serif"
              letterSpacing="0.1em"
            >
              SPACE SEGMENT
            </text>
            <text x="0" y="68" textAnchor="middle" fill="#9fb0c4" fontSize="10" fontFamily="IBM Plex Mono, monospace">
              GEO SAT
            </text>
          </g>
        </g>

        <g transform="translate(620 520)" opacity="0.72">
          <text x="14" y="28" fill="#c4a35a" fontSize="11" fontFamily="IBM Plex Mono, monospace">
            LINK LOCKED
          </text>
          <text
            x="14"
            y="48"
            fill="#9fb0c4"
            fontSize="11"
            fontFamily="IBM Plex Mono, monospace"
            className="sat-scene__rtt"
          >
            GEO · RTT ~540 ms
          </text>
        </g>
      </svg>
    </div>
  );
}
