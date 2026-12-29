/** Digits and a plus sign, drawn once into one picture: red is the figure, green its dark border as well. */
export const GLYPHS = { cols: 4, rows: 3, w: 64, h: 80 } as const;

export async function glyphSheet(): Promise<HTMLCanvasElement> {
  const { cols, rows, w, h } = GLYPHS, canvas = Object.assign(document.createElement('canvas'), { width: cols * w, height: rows * h }), c = canvas.getContext('2d')!, font = '700 60px "Aquifer Digits", sans-serif';
  await document.fonts.load(font, '0123456789+').catch(() => undefined);
  c.fillStyle = '#000'; c.fillRect(0, 0, canvas.width, canvas.height); c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  Array.from('0123456789+').forEach((s, i) => {
    const x = ((i % cols) + 0.5) * w, y = (Math.floor(i / cols) + 0.54) * h;
    c.strokeStyle = '#0f0'; c.lineWidth = 11; c.strokeText(s, x, y); c.fillStyle = '#ff0'; c.fillText(s, x, y);
  });
  return canvas;
}
