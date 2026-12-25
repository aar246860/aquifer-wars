/** Types of the few parts of three.js that renderer.ts uses. The package itself comes without any. */
declare module 'three' {
  export const GLSL3: string;
  export const HalfFloatType: number, UnsignedByteType: number, UnsignedShortType: number, UnsignedInt101111Type: number, RedFormat: number, RGBFormat: number;
  export const LinearFilter: number, LinearMipmapLinearFilter: number, NearestFilter: number, RepeatWrapping: number, NoToneMapping: number;
  export const LinearSRGBColorSpace: string;
  export interface IUniform { value: unknown }
  export class Vector2 { x: number; y: number; constructor(x?: number, y?: number); set(x: number, y: number): this }
  export class Vector3 { x: number; y: number; z: number; constructor(x?: number, y?: number, z?: number); set(x: number, y: number, z: number): this; copy(v: Vector3): this; sub(v: Vector3): this; normalize(): this }
  export class Matrix4 { multiplyMatrices(a: Matrix4, b: Matrix4): this; copy(m: Matrix4): this }
  export class Object3D {
    readonly position: Vector3;
    readonly rotation: { set(x: number, y: number, z: number, order?: string): void };
    matrixWorld: Matrix4; matrixWorldInverse: Matrix4; frustumCulled: boolean;
    add(...children: Object3D[]): this;
    lookAt(x: number, y: number, z: number): void;
    updateMatrixWorld(force?: boolean): void;
  }
  export class Scene extends Object3D {}
  export class Bone extends Object3D {}
  export class Camera extends Object3D { projectionMatrix: Matrix4; projectionMatrixInverse: Matrix4 }
  export class PerspectiveCamera extends Camera { aspect: number; constructor(fov: number, aspect: number, near: number, far: number); updateProjectionMatrix(): void }
  export class OrthographicCamera extends Camera { constructor(left: number, right: number, top: number, bottom: number, near: number, far: number) }
  export class BufferAttribute { readonly array: ArrayBufferView; constructor(array: ArrayBufferView, size: number, normalized?: boolean) }
  export class BufferGeometry { readonly attributes: Record<string, BufferAttribute>; readonly index: BufferAttribute | null; setAttribute(name: string, a: BufferAttribute): this; setIndex(a: BufferAttribute): this; dispose(): void }
  export class ShaderMaterial { readonly uniforms: Record<string, IUniform>; constructor(options: object); dispose(): void }
  export class Mesh extends Object3D { geometry: BufferGeometry; material: ShaderMaterial; constructor(g: BufferGeometry, m: ShaderMaterial) }
  export class Skeleton { constructor(bones: Bone[]); dispose(): void }
  export class SkinnedMesh extends Mesh { skeleton: Skeleton; bind(s: Skeleton, m?: Matrix4): void }
  export class Texture { dispose(): void }
  export class DepthTexture extends Texture { constructor(w: number, h: number, type?: number) }
  export class WebGLRenderTarget { readonly texture: Texture; readonly depthTexture: DepthTexture | null; readonly width: number; readonly height: number; constructor(w: number, h: number, options?: object); dispose(): void }
  export class WebGLRenderer {
    toneMapping: number; outputColorSpace: string; autoClear: boolean;
    readonly debug: { checkShaderErrors: boolean };
    constructor(options: { canvas: HTMLCanvasElement; context: WebGL2RenderingContext });
    getContext(): WebGL2RenderingContext;
    setPixelRatio(k: number): void; setSize(w: number, h: number, style?: boolean): void; setViewport(x: number, y: number, w: number, h: number): void;
    setRenderTarget(t: WebGLRenderTarget | null): void; setClearColor(color: number, alpha: number): void; clear(color?: boolean, depth?: boolean, stencil?: boolean): void;
    render(scene: Scene, camera: Camera): void; compileAsync(scene: Scene, camera: Camera): Promise<unknown>;
    dispose(): void; forceContextLoss(): void;
  }
}
