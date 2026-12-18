'use client';

import { MASCOT_STATES, type MascotState } from '@ingat-obat/shared';

export interface LungMascotProps {
  state: MascotState;
  size?: number;
  className?: string;
}

/** Friendly 2D vector lung mascot with 3 expression states and reduced-motion-safe animation. */
export function LungMascot({
  state,
  size = 152,
  className = '',
}: LungMascotProps) {
  const config = MASCOT_STATES[state];

  return (
    <div
      className={`inline-flex items-center justify-center ${className}`.trim()}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 200 200"
        role="img"
        aria-label={config.altText}
        className="select-none motion-safe:transition-transform motion-safe:duration-300"
      >
        <title>{config.label}</title>

        {/* Soft warm background aura */}
        <circle
          cx="100"
          cy="104"
          r="84"
          fill={state === 'celebrate_thumbs_up' ? '#DCFCE7' : '#CCFBF1'}
        />
        <circle
          cx="100"
          cy="104"
          r="70"
          fill={state === 'celebrate_thumbs_up' ? '#F0FDF4' : '#F0FDFA'}
        />

        {/* Subtle celebration sparkles */}
        {state === 'celebrate_thumbs_up' ? (
          <g fill="#F59E0B" className="motion-safe:animate-pulse">
            <path d="M36 48 L40 58 L50 62 L40 66 L36 76 L32 66 L22 62 L32 58 Z" />
            <path d="M164 42 L167 49 L174 52 L167 55 L164 62 L161 55 L154 52 L161 49 Z" />
            <circle cx="152" cy="152" r="5" fill="#15803D" />
            <circle cx="44" cy="150" r="4" fill="#0F766E" />
          </g>
        ) : null}

        {/* Gentle reminder bell waves */}
        {state === 'remind_wave' ? (
          <g
            stroke="#D97706"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
            className="motion-safe:animate-pulse"
          >
            <path d="M156 54 C164 62, 166 72, 162 82" />
            <path d="M166 46 C177 57, 179 73, 173 88" />
          </g>
        ) : null}

        {/* Trachea / windpipe */}
        <rect
          x="92"
          y="36"
          width="16"
          height="40"
          rx="8"
          fill="#FDA4AF"
          stroke="#9F1239"
          strokeWidth="3"
        />
        <line
          x1="95"
          y1="48"
          x2="105"
          y2="48"
          stroke="#9F1239"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <line
          x1="95"
          y1="58"
          x2="105"
          y2="58"
          stroke="#9F1239"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Bronchi branches */}
        <path
          d="M96 72 L78 88 M104 72 L122 88"
          stroke="#9F1239"
          strokeWidth="6"
          strokeLinecap="round"
        />

        {/* Left lung lobe */}
        <path
          d="M92 78 C72 68, 44 82, 42 114 C40 144, 56 164, 78 162 C90 161, 95 150, 95 134 Z"
          fill="#FB7185"
          stroke="#9F1239"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />

        {/* Right lung lobe */}
        <path
          d="M108 78 C128 68, 156 82, 158 114 C160 144, 144 164, 122 162 C110 161, 105 150, 105 134 Z"
          fill="#FB7185"
          stroke="#9F1239"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />

        {/* Soft highlight on lobes */}
        <ellipse
          cx="62"
          cy="98"
          rx="7"
          ry="12"
          transform="rotate(-18 62 98)"
          fill="#FECDD3"
          opacity="0.7"
        />
        <ellipse
          cx="138"
          cy="98"
          rx="7"
          ry="12"
          transform="rotate(18 138 98)"
          fill="#FECDD3"
          opacity="0.7"
        />

        {/* Friendly face badge spanning the center */}
        <rect
          x="68"
          y="102"
          width="64"
          height="42"
          rx="20"
          fill="#FFF1F2"
          stroke="#9F1239"
          strokeWidth="2.5"
        />

        {/* Rosy cheeks */}
        <circle cx="79" cy="126" r="4.5" fill="#FDA4AF" />
        <circle cx="121" cy="126" r="4.5" fill="#FDA4AF" />

        {/* Eyes and mouth per state */}
        {state === 'celebrate_thumbs_up' ? (
          <g
            stroke="#0F172A"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          >
            <path d="M80 119 Q85 112 90 119" />
            <path d="M110 119 Q115 112 120 119" />
            <path d="M90 127 Q100 138 110 127" />
          </g>
        ) : (
          <g>
            <circle cx="85" cy="118" r="4" fill="#0F172A" />
            <circle cx="115" cy="118" r="4" fill="#0F172A" />
            <circle cx="86.5" cy="116.5" r="1.4" fill="#FFFFFF" />
            <circle cx="116.5" cy="116.5" r="1.4" fill="#FFFFFF" />
            <path
              d={
                state === 'remind_wave'
                  ? 'M91 128 Q100 136 109 128'
                  : 'M92 129 Q100 135 108 129'
              }
              stroke="#0F172A"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        )}

        {/* Arms per state */}
        {state === 'idle' ? (
          <g
            stroke="#9F1239"
            strokeWidth="4"
            strokeLinecap="round"
            fill="#FDA4AF"
          >
            <path d="M44 128 C34 134, 34 146, 44 148" fill="none" />
            <path d="M156 128 C166 134, 166 146, 156 148" fill="none" />
          </g>
        ) : null}

        {state === 'remind_wave' ? (
          <g>
            <path
              d="M44 128 C34 134, 34 146, 44 148"
              stroke="#9F1239"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
            <g className="origin-[156px_118px] motion-safe:animate-bounce">
              <path
                d="M156 118 C170 108, 174 92, 166 80"
                stroke="#9F1239"
                strokeWidth="4.5"
                strokeLinecap="round"
                fill="none"
              />
              <circle
                cx="166"
                cy="78"
                r="8"
                fill="#FFF1F2"
                stroke="#9F1239"
                strokeWidth="3"
              />
            </g>
          </g>
        ) : null}

        {state === 'celebrate_thumbs_up' ? (
          <g>
            <path
              d="M44 128 C34 134, 34 146, 44 148"
              stroke="#9F1239"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
            {/* Raised arm + thumbs up */}
            <path
              d="M156 120 C170 112, 172 96, 166 86"
              stroke="#9F1239"
              strokeWidth="4.5"
              strokeLinecap="round"
              fill="none"
            />
            <rect
              x="156"
              y="74"
              width="16"
              height="16"
              rx="6"
              fill="#FFF1F2"
              stroke="#9F1239"
              strokeWidth="3"
            />
            <path
              d="M164 74 L164 62 C164 59, 170 59, 170 64 L170 74"
              fill="#FFF1F2"
              stroke="#9F1239"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ) : null}
      </svg>
    </div>
  );
}
