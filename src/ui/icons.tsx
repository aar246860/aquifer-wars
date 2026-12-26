import type { ReactElement } from 'react';
import { GLYPHS, type GlyphName } from './glyphs';

export const Icon = ({ name, size = 30 }: { name: GlyphName; size?: number }): ReactElement => (
  <svg className="glyph" width={size} height={size} viewBox="0 0 512 512" fill="currentColor" aria-hidden="true"><path d={GLYPHS[name]} /></svg>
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
