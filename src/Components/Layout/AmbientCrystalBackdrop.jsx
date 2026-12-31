import './AmbientCrystalBackdrop.css'

/**
 * Fondo ambiental Crystal UI de LOOP.
 * - variant="canvas" (por defecto): ondas cristalinas y líneas ambientales en viewport completo.
 * - variant="sidebar": onda inferior izquierda integrada dentro de la sidebar para mantener
 *   su cresta curva nítida y coherente con las referencias en modo claro y oscuro.
 */
export default function AmbientCrystalBackdrop({ variant = 'canvas' }) {
  if (variant === 'sidebar') {
    return (
      <div className='crystal-ambient-sidebar' aria-hidden='true'>
        <svg
          className='crystal-ambient__svg'
          viewBox='0 0 260 320'
          preserveAspectRatio='none'
          fill='none'
          xmlns='http://www.w3.org/2000/svg'
        >
          <defs>
            <linearGradient id='loopSidebarWaveBody' x1='20' y1='115' x2='195' y2='320' gradientUnits='userSpaceOnUse'>
              <stop offset='0%' stopColor='var(--ambient-wave-bl-peak)' stopOpacity='var(--ambient-wave-bl-op)' />
              <stop offset='48%' stopColor='var(--ambient-wave-bl-mid)' stopOpacity='var(--ambient-wave-bl-mid-op)' />
              <stop offset='100%' stopColor='var(--ambient-wave-bl-deep)' stopOpacity='var(--ambient-wave-bl-deep-op)' />
            </linearGradient>

            <linearGradient id='loopSidebarWaveInner' x1='0' y1='175' x2='210' y2='320' gradientUnits='userSpaceOnUse'>
              <stop offset='0%' stopColor='var(--ambient-wave-bl-peak)' stopOpacity='0.28' />
              <stop offset='65%' stopColor='var(--ambient-wave-bl-deep)' stopOpacity='0.52' />
              <stop offset='100%' stopColor='var(--ambient-wave-bl-deep)' stopOpacity='0.7' />
            </linearGradient>

            <linearGradient id='loopSidebarWaveRim' x1='-10' y1='132' x2='265' y2='296' gradientUnits='userSpaceOnUse'>
              <stop offset='0%' stopColor='var(--ambient-rim-strong)' stopOpacity='var(--ambient-rim-peak-op)' />
              <stop offset='52%' stopColor='var(--ambient-rim-color)' stopOpacity='var(--ambient-rim-op)' />
              <stop offset='100%' stopColor='var(--ambient-rim-color)' stopOpacity='0' />
            </linearGradient>

            <filter id='loopSidebarWaveBlur' x='-20%' y='-20%' width='140%' height='140%'>
              <feGaussianBlur stdDeviation='14' />
            </filter>

            <filter id='loopSidebarRimGlow' x='-20%' y='-20%' width='140%' height='140%'>
              <feGaussianBlur stdDeviation='4.5' />
            </filter>
          </defs>

          {/* Velo atmosférico suave detrás de la onda */}
          <path
            d='M -30 120 C 42 104, 108 148, 178 206 C 216 238, 246 258, 280 278 L 280 340 L -30 340 Z'
            fill='url(#loopSidebarWaveBody)'
            filter='url(#loopSidebarWaveBlur)'
            opacity='0.72'
          />

          {/* Cuerpo principal de la onda orgánica */}
          <path
            d='M -20 138 C 46 126, 104 166, 172 222 C 208 252, 238 272, 274 292 L 274 340 L -20 340 Z'
            fill='url(#loopSidebarWaveBody)'
          />

          {/* Profundidad interna suave */}
          <path
            d='M -20 184 C 38 176, 94 212, 156 262 C 190 290, 222 308, 260 326 L 260 340 L -20 340 Z'
            fill='url(#loopSidebarWaveInner)'
            filter='url(#loopSidebarWaveBlur)'
            opacity='0.75'
          />

          {/* Cresta luminosa difusa */}
          <path
            d='M -16 138 C 46 126, 104 166, 172 222 C 206 250, 236 270, 268 288'
            stroke='url(#loopSidebarWaveRim)'
            strokeWidth='6.5'
            strokeLinecap='round'
            filter='url(#loopSidebarRimGlow)'
            opacity='0.82'
          />

          {/* Filo cristalino fino */}
          <path
            d='M -16 138 C 46 126, 104 166, 172 222 C 206 250, 236 270, 268 288'
            stroke='url(#loopSidebarWaveRim)'
            strokeWidth='1.1'
            strokeLinecap='round'
            opacity='0.72'
          />
        </svg>
      </div>
    )
  }

  return (
    <div className='crystal-ambient' aria-hidden='true'>
      <svg
        className='crystal-ambient__svg'
        viewBox='0 0 1600 960'
        preserveAspectRatio='xMidYMid slice'
        fill='none'
        xmlns='http://www.w3.org/2000/svg'
      >
        <defs>
          {/* Gradientes onda inferior derecha (esculpida y sedosa) */}
          <linearGradient id='loopWaveBrOuter' x1='960' y1='960' x2='1600' y2='540' gradientUnits='userSpaceOnUse'>
            <stop offset='0%' stopColor='var(--ambient-wave-br-start)' stopOpacity='0' />
            <stop offset='34%' stopColor='var(--ambient-wave-br-mid)' stopOpacity='var(--ambient-wave-br-outer-op)' />
            <stop offset='74%' stopColor='var(--ambient-wave-br-peak)' stopOpacity='var(--ambient-wave-br-peak-op)' />
            <stop offset='100%' stopColor='var(--ambient-wave-br-deep)' stopOpacity='var(--ambient-wave-br-deep-op)' />
          </linearGradient>

          <linearGradient id='loopWaveBrInner' x1='1110' y1='960' x2='1600' y2='660' gradientUnits='userSpaceOnUse'>
            <stop offset='0%' stopColor='var(--ambient-wave-br-mid)' stopOpacity='0' />
            <stop offset='46%' stopColor='var(--ambient-wave-br-peak)' stopOpacity='var(--ambient-wave-br-inner-op)' />
            <stop offset='100%' stopColor='var(--ambient-wave-br-deep)' stopOpacity='var(--ambient-wave-br-deep-op)' />
          </linearGradient>

          <linearGradient id='loopWaveBrRim' x1='1010' y1='960' x2='1600' y2='565' gradientUnits='userSpaceOnUse'>
            <stop offset='0%' stopColor='var(--ambient-rim-color)' stopOpacity='0' />
            <stop offset='34%' stopColor='var(--ambient-rim-color)' stopOpacity='var(--ambient-rim-op)' />
            <stop offset='74%' stopColor='var(--ambient-rim-strong)' stopOpacity='var(--ambient-rim-peak-op)' />
            <stop offset='100%' stopColor='var(--ambient-rim-color)' stopOpacity='0.06' />
          </linearGradient>

          {/* Gradientes de líneas ambientales finas de profundidad */}
          <linearGradient id='loopLineSweepA' x1='0' y1='210' x2='1600' y2='500' gradientUnits='userSpaceOnUse'>
            <stop offset='0%' stopColor='var(--ambient-line-primary)' stopOpacity='0' />
            <stop offset='26%' stopColor='var(--ambient-line-primary)' stopOpacity='var(--ambient-line-op)' />
            <stop offset='72%' stopColor='var(--ambient-line-secondary)' stopOpacity='var(--ambient-line-soft-op)' />
            <stop offset='100%' stopColor='var(--ambient-line-primary)' stopOpacity='0' />
          </linearGradient>

          <linearGradient id='loopLineSweepB' x1='240' y1='960' x2='1600' y2='430' gradientUnits='userSpaceOnUse'>
            <stop offset='0%' stopColor='var(--ambient-line-primary)' stopOpacity='0' />
            <stop offset='42%' stopColor='var(--ambient-line-primary)' stopOpacity='var(--ambient-line-soft-op)' />
            <stop offset='78%' stopColor='var(--ambient-rim-strong)' stopOpacity='var(--ambient-line-op)' />
            <stop offset='100%' stopColor='var(--ambient-line-primary)' stopOpacity='0' />
          </linearGradient>

          {/* Halo radial suave acoplado a la onda inferior derecha */}
          <radialGradient id='loopHaloBr' cx='0' cy='0' r='1' gradientUnits='userSpaceOnUse' gradientTransform='translate(1475 845) rotate(-32) scale(480 310)'>
            <stop offset='0%' stopColor='var(--ambient-halo-br)' stopOpacity='var(--ambient-halo-br-op)' />
            <stop offset='58%' stopColor='var(--ambient-halo-br)' stopOpacity='calc(var(--ambient-halo-br-op) * 0.34)' />
            <stop offset='100%' stopColor='var(--ambient-halo-br)' stopOpacity='0' />
          </radialGradient>

          <filter id='loopWaveSoftBlur' x='-25%' y='-25%' width='150%' height='150%'>
            <feGaussianBlur stdDeviation='22' />
          </filter>

          <filter id='loopWaveSilkBlur' x='-15%' y='-15%' width='130%' height='130%'>
            <feGaussianBlur stdDeviation='10' />
          </filter>

          <filter id='loopRimSoftGlow' x='-15%' y='-15%' width='130%' height='130%'>
            <feGaussianBlur stdDeviation='6.5' />
          </filter>
        </defs>

        {/* Halo atmosférico suave detrás de la onda derecha */}
        <rect x='0' y='0' width='1600' height='960' fill='url(#loopHaloBr)' />

        {/* Líneas ambientales finas que unifican el fondo general */}
        <g className='crystal-ambient__lines'>
          <path
            d='M -40 190 C 310 112, 690 288, 1140 166 C 1350 108, 1490 156, 1640 96'
            stroke='url(#loopLineSweepA)'
            strokeWidth='1.05'
          />
          <path
            d='M 210 960 C 590 830, 915 852, 1235 674 C 1395 585, 1500 558, 1640 486'
            stroke='url(#loopLineSweepB)'
            strokeWidth='1.05'
          />
          <path
            d='M 330 960 C 690 864, 980 882, 1285 710 C 1425 630, 1525 604, 1640 542'
            stroke='url(#loopLineSweepB)'
            strokeWidth='0.8'
            opacity='0.62'
          />
        </g>

        {/* Onda cristalina inferior derecha (sedosa y orgánica, fiel a las referencias) */}
        <g className='crystal-ambient__wave-br'>
          {/* Velo difuso amplio */}
          <path
            d='M 980 972 C 1106 890, 1188 782, 1304 694 C 1408 616, 1502 580, 1635 546 L 1635 972 Z'
            fill='url(#loopWaveBrOuter)'
            filter='url(#loopWaveSoftBlur)'
            opacity='0.85'
          />
          {/* Cuerpo esculpido suave (sin escalonado duro) */}
          <path
            d='M 1038 972 C 1148 898, 1222 796, 1330 714 C 1428 640, 1516 608, 1635 574 L 1635 972 Z'
            fill='url(#loopWaveBrOuter)'
            filter='url(#loopWaveSilkBlur)'
            opacity='0.92'
          />
          {/* Profundidad interna fundida */}
          <path
            d='M 1154 972 C 1244 914, 1312 838, 1406 768 C 1486 708, 1554 680, 1635 652 L 1635 972 Z'
            fill='url(#loopWaveBrInner)'
            filter='url(#loopWaveSoftBlur)'
            opacity='0.8'
          />
          {/* Cresta luminosa suave (rim light) */}
          <path
            d='M 1044 966 C 1152 896, 1226 796, 1332 715 C 1428 642, 1515 610, 1628 578'
            stroke='url(#loopWaveBrRim)'
            strokeWidth='9'
            strokeLinecap='round'
            filter='url(#loopRimSoftGlow)'
            opacity='0.78'
          />
          {/* Filo especular delicado */}
          <path
            d='M 1044 966 C 1152 896, 1226 796, 1332 715 C 1428 642, 1515 610, 1628 578'
            stroke='url(#loopWaveBrRim)'
            strokeWidth='1.1'
            strokeLinecap='round'
            opacity='0.58'
          />
        </g>
      </svg>
    </div>
  )
}
