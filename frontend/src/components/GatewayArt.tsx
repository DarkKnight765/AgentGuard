import { Bot, Database, Cloud, Terminal } from 'lucide-react'

// All three layers share the same rounded isometric footprint.
const face =
  'M-184 -16 L-27 -99 Q0 -114 27 -99 L184 -16 Q213 0 184 16 L27 99 Q0 114 -27 99 L-184 16 Q-213 0 -184 -16Z'
const edge =
  'M-198.5 0 Q-198.5 8 -184 16 L-27 99 Q0 114 27 99 L184 16 Q198.5 8 198.5 0 V29 Q198.5 37 184 45 L27 128 Q0 143 -27 128 L-184 45 Q-198.5 37 -198.5 29Z'
const tracks = [
  'M-50 165 L48 217 Q66 228 88 217 L144 187 Q161 178 181 188 L265 233',
  'M-20 410 L88 353 Q110 341 132 353 L244 413 Q265 425 287 412 L342 383',
  'M265 -10 L205 22 Q186 32 205 43 L316 103',
  'M540 473 L508 456 Q479 440 508 426 L550 403 Q575 390 550 377 L488 345',
  'M550 30 L454 82 Q433 93 454 105 L527 144 Q543 154 567 141 L700 71',
  'M692 273 L613 315 Q590 327 568 315 L439 247',
  'M98 88 L131 106 Q146 114 131 123 L75 153 Q60 162 75 170 L244 260',
  'M67 522 L187 458 Q209 446 231 458 L341 516',
  'M331 275 L491 190 Q512 178 532 190 L670 263',
]
function Plate({ y, core = false }: { y: number; core?: boolean }) {
  return (
    <g transform={'translate(332 ' + y + ')'}>
      <path d={face} fill="black" opacity=".46" filter="url(#blur)" transform="translate(0 57)" />
      <path
        d={edge}
        fill={core ? 'url(#lit)' : 'url(#sides)'}
        stroke={core ? '#ff6423' : '#17181d'}
      />
      <path
        d={face}
        fill={core ? 'url(#inner)' : 'url(#lid)'}
        stroke={core ? '#ffc292' : '#676971'}
        strokeWidth="1.5"
      />
      {core ? (
        <>
          <path d={face} fill="none" stroke="#ff7634" strokeWidth="17" filter="url(#blur)" />
          <path d={face} fill="none" stroke="#ffdfac" strokeWidth="2" transform="translate(0 26)" />
        </>
      ) : (
        <>
          <path d={face} fill="url(#fine)" opacity=".54" />
          <path
            d={face}
            transform="scale(.91)"
            fill="none"
            stroke="#07080b"
            opacity=".6"
            strokeWidth="1.5"
          />
          <path
            d={face}
            transform="translate(0 1.5) scale(.91)"
            fill="none"
            stroke="#fff"
            opacity=".16"
          />
          <path d={face} fill="none" stroke="url(#shine)" strokeWidth="1.6" />
          <path d="M-176 37l106 56" stroke="#101118" strokeWidth="5" strokeLinecap="round" />
          <path d="M-176 37l26 13.7" stroke="#ff6b37" strokeWidth="3" strokeLinecap="round" />
          <g transform="translate(86 83) skewY(-28)">
            {Array.from({ length: 13 }, (_, i) => (
              <rect key={i} x={i * 6} width="2.8" height="11" rx="1" fill="#0c0d10" />
            ))}
          </g>
          {[0, 1, 2].map((i) => (
            <circle
              key={i}
              cx={36 + i * 10}
              cy={108 - i * 5.3}
              r="2.7"
              fill={i ? '#716056' : '#ff7239'}
            />
          ))}
        </>
      )}
    </g>
  )
}
const shield = 'M0 -62 78 -31 V-5 Q77 34 0 66 Q-77 34 -78 -5 V-31Z'
export function GatewayArt() {
  return (
    <svg viewBox="0 0 670 535" className="gateway-art" aria-hidden="true">
      <defs>
        <linearGradient id="lid" x1=".25" y1="0" x2=".71" y2="1">
          <stop stopColor="#515258" />
          <stop offset=".55" stopColor="#303137" />
          <stop offset="1" stopColor="#1d1e23" />
        </linearGradient>
        <linearGradient id="sides">
          <stop stopColor="#14151a" />
          <stop offset=".03" stopColor="#34353b" />
          <stop offset=".44" stopColor="#212228" />
          <stop offset=".5" stopColor="#3e3e44" />
          <stop offset=".56" stopColor="#16171a" />
          <stop offset=".95" stopColor="#262629" />
          <stop offset="1" stopColor="#141518" />
        </linearGradient>
        <linearGradient id="lit">
          <stop stopColor="#f34e18" />
          <stop offset=".06" stopColor="#ffaf69" />
          <stop offset=".36" stopColor="#ff5c19" />
          <stop offset=".49" stopColor="#ffad68" />
          <stop offset=".53" stopColor="#ffb45e" />
          <stop offset=".72" stopColor="#fd5009" />
          <stop offset=".95" stopColor="#ffa862" />
          <stop offset="1" stopColor="#f75005" />
        </linearGradient>
        <radialGradient id="inner">
          <stop stopColor="#d32703" />
          <stop offset=".7" stopColor="#ff4904" />
          <stop offset="1" stopColor="#ffb253" />
        </radialGradient>
        <linearGradient id="shine">
          <stop stopColor="white" stopOpacity=".2" />
          <stop offset=".27" stopColor="white" stopOpacity=".65" />
          <stop offset=".5" stopColor="white" stopOpacity=".12" />
          <stop offset=".83" stopColor="white" stopOpacity=".48" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ivory" x2=".7" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#ececef" />
        </linearGradient>
        <pattern id="fine" width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".6" fill="#fff" opacity=".14" />
        </pattern>
        <filter id="blur" x="-60%" width="220%" y="-90%" height="280%">
          <feGaussianBlur stdDeviation="13" />
        </filter>
        <filter id="drop" x="-50%" width="200%" y="-50%" height="230%">
          <feDropShadow dx="0" dy="8" stdDeviation="7" floodColor="#17151b" floodOpacity=".16" />
        </filter>
      </defs>
      <g fill="none" strokeWidth="1.4">
        {tracks.map((d, i) => (
          <g key={d}>
            <path d={d} stroke="var(--trace)" />
            <path
              d={d}
              stroke="#ff6437"
              strokeLinecap="round"
              strokeDasharray="30 440"
              strokeDashoffset={-i * 84}
              className="pulse-path"
            />
          </g>
        ))}
      </g>
      {[
        [48, 217],
        [205, 43],
        [508, 426],
        [550, 377],
        [567, 141],
        [613, 315],
        [132, 353],
        [231, 458],
      ].map(([x, y], i) => (
        <g key={x + '-' + y}>
          <circle cx={x} cy={y} r={6} fill="var(--paper)" stroke="var(--trace)" />
          <circle cx={x} cy={y} r={2.8} fill={i % 3 ? '#ff6028' : '#969799'} />
        </g>
      ))}
      {(
        [
          [92, 150, Bot],
          [565, 130, Cloud],
          [99, 377, Terminal],
          [579, 346, Database],
        ] as const
      ).map(([x, y, Icon]) => (
        <g key={x} transform={'translate(' + x + ' ' + y + ')'} filter="url(#drop)">
          <rect
            x="-30"
            y="-30"
            width="60"
            height="60"
            rx="17"
            fill="var(--panel)"
            stroke="var(--trace)"
          />
          <Icon size={29} x="-14.5" y="-14.5" color="var(--ink)" strokeWidth="1.65" />
        </g>
      ))}
      <ellipse
        cx="330"
        cy="396"
        rx="165"
        ry="58"
        fill="#131015"
        opacity=".18"
        filter="url(#blur)"
      />
      <Plate y={316} />
      <Plate y={245} core />
      <g className="lid">
        <Plate y={172} />
        <g transform="translate(332 169) scale(1 .87)" filter="url(#drop)">
          <path d={shield} transform="translate(0 7)" fill="#a3a4aa" />
          <path d={shield} fill="url(#ivory)" stroke="white" strokeWidth="2" />
          <path d={shield} transform="scale(.82)" stroke="#cbcbcf" fill="none" strokeWidth="1.5" />
          <path
            d="m-32 -2 23 20 42-39"
            stroke="#ff5623"
            strokeWidth="15"
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>
      </g>
    </svg>
  )
}
