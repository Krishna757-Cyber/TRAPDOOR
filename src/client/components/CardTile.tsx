import { memo, useId } from 'react';
import { cardName, cardOf, type CardId, type Colour, type Shape } from '../../shared';
import { CheckGlyph, CrossGlyph } from './Icons';

export type CardTileState =
  | 'default'
  | 'selected'
  | 'accepted'
  | 'rejected'
  | 'disabled';

export type CardTileSize = 'mini' | 'grid' | 'slot';

const SIZE_MAP: Record<CardTileSize, { w: number; h: number }> = {
  mini: { w: 40, h: 55 },
  grid: { w: 68, h: 94 },
  slot: { w: 94, h: 129 },
};

const QTY_POSITIONS: Record<
  1 | 2 | 3,
  readonly { x: number; y: number; scale: number }[]
> = {
  1: [{ x: 32, y: 44, scale: 1.2 }],
  2: [
    { x: 32, y: 28, scale: 0.95 },
    { x: 32, y: 60, scale: 0.95 },
  ],
  3: [
    { x: 32, y: 20, scale: 0.8 },
    { x: 32, y: 44, scale: 0.8 },
    { x: 32, y: 68, scale: 0.8 },
  ],
};

function renderShapeNode(shape: Shape, fill: string) {
  switch (shape) {
    case 'circle':
      return (
        <circle
          cx="12"
          cy="12"
          r="10"
          fill={fill}
          stroke="#0C1324"
          strokeWidth="1.5"
        />
      );
    case 'triangle':
      return (
        <path
          d="M12 2 L22 21 H2 Z"
          fill={fill}
          stroke="#0C1324"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      );
    case 'square':
      return (
        <rect
          x="3"
          y="3"
          width="18"
          height="18"
          rx="2"
          fill={fill}
          stroke="#0C1324"
          strokeWidth="1.5"
        />
      );
    case 'star':
      return (
        <path
          d="M12 1.5 l3 6.8 7.4 .7 -5.6 4.9 1.7 7.2 L12 17.3 5.5 21.1 l1.7 -7.2 L1.6 9 l7.4 -.7 z"
          fill={fill}
          stroke="#0C1324"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      );
  }
}

function patternFillId(colour: Colour, uid: string): string {
  if (colour === 'red') return '#E0533F';
  return `url(#pat-${colour}-${uid})`;
}

export type CardTileProps = {
  id: CardId;
  size?: CardTileSize | undefined;
  state?: CardTileState | undefined;
  starterDot?: boolean | undefined;
  counterexampleDot?: boolean | undefined;
  tiltDeg?: number | undefined;
  onClick?: (() => void) | undefined;
  tabIndex?: number | undefined;
  role?: string | undefined;
  ariaSelected?: boolean | undefined;
  onKeyDown?: ((e: React.KeyboardEvent<HTMLButtonElement>) => void) | undefined;
  buttonRef?: ((el: HTMLButtonElement | null) => void) | undefined;
};

