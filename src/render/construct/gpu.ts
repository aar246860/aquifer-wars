import { STRIDE, type Batch } from './kit';

/** Parts of building sites for the card. */
export interface Works {
  /** On the ground, under everybody. */
  floor: Batch;
  body: Batch;
  /** Pairs: how many sprites come before, and up to which part of `body` is drawn then. */
  order: number[];
  /** Shadows of buildings that are only partly there: like sprites, but nothing else of them is drawn. */
  shades: number[];
}

/** Brings the parts onto the card and draws stretches of them. */
export class SitePainter {
  private readonly vao: WebGLVertexArrayObject;
  private readonly floor: WebGLBuffer;
  private readonly body: WebGLBuffer;

  constructor(private readonly gl: WebGL2RenderingContext, corner: WebGLBuffer) {
    this.floor = gl.createBuffer(); this.body = gl.createBuffer(); this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (let i = 1; i <= STRIDE / 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
  }

  load(works: Works): void {
    const { gl } = this;
    for (const [buffer, b] of [[this.floor, works.floor], [this.body, works.body]] as const) if (b.n > 0) { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, b.data.subarray(0, b.n * STRIDE), gl.DYNAMIC_DRAW); }
  }

  draw(which: 'floor' | 'body', from: number, to: number): void {
    if (to <= from) return;
    const { gl } = this;
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this[which]);
    for (let i = 0; i < STRIDE / 4; i++) gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, STRIDE * 4, from * STRIDE * 4 + i * 16);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from);
  }
}
