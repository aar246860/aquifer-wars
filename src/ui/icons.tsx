import type { ReactElement } from 'react';
import type { IconName } from './commandCard';

/** 24x24 line icons, drawn on whole pixels to match the hard-edged HUD. */
const P: Record<IconName, ReactElement> = {
  move: <><path d="M4 12h13" /><path d="M12 6l6 6-6 6" /></>,
  stop: <path d="M8 4h8l4 4v8l-4 4H8l-4-4V8z" />,
  attack: <><circle cx="12" cy="12" r="6" /><path d="M12 2v6M12 16v6M2 12h6M16 12h6" /></>,
  hold: <><path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" /><path d="M12 8v8" /></>,
  patrol: <><path d="M4 8h13l-3-4M20 16H7l3 4" /></>,
  gather: <><path d="M6 10v10M12 6v14M18 12v8" /><path d="M3 10h6M9 6h6M15 12h6" /></>,
  build: <><path d="M4 20V10h6v10M10 20V4h10v16M3 20h18" /><path d="M14 8h2M14 12h2M14 16h2" /></>,
  repair: <><path d="M4 20l9-9" /><path d="M20 7a5 5 0 1 1-4-4l-2 4 2 2z" /></>,
  rally: <><path d="M6 21V3" /><path d="M6 4h13l-4 4 4 4H6" /></>,
  cancel: <path d="M5 5l14 14M19 5L5 19" />,
  wall: <><path d="M5 21V6l2-3 2 3v15M10 21V6l2-3 2 3v15M15 21V6l2-3 2 3v15" /><path d="M3 21h18" /></>,
  deploy: <><path d="M12 3L3 20h18z" /><path d="M7.500 11.500h9L12 20z" /></>,
  undeploy: <><path d="M4 16h16v4H4zM7 16v-5h8v5M15 12l6-4" /></>,
  implicit: <><path d="M5 4h14v16H5z" /><path d="M5 9h14M5 15h14M12 4v16" /></>,
  burrow: <><path d="M12 2v11M7 9l5 5 5-5" /><path d="M3 18h5M16 18h5M10 21h4" /></>,
  surface: <><path d="M12 15V3M7 8l5-5 5 5" /><path d="M3 18h5M16 18h5M10 21h4" /></>,
  ceasefire: <><path d="M12 3v11" /><circle cx="12" cy="17" r="4" /><path d="M16 5h4M16 9h4" /></>,
  fire: <path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 4 4 1-2 1-5 0-8z" />,
};

export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }): ReactElement => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" aria-hidden="true">
    {P[name]}
  </svg>
);

/** Resource marks reuse the shapes seen on the map: a cased well, a compute node, a bandwidth gauge. */
export const DataMark = (): ReactElement => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M4 5h8v9H4z" fill="#4E86B0" /><path d="M4 5h3v9H4z" fill="#7FC4EE" /><path d="M2 2h12v3H2z" fill="#DCE6EA" /><path d="M1 14h14v2H1z" fill="#A79E8B" />
  </svg>
);
export const ComputeMark = (): ReactElement => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M4 1h8l3 3v8l-3 3H4l-3-3V4z" fill="#465046" /><path d="M5 5h6v6H5z" fill="#A6DB5E" /><path d="M5 5h3v3H5z" fill="#D9F5B0" />
  </svg>
);
export const BandwidthMark = (): ReactElement => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M1 10h3v5H1zM6 6h3v9H6zM11 1h4v14h-4z" fill="#C59B27" />
  </svg>
);