export const CardTile = memo(function CardTile({
  id,
  size = 'grid',
  state = 'default',
  starterDot = false,
  counterexampleDot = false,
  tiltDeg = 0,
  onClick,
  tabIndex,
  role,
  ariaSelected,
  onKeyDown,
  buttonRef,
}: CardTileProps) {
  const uid = useId().replace(/:/g, '');
  const card = cardOf(id);
  const dims = SIZE_MAP[size];
  const fill = patternFillId(card.colour, uid);
  const positions = QTY_POSITIONS[card.qty];
  const label = cardName(id);

  const stateClass = state !== 'default' ? ` ${state}` : '';
  const ringStroke =
    state === 'selected'
      ? '#E9CE8F'
      : state === 'accepted'
        ? '#34D399'
        : state === 'rejected'
          ? '#B85252'
          : undefined;

  const svg = (
    <svg
      width={dims.w}
      height={dims.h}
      viewBox="0 0 64 88"
      fill="none"
      aria-hidden="true"
      style={tiltDeg !== 0 ? { transform: `rotate(${tiltDeg}deg)` } : undefined}
    >
      <defs>
        <linearGradient id={`parch-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F7F0DD" />
          <stop offset="100%" stopColor="#E6DAC0" />
        </linearGradient>
        <pattern
          id={`pat-blue-${uid}`}
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
        >
          <rect width="4" height="4" fill="#EFE6D0" />
          <rect width="4" height="2" fill="#3F7FE6" />
        </pattern>
        <pattern
          id={`pat-yellow-${uid}`}
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
        >
          <rect width="4" height="4" fill="#F2C14E" fillOpacity="0.25" />
          <circle cx="2" cy="2" r="1.2" fill="#F2C14E" />
        </pattern>
        <pattern
          id={`pat-green-${uid}`}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
        >
          <rect width="6" height="6" fill="#43A878" fillOpacity="0.18" />
          <path
            d="M0 6L6 0M-1 1L1 -1M5 7L7 5"
            stroke="#43A878"
            strokeWidth="1.1"
          />
          <path
            d="M0 0L6 6M-1 5L1 7M5 -1L7 1"
            stroke="#43A878"
            strokeWidth="1.1"
          />
        </pattern>
      </defs>

      <rect
        x="1"
        y="1"
        width="62"
        height="86"
        rx="9"
        fill={`url(#parch-${uid})`}
        stroke={ringStroke ?? 'rgba(138, 106, 43, 0.48)'}
        strokeWidth={ringStroke ? 2.4 : 1.1}
      />
      <rect
        x="4"
        y="4"
        width="56"
        height="80"
        rx="6"
        fill="none"
        stroke="rgba(138, 106, 43, 0.28)"
        strokeWidth="0.75"
      />
      <path
        d="M6.5 9.5V6.5H9.5M54.5 6.5H57.5V9.5M6.5 78.5V81.5H9.5M54.5 81.5H57.5V78.5"
        stroke="rgba(138, 106, 43, 0.45)"
        strokeWidth="0.85"
        strokeLinecap="round"
      />

      {positions.map((pos, idx) => (
        <g
          key={idx}
          transform={`translate(${pos.x}, ${pos.y}) scale(${pos.scale}) translate(-12, -12)`}
        >
          {renderShapeNode(card.shape, fill)}
        </g>
      ))}

      {state === 'rejected' && (
        <line
          x1="8"
          y1="80"
          x2="56"
          y2="8"
          stroke="#B85252"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeOpacity="0.72"
        />
      )}
    </svg>
  );

  const cornerBadge =
    state === 'accepted' ? (
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '3px',
          right: '3px',
          width: size === 'mini' ? '14px' : '18px',
          height: size === 'mini' ? '14px' : '18px',
          borderRadius: '50%',
          background: '#34D399',
          color: '#070B16',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 0 8px rgba(52, 211, 153, 0.75)',
        }}
      >
        <CheckGlyph size={size === 'mini' ? 10 : 12} color="#070B16" />
      </span>
    ) : state === 'rejected' ? (
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '3px',
          right: '3px',
          width: size === 'mini' ? '14px' : '18px',
          height: size === 'mini' ? '14px' : '18px',
          borderRadius: '50%',
          background: '#6E262A',
          border: '1px solid #B85252',
          color: '#F6EFDF',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <CrossGlyph size={size === 'mini' ? 10 : 12} color="#F6EFDF" />
      </span>
    ) : null;

  const starterBadge = starterDot ? (
    <span
      aria-hidden="true"
      style={{
        position: 'absolute',
        bottom: '3px',
        left: '3px',
        width: '7px',
        height: '7px',
        borderRadius: '50%',
        background: '#D9B565',
        border: '1px solid #070B16',
      }}
    />
  ) : null;

  const counterBadge = counterexampleDot ? (
    <span
      aria-hidden="true"
      title="Counterexample: broke first guess"
      style={{
        position: 'absolute',
        bottom: '2px',
        right: '2px',
        width: size === 'mini' ? '13px' : '15px',
        height: size === 'mini' ? '13px' : '15px',
        borderRadius: '50%',
        background: '#FFC857',
        color: '#070B16',
        border: '1px solid #070B16',
        fontFamily: 'var(--font-mono)',
        fontSize: '9px',
        fontWeight: 800,
        lineHeight: 1,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 0 8px rgba(255, 200, 87, 0.85)',
      }}
    >
      !
    </span>
  ) : null;

  const statusText = `${
    state === 'accepted'
      ? ', accepted'
      : state === 'rejected'
        ? ', rejected'
        : state === 'selected'
          ? ', selected'
          : ''
  }${counterexampleDot ? ', broke first guess' : ''}`;

  if (!onClick) {
    return (
      <span
        className={`card-tile${stateClass}`}
        aria-label={`${label}${statusText}`}
        style={{ width: dims.w, height: dims.h }}
      >
        {svg}
        {cornerBadge}
        {starterBadge}
        {counterBadge}
      </span>
    );
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className={`card-tile${stateClass}`}
      onClick={onClick}
      onKeyDown={onKeyDown}
      disabled={state === 'disabled'}
      tabIndex={tabIndex}
      role={role}
      aria-selected={ariaSelected}
      aria-label={`${label}${statusText}`}
      style={{ width: dims.w, height: dims.h }}
    >
      {svg}
      {cornerBadge}
      {starterBadge}
      {counterBadge}
    </button>
  );
});
