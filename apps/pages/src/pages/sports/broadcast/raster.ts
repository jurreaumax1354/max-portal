import * as T from "three";
// Both backends consume the same indexed world meshes. No marker substitution.
export function raster(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  w: number,
  h: number,
) {
  const layer = document.createElement("canvas");
  layer.width = w;
  layer.height = h;
  const gl = layer.getContext("webgl2", { alpha: true, antialias: true });
  if (gl) {
    const renderer = new T.WebGLRenderer({
      canvas: layer,
      context: gl,
      alpha: true,
      antialias: true,
    });
    renderer.setSize(w, h, false);
    return {
      mode: "WebGL2",
      render() {
        if (gl.isContextLost()) throw Error("Context lost");
        renderer.render(scene, camera);
        return layer;
      },
      dispose() {
        renderer.dispose();
        renderer.forceContextLoss();
      },
    };
  }
  const ctx = layer.getContext("2d")!,
    image = ctx.createImageData(w, h),
    pixels = new Uint32Array(image.data.buffer),
    depth = new Float32Array(w * h);
  const vp = new T.Matrix4(),
    mat = new T.Matrix4(),
    normal = new T.Matrix3(),
    n = new T.Vector3(),
    p = new T.Vector3(),
    light = new T.Vector3(-0.5, 1, 0.6).normalize(),
    view = new T.Vector3(),
    rgb = new T.Color();
  const projected = new Float64Array(4096);
  function draw(obj: T.Object3D) {
    if (!(obj instanceof T.Mesh)) return;
    const geo = obj.geometry,
      xyz = geo.attributes.position,
      norm = geo.attributes.normal,
      indices = geo.index.array;
    mat.multiplyMatrices(vp, obj.matrixWorld);
    normal.getNormalMatrix(obj.matrixWorld);
    view
      .setFromMatrixPosition(obj.matrixWorld)
      .sub(camera.position)
      .normalize();
    rgb.copy(obj.material.color).convertLinearToSRGB();
    const red = rgb.r * 255,
      green = rgb.g * 255,
      blue = rgb.b * 255;
    for (let i = 0; i < xyz.count; i++) {
      p.fromBufferAttribute(xyz, i).applyMatrix4(mat);
      n.fromBufferAttribute(norm, i).applyMatrix3(normal).normalize();
      const j = i * 4;
      projected[j] = (p.x + 1) * w * 0.5;
      projected[j + 1] = (1 - p.y) * h * 0.5;
      projected[j + 2] = p.z;
      projected[j + 3] =
        0.45 +
        0.58 * Math.max(0, n.dot(light)) +
        0.12 * n.y +
        0.24 * Math.pow(1 - Math.abs(n.dot(view)), 4) +
        0.24 * Math.pow(Math.max(0, n.dot(light)), 20);
    }
    const a = projected;
    for (let i = 0; i < indices.length; i += 3) {
      const A = 4 * indices[i],
        B = 4 * indices[i + 1],
        C = 4 * indices[i + 2],
        ax = a[A],
        ay = a[A + 1],
        bx = a[B],
        by = a[B + 1],
        cx = a[C],
        cy = a[C + 1],
        ux = bx - ax,
        uy = by - ay,
        vx = cx - ax,
        vy = cy - ay,
        det = ux * vy - uy * vx;
      if (det >= -0.001 || a[A + 2] > 1 || a[A + 2] < -1) continue;
      const left = Math.max(0, Math.floor(Math.min(ax, bx, cx))),
        right = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx))),
        top = Math.max(0, Math.floor(Math.min(ay, by, cy))),
        bottom = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let y = top; y <= bottom; y++)
        for (let x = left; x <= right; x++) {
          const dx = x + 0.5 - ax,
            dy = y + 0.5 - ay,
            u = (dx * vy - dy * vx) / det,
            v = (dy * ux - dx * uy) / det,
            t = 1 - u - v;
          if (t < 0 || u < 0 || v < 0) continue;
          const z = t * a[A + 2] + u * a[B + 2] + v * a[C + 2],
            k = x + y * w;
          if (z >= depth[k]) continue;
          depth[k] = z;
          const l = t * a[A + 3] + u * a[B + 3] + v * a[C + 3];
          pixels[k] =
            0xff000000 |
            (Math.min(255, l * blue) << 16) |
            (Math.min(255, l * green) << 8) |
            Math.min(255, l * red);
        }
    }
  }
  return {
    mode: "CPU mesh",
    render() {
      pixels.fill(0);
      depth.fill(Infinity);
      scene.updateMatrixWorld();
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      scene.traverseVisible(draw);
      ctx.putImageData(image, 0, 0);
      return layer;
    },
    dispose() {
      layer.width = 0;
    },
  };
}
