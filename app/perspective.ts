import { clamp } from "./story";

// Project Web Mercator onto a tilted plane. Keep the same homogeneous
// denominator for GPU map tiles, CPU route vertices and inverse tile planning.
export function perspective(frame, o, motion) {
  const { W, H, x, y, X, Y, scale, end } = frame;
  const amount = motion.tilt * (1 - end);
  const bearing = Math.atan2(Math.sin(motion.angle), Math.cos(motion.angle));
  const angle = bearing * (1 - end);
  if ((amount < 0.001 && Math.abs(angle) < 0.001) || !o.tilt || !renderer())
    return null;
  const pitch = (amount * o.tilt * Math.PI) / 180;
  const c = Math.cos(pitch),
    s = Math.min(
      Math.sin(pitch) / (H * 1.85),
      (c * 0.55) / Math.max(H * 0.61, Y(y)),
    );
  const a = Math.cos(angle),
    b = Math.sin(angle);
  const zoom =
    scale *
    (1 + amount * ({ Close: 1.6, Balanced: 1, Wide: 0.35 }[o.range] ?? 1));
  // Keep a small amount of pan damping after rotating into travel space.
  const dx = (x - motion.x) * zoom,
    dy = (y - motion.y) * zoom;
  const trailX = W * (0.5 + 0.14 * Math.tanh((dx * a - dy * b) / (W * 0.14)));
  const trailY =
    H * (0.61 + 0.09 * Math.tanh((c * (dx * b + dy * a)) / (H * 0.09)));
  const ox = X(x) * (1 - amount) + trailX * amount,
    oy = Y(y) * (1 - amount) + trailY * amount;
  const ax = o.camera === "Follow" ? ox : X(x),
    ay = o.camera === "Follow" ? oy : Y(y);
  function project(px, py) {
    const u = (px - x) * zoom,
      v = (py - y) * zoom;
    const j = u * a - v * b,
      l = u * b + v * a;
    const d = 1 - s * l;
    // Keep behind-camera segments on the near side for canvas clipping.
    const inv = 1 / Math.max(0.05, d);
    return { u: ax + j * inv, v: ay + c * l * inv };
  }
  function ground(u, v) {
    const l = (v - ay) / (c + s * (v - ay)),
      j = (u - ax) * (1 - s * l);
    return { x: x + (a * j + b * l) / zoom, y: y + (a * l - b * j) / zoom };
  }
  // Narrow horizontal slices avoid loading the empty corners of a rotated rectangle.
  const bands = [];
  for (let i = 0; i < 10; i++) {
    const top = (H * i) / 10,
      bottom = (H * (i + 1)) / 10;
    const corners = [
      ground(0, top),
      ground(W, top),
      ground(0, bottom),
      ground(W, bottom),
    ];
    const xs = corners.map((q) => q.x),
      ys = corners.map((q) => q.y);
    bands.push({
      left: Math.min(...xs),
      right: Math.max(...xs),
      top: Math.min(...ys),
      bottom: Math.max(...ys),
      scale: zoom * clamp(1 + (s * (bottom - ay)) / c, 0.5, 1.4),
    });
  }
  return { project, bands, amount, ax, ay, a, b, c, s, zoom };
}

let gpu: ReturnType<typeof createRenderer> | null | undefined;
function renderer() {
  if (gpu === undefined) {
    try {
      gpu = createRenderer();
    } catch {
      gpu = null;
    }
  }
  return gpu && !gpu.gl.isContextLost() ? gpu : null;
}
function createRenderer() {
  const surface = new OffscreenCanvas(1, 1);
  const gl = surface.getContext("webgl", { alpha: false, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  function shader(type, source) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    gl.attachShader(program, sh);
    gl.deleteShader(sh);
  }
  shader(
    gl.VERTEX_SHADER,
    `
 attribute vec2 uv;
 uniform vec3 tile;
 uniform vec4 plane;
 uniform vec4 screen;
 varying vec2 tex;
 void main(){
 vec2 xy=tile.xy+uv*tile.z;
 vec2 p=mat2(plane.x,plane.y,-plane.y,plane.x)*xy;
 float w=1.0-plane.w*p.y;
 vec2 pos=screen.xy*w+vec2(p.x,p.y*plane.z);
 gl_Position=vec4(pos*screen.zw+vec2(-w,w),0.,w);
 tex=uv;
 }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `
 precision mediump float;
 uniform sampler2D image;
 varying vec2 tex;
 void main(){gl_FragColor=texture2D(image,tex);}`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const uv = gl.getAttribLocation(program, "uv");
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
  const tile = gl.getUniformLocation(program, "tile"),
    plane = gl.getUniformLocation(program, "plane"),
    screen = gl.getUniformLocation(program, "screen");
  const textures = new Map<ImageBitmap, WebGLTexture>();
  surface.addEventListener("webglcontextlost", () => {
    gpu = undefined;
  });
  function paint(g, frame, tiles) {
    const { W, H, x, y, lens } = frame;
    const { ax, ay, a, b, c, s, zoom } = lens;
    if (surface.width !== W || surface.height !== H) {
      surface.width = W;
      surface.height = H;
    }
    gl.viewport(0, 0, W, H);
    gl.clearColor(0.06, 0.16, 0.13, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4f(plane, a, b, c, s);
    gl.uniform4f(screen, ax, ay, 2 / W, -2 / H);
    for (const t of tiles) {
      const size = zoom / t.n,
        u = (t.x - x) * zoom,
        v = (t.y - y) * zoom;
      let texture = textures.get(t.img);
      if (!texture) {
        texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR,
        );
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          t.img,
        );
        gl.generateMipmap(gl.TEXTURE_2D);
      } else {
        textures.delete(t.img);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      }
      textures.set(t.img, texture);
      if (textures.size > 384) {
        const oldest = textures.keys().next().value;
        gl.deleteTexture(textures.get(oldest));
        textures.delete(oldest);
      }
      gl.uniform3f(tile, u - 0.15, v - 0.15, size + 0.3);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    g.drawImage(surface, 0, 0);
  }
  return { gl, paint };
}
export function paintGround(g, frame, tiles) {
  renderer()?.paint(g, frame, tiles);
}
