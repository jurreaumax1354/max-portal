import * as THREE from "three";

// CPU depth buffer for the Arena's opaque meshes. Keep the same scene, camera,
// raycasting and motion timeline on devices without a WebGL2 context.
export class SoftwareBoard {
  readonly domElement = document.createElement("canvas");
  private ctx: CanvasRenderingContext2D;
  constructor() {
    const context = this.domElement.getContext("2d", { alpha: false });
    if (!context) throw new Error("Canvas 2D is unavailable");
    this.ctx = context;
  }
  private frame!: ImageData;
  private depth!: Float32Array;
  private vertices = new Float32Array(0);

  private backdrop?: {
    projection: THREE.Matrix4;
    motion: object;
    pixels: Uint8ClampedArray;
    depth: Float32Array;
  };

  invalidate() {
    this.backdrop = undefined;
  }

  setSize(width: number, height: number) {
    this.invalidate();
    const scale = Math.min(1.5, 880 / Math.max(width, height));
    const w = this.domElement.width = Math.round(width * scale);
    const h = this.domElement.height = Math.round(height * scale);
    this.frame = this.ctx.createImageData(w, h);
    this.depth = new Float32Array(w * h);
  }

  render(scene: THREE.Scene, camera: THREE.Camera, motion: object | null, moving: THREE.Object3D[]) {
    if (!this.frame) return;
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const normal = new THREE.Matrix3();
    const projection = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const key = scene.children.find((item): item is THREE.DirectionalLight => item instanceof THREE.DirectionalLight);
    const light = key?.position.clone().normalize() ?? new THREE.Vector3(-.5, .8, .35).normalize();
    const tint = key?.color.clone().convertLinearToSRGB().lerp(new THREE.Color(1,1,1), .58) ?? new THREE.Color(1,1,1);
    const half = camera.position.clone().normalize().add(light).normalize();
    const { width, height, data } = this.frame;
    const rasterize = (mesh: THREE.Object3D) => {
      if (!(mesh instanceof THREE.Mesh) || mesh.geometry.type === "PlaneGeometry") return;
      const geometry: THREE.BufferGeometry = mesh.geometry;
      const { position, normal: normals } = geometry.attributes;
      const indices = geometry.index?.array;
      const material = mesh.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
      const color = material.color.clone().convertLinearToSRGB();
      const lit = material instanceof THREE.MeshStandardMaterial;
      const roughness = lit ? material.roughness : 1;
      const metalness = lit ? material.metalness : 0;
      const gloss = (1 - roughness) * (55 + 126 * metalness);
      const exponent = 12 + (1 - roughness) * 31;
      projection.multiplyMatrices(vp, mesh.matrixWorld);
      normal.getNormalMatrix(mesh.matrixWorld);
      if (this.vertices.length < position.count * 5) this.vertices = new Float32Array(position.count * 5);
      const points = this.vertices;
      for (let i = 0; i < position.count; i++) {
        const j = i * 5;
        v.fromBufferAttribute(position, i).applyMatrix4(projection);
        points[j] = (1 + v.x) * width / 2;
        points[j+1] = (1 - v.y) * height / 2;
        points[j+2] = v.z;
        v.fromBufferAttribute(normals, i).applyNormalMatrix(normal);
        points[j+3] = lit ? .46 + .62 * Math.max(0, v.dot(light)) : 1;
        points[j+4] = gloss ? gloss * Math.pow(Math.max(0, v.dot(half)), exponent) : 0;
      }

      // Interpolate depth and vertex lighting in screen space.
      for (let i = 0; i < (indices?.length ?? position.count); i += 3) {
        const a = (indices?.[i] ?? i)*5;
        const b = (indices?.[i+1] ?? i+1)*5;
        const c = (indices?.[i+2] ?? i+2)*5;
        const x = points[a], y = points[a+1];
        const dx = points[b]-x, dy = points[b+1]-y;
        const ex = points[c]-x, ey = points[c+1]-y;
        const area = dx*ey - dy*ex;
        if (area >= 0) continue;
        const left = Math.max(0, Math.ceil(x + Math.min(0,dx,ex)));
        const right = Math.min(width-1, x + Math.max(0,dx,ex));
        const top = Math.max(0, Math.ceil(y + Math.min(0,dy,ey)));
        const bottom = Math.min(height-1, y + Math.max(0,dy,ey));
        for (let row = top; row <= bottom; row++) {
          for (let col = left; col <= right; col++) {
            const u = ((col-x)*ey - (row-y)*ex)/area;
            const t = ((row-y)*dx - (col-x)*dy)/area;
            const w = 1-u-t;
            if (u < 0 || t < 0 || w < 0) continue;
            const index = row*width + col;
            const z = w*points[a+2]+u*points[b+2]+t*points[c+2];
            if (z >= this.depth[index]) continue;
            this.depth[index] = z;
            const diffuse = 255*(w*points[a+3]+u*points[b+3]+t*points[c+3]);
            const shine = w*points[a+4]+u*points[b+4]+t*points[c+4];
            data[index*4] = color.r*diffuse + shine*tint.r;
            data[index*4+1] = color.g*diffuse + shine*tint.g;
            data[index*4+2] = color.b*diffuse + shine*tint.b;
          }
        }
      }
    };

    // A move only changes the mover, castling rook and captured piece.
    // Cache both buffers so stationary pieces still occlude the moving ones.
    if (this.backdrop && this.backdrop.motion === motion && this.backdrop.projection.equals(vp)) {
      data.set(this.backdrop.pixels);
      this.depth.set(this.backdrop.depth);
    } else {
      this.depth.fill(Infinity);
      const bg = scene.background instanceof THREE.Color ? scene.background.getHex() : 0x101e1d;
      new Uint32Array(data.buffer).fill(0xff000000 | ((bg & 255) << 16) | (bg & 0xff00) | (bg >> 16));
      for (const group of moving) group.visible = false;
      scene.traverseVisible(rasterize);
      for (const group of moving) group.visible = true;
      this.backdrop = motion ? { projection: vp, motion, pixels: data.slice(), depth: this.depth.slice() } : undefined;
    }
    for (const group of moving) group.traverseVisible(rasterize);
    this.ctx.putImageData(this.frame, 0, 0);
  }
}
