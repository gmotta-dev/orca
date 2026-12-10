import { useId } from 'react'
import type { OrcaAccessoryId } from '../../../../shared/pets/orca-tamagotchi-types'
import './orca-tamagotchi.css'

export type MiniOrcaMood = 'idle' | 'working' | 'waiting' | 'happy' | 'sleep'

type MiniOrcaSvgProps = {
  mood: MiniOrcaMood
  accessory: OrcaAccessoryId
  agitationLevel?: 0 | 1 | 2 | 3 | 4
  petted?: boolean
  width?: number
  height?: number
  pupilOffset?: { x: number; y: number }
}

export function MiniOrcaSvg({
  mood,
  accessory,
  agitationLevel = 0,
  petted = false,
  width = 82,
  height = 70,
  pupilOffset
}: MiniOrcaSvgProps): React.JSX.Element {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const bodyGrad = `ob-${uid}`
  const darkGrad = `od-${uid}`
  const bellyGrad = `ow-${uid}`
  const glossGrad = `og-${uid}`

  const effectiveFace = petted ? 'pet' : mood
  const px = pupilOffset ? pupilOffset.x.toFixed(2) : '0'
  const py = pupilOffset ? pupilOffset.y.toFixed(2) : '0'

  return (
    <svg
      className="orca-tama-root select-none"
      data-mood={mood}
      data-agitation={agitationLevel}
      width={width}
      height={height}
      viewBox="0 0 180 155"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={bodyGrad}
          x1="40"
          y1="42"
          x2="115"
          y2="118"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#2c354d" />
          <stop offset="50%" stopColor="#151a26" />
          <stop offset="100%" stopColor="#0b0e15" />
        </linearGradient>
        <linearGradient id={darkGrad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#171d2b" />
          <stop offset="100%" stopColor="#090c12" />
        </linearGradient>
        <linearGradient
          id={bellyGrad}
          x1="50"
          y1="88"
          x2="90"
          y2="118"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#dbeafe" />
        </linearGradient>
        <linearGradient
          id={glossGrad}
          x1="45"
          y1="50"
          x2="96"
          y2="68"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#93c5fd" stopOpacity="0" />
        </linearGradient>
      </defs>

      <g className="orca-tama-whole">
        <g
          className="orca-tama-speedlines"
          stroke="#7dd3fc"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <line x1="138" y1="62" x2="156" y2="62" />
          <line x1="144" y1="74" x2="164" y2="74" />
          <line x1="140" y1="104" x2="158" y2="104" />
        </g>

        <g className="orca-tama-spout">
          <path
            d="M74 52 C74 34 61 28 53 35"
            stroke="#7dd3fc"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M74 52 C74 34 87 28 95 35"
            stroke="#bae6fd"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M74 52 L74 30"
            stroke="#e0f2fe"
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity="0.8"
          />
          <circle cx="50" cy="39" r="2.6" fill="#bae6fd" />
          <circle cx="98" cy="39" r="2.6" fill="#bae6fd" />
          <circle cx="74" cy="24" r="2.3" fill="#ffffff" />
        </g>

        <g className="orca-tama-alert">
          <circle cx="44" cy="40" r="11" fill="#fbbf24" />
          <text
            x="44"
            y="45"
            textAnchor="middle"
            fill="#18181b"
            fontSize="14"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            !
          </text>
        </g>

        <g className="orca-tama-fin-back">
          <path
            d="M62 96 C54 106 58 115 68 111 C73 108 75 101 73 95 Z"
            fill={`url(#${darkGrad})`}
          />
        </g>

        <g className="orca-tama-tail">
          <path
            d="M118 82 C128 80 135 72 146 66 C152 63 156 67 151 74 C147 80 142 84 140 86 C144 89 151 94 152 100 C153 105 147 107 141 103 C133 98 126 95 117 94 Z"
            fill={`url(#${bodyGrad})`}
          />
          <path
            d="M132 78 C139 73 145 69 149 69"
            stroke="#64748b"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.45"
          />
        </g>

        <path d="M81 56 C84 36 99 30 104 37 C107 41 101 49 99 59 Z" fill={`url(#${bodyGrad})`} />

        <path
          d="M35 84 C34 61 55 48 84 50 C110 52 128 67 128 86 C128 104 108 116 79 116 C51 116 36 104 35 84 Z"
          fill={`url(#${bodyGrad})`}
        />

        <path
          d="M98 57 C106 59 114 66 113 72 C108 70 101 66 96 62 Z"
          fill="#64748b"
          opacity="0.26"
        />

        <path d="M44 65 C55 54 74 52 90 55 C76 58 60 62 48 70 Z" fill={`url(#${glossGrad})`} />

        <path
          d="M37 89 C42 108 65 116 86 115 C103 114 115 107 122 97 C110 103 95 104 82 101 C68 98 54 98 37 89 Z"
          fill={`url(#${bellyGrad})`}
        />
        <path
          d="M96 103 C103 95 112 91 119 92 C115 99 107 104 96 105 Z"
          fill={`url(#${bellyGrad})`}
        />

        <ellipse cx="73" cy="69" rx="11.5" ry="6.2" transform="rotate(-14 73 69)" fill="#f8fafc" />

        <g className="orca-tama-fin-front">
          <path
            d="M84 95 C92 94 104 101 102 110 C100 116 90 116 83 109 C79 105 79 97 84 95 Z"
            fill="#1e2536"
            stroke="#0f172a"
            strokeWidth="1"
          />
          <path
            d="M87 98 C93 99 98 103 98 107"
            stroke="#64748b"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.4"
          />
        </g>

        <ellipse cx="64" cy="88" rx="5.2" ry="2.8" fill="#fb7185" opacity="0.84" />

        {effectiveFace === 'idle' || effectiveFace === 'waiting' ? (
          <g>
            <g className="orca-tama-blink">
              <circle cx="56" cy="79" r="5.6" fill="#090d16" stroke="#334155" strokeWidth="0.8" />
              <g transform={`translate(${px}, ${py})`}>
                <circle cx="55.5" cy="79" r="4.3" fill="#0f172a" />
                <circle cx="54" cy="77.2" r="2.1" fill="#ffffff" />
                <circle cx="57.6" cy="80.8" r="1.0" fill="#bae6fd" />
              </g>
            </g>
            <path
              d="M41 88 Q46.5 93 52 89"
              stroke="#94a3b8"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
        ) : null}

        {effectiveFace === 'working' ? (
          <g>
            <circle cx="56" cy="79" r="5.4" fill="#090d16" stroke="#38bdf8" strokeWidth="1" />
            <circle cx="54.2" cy="79" r="2.0" fill="#ffffff" />
            <circle cx="57.4" cy="81" r="0.9" fill="#7dd3fc" />
            <path d="M50 71.5 L62 74" stroke="#f8fafc" strokeWidth="2.2" strokeLinecap="round" />
            <ellipse cx="46" cy="89.5" rx="2.4" ry="2" fill="#334155" />
          </g>
        ) : null}

        {effectiveFace === 'happy' ? (
          <g>
            <path
              d="M50.5 80.5 Q56 73.5 61.5 80.5"
              stroke="#ffffff"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M41 88 Q46.5 96.5 53 89 Z"
              fill="#fb7185"
              stroke="#f8fafc"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </g>
        ) : null}

        {effectiveFace === 'pet' ? (
          <g>
            <path
              d="M50.5 80 Q56 74 61.5 80"
              stroke="#ffffff"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M42 88.5 Q45 92 47.5 89 Q50 92 53 88.5"
              stroke="#f8fafc"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </g>
        ) : null}

        {effectiveFace === 'sleep' ? (
          <g>
            <path
              d="M51 80 Q56 83.5 61 80"
              stroke="#cbd5e1"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M43 89.5 Q46 91 49 89.5"
              stroke="#94a3b8"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </g>
        ) : null}

        <g className="orca-tama-sleep-bubble">
          <circle
            cx="38"
            cy="89"
            r="5.5"
            fill="rgba(186, 230, 253, 0.45)"
            stroke="#e0f2fe"
            strokeWidth="1.4"
          />
          <circle cx="36.2" cy="87.2" r="1.4" fill="#ffffff" opacity="0.85" />
        </g>

        <text
          className="orca-tama-zzz"
          x="26"
          y="63"
          fill="#bae6fd"
          fontSize="14"
          fontWeight="700"
          fontFamily="system-ui, sans-serif"
        >
          Zzz
        </text>

        {accessory === 'crown' ? (
          <g transform="translate(56, 36) rotate(-14)">
            <path
              d="M0 16 L3 4 L10 10 L16 1 L22 10 L29 4 L32 16 Z"
              fill="#fbbf24"
              stroke="#d97706"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <circle cx="16" cy="11" r="2" fill="#f43f5e" />
            <circle cx="8" cy="12" r="1.4" fill="#38bdf8" />
            <circle cx="24" cy="12" r="1.4" fill="#38bdf8" />
          </g>
        ) : null}

        {accessory === 'headphones' ? (
          <g>
            <path
              d="M56 54 C62 42 78 42 84 55"
              stroke="#e2e8f0"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M58 53 C63 44 77 44 82 54"
              stroke="#38bdf8"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <rect
              x="76"
              y="54"
              width="10"
              height="16"
              rx="5"
              transform="rotate(-12 81 62)"
              fill="#38bdf8"
              stroke="#0f172a"
              strokeWidth="1.4"
            />
            <rect
              x="79"
              y="57"
              width="4"
              height="10"
              rx="2"
              transform="rotate(-12 81 62)"
              fill="#bae6fd"
            />
          </g>
        ) : null}

        {accessory === 'shades' ? (
          <g>
            <path
              d="M47 74 L66 74 L64 83 C63 85 50 85 49 83 Z"
              fill="#09090b"
              stroke="#38bdf8"
              strokeWidth="1.5"
            />
            <line
              x1="65"
              y1="76"
              x2="82"
              y2="73"
              stroke="#38bdf8"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <line
              x1="51"
              y1="76"
              x2="55"
              y2="81"
              stroke="#ffffff"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.65"
            />
          </g>
        ) : null}
      </g>
    </svg>
  )
}
