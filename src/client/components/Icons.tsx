import type { Shape } from '../../shared';

export const CheckGlyph = ({
  size = 16,
  color = 'currentColor',
}: {
  size?: number;
  color?: string;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M3 8.5L6.5 12L13 4.5"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const CrossGlyph = ({
  size = 16,
  color = 'currentColor',
}: {
  size?: number;
  color?: string;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M4 4L12 12M12 4L4 12"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

export const ShapeGlyph = ({
  shape,
  size = 16,
}: {
  shape: Shape;
  size?: number;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    {shape === 'circle' && (
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke="currentColor"
        strokeWidth="2"
      />
    )}
    {shape === 'triangle' && (
      <path
        d="M12 3L21 19.5H3Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    )}
    {shape === 'square' && (
      <rect
        x="4"
        y="4"
        width="16"
        height="16"
        rx="2"
        stroke="currentColor"
        strokeWidth="2"
      />
    )}
    {shape === 'star' && (
      <path
        d="M12 2.2l2.8 6.3 6.8.7-5.1 4.5 1.5 6.6-6-3.5-6 3.5 1.5-6.6-5.1-4.5 6.8-.7z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
    )}
  </svg>
);

export const GearIcon = ({ size = 18 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    aria-hidden="true"
  >
    <circle cx="10" cy="10" r="3" stroke="currentColor" strokeWidth="1.7" />
    <path
      d="M10 2v2.2M10 15.8V18M2 10h2.2M15.8 10H18M4.3 4.3l1.6 1.6M14.1 14.1l1.6 1.6M15.7 4.3l-1.6 1.6M5.9 14.1l-1.6 1.6"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

export const SpeakerIcon = ({
  muted,
  size = 18,
}: {
  muted: boolean;
  size?: number;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M3 7.5H6.5L11 3.8V16.2L6.5 12.5H3V7.5Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    {muted ? (
      <path
        d="M14 7L18 13M18 7L14 13"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    ) : (
      <path
        d="M14 7.2a4 4 0 010 5.6M16.2 5a7 7 0 010 10"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    )}
  </svg>
);

export const KeyIcon = ({ size = 14 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <circle cx="5.5" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M8.7 8H14.5M12.5 8V10.5M14.5 8V10"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

export const MapIcon = ({ size = 16 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="2"
      y="2"
      width="5"
      height="5"
      rx="1"
      stroke="currentColor"
      strokeWidth="1.4"
    />
    <rect
      x="9"
      y="2"
      width="5"
      height="5"
      rx="1"
      stroke="currentColor"
      strokeWidth="1.4"
    />
    <rect
      x="2"
      y="9"
      width="5"
      height="5"
      rx="1"
      stroke="currentColor"
      strokeWidth="1.4"
    />
    <rect
      x="9"
      y="9"
      width="5"
      height="5"
      rx="1"
      fill="currentColor"
      fillOpacity="0.35"
      stroke="currentColor"
      strokeWidth="1.4"
    />
  </svg>
);

export const LockSealIcon = ({
  unlocked,
  size = 18,
}: {
  unlocked: boolean;
  size?: number;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="4"
      y="9"
      width="12"
      height="9"
      rx="2.5"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <path
      d={
        unlocked
          ? 'M6.5 9V5.8A3.5 3.5 0 0 1 13.5 5.2'
          : 'M6.5 9V6A3.5 3.5 0 0 1 13.5 6V9'
      }
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    <circle cx="10" cy="13.5" r="1.3" fill="currentColor" />
  </svg>
);
