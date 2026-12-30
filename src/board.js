// The board: a billboard of three-sided slats, as in a stadium. Each turn of a slat shows the next picture.
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  VideoTexture,
  WebGLRenderer,
} from 'three';

const ROWS = 40;
const WIDTH = 16;
const TURN = (Math.PI * 2) / 3;

/** One slat: three faces and two caps, one unit high and wide. The shader places, turns and lights it. */
function slats() {
  const apothem = 1 / (2 * Math.sqrt(3));
  const at = [];
  const uv = [];
  const face = [];
  const index = [];
  const corner = (f, v) => {
    const a = f * TURN;
    return [Math.sin(a) * apothem + Math.cos(a) * (v - 0.5), Math.cos(a) * apothem - Math.sin(a) * (v - 0.5)];
  };
  for (let f = 0; f < 3; f++) {
    const n = at.length / 3;
    for (const [x, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const [y, z] = corner(f, v);
      at.push(x - 0.5, y, z);
      uv.push(x, v);
      face.push(f);
    }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  for (const x of [-0.5, 0.5]) {
    const n = at.length / 3;
    for (let f = 0; f < 3; f++) {
      const [y, z] = corner(f, 0);
      at.push(x, y, z);
      uv.push(0.5, 0.5);
      face.push(3);
    }
    index.push(n, n + 1, n + 2);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('face', new BufferAttribute(new Float32Array(face), 1));
  g.setAttribute('row', new InstancedBufferAttribute(Float32Array.from({ length: ROWS }, (_, i) => i), 1));
  g.setIndex(index);
  g.instanceCount = ROWS;
  return g;
}

const vertex = /* glsl */ `
  attribute float face, row;
  uniform float uTurn, uHeight, uHover, uHoverRow, uMirror;
  varying vec2 vUv;
  varying vec3 vNormal2, vView;
  varying float vFace, vDown, vIn;
  const float TURN = 2.0943951;
  void main() {
    float h = uHeight / ${ROWS}.0;
    float stage = floor(uTurn + 0.0001);
    // The turn runs down the board: the top slat starts first.
    float p = clamp((uTurn - stage) * 1.75 - row / ${ROWS}.0 * 0.75, 0.0, 1.0);
    p = p * p * (3.0 - 2.0 * p);
    float d = row - uHoverRow;
    float turned = stage + min(1.0, p + uHover * exp(-d * d / 14.0));
    float a = turned * TURN;
    mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
    vec3 q = vec3(position.x * ${WIDTH}.0, position.yz * h);
    q.yz = r * q.yz;
    q.y += uHeight * 0.5 - (row + 0.5) * h;
    float f = face * TURN;
    vec3 n = face > 2.5 ? vec3(sign(position.x), 0.0, 0.0) : vec3(0.0, sin(f), cos(f));
    n.yz = r * n.yz;
    vUv = vec2(uv.x, 1.0 - (row + 1.0 - uv.y) / ${ROWS}.0);
    vIn = uv.y;
    vFace = face;
    vDown = (uHeight * 0.5 - q.y) / uHeight;
    vec4 view = modelViewMatrix * vec4(q, 1.0);
    vNormal2 = mat3(modelViewMatrix) * n;
    vView = view.xyz;
    gl_Position = projectionMatrix * view;
  }
`;

const fragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap[3];
  uniform vec4 uCrop[3];
  uniform float uMirror, uAlpha;
  varying vec2 vUv;
  varying vec3 vNormal2, vView;
  varying float vFace, vDown, vIn;
  const vec3 INK = vec3(0.149, 0.145, 0.137);
  vec3 look(sampler2D map, vec4 crop) {
    vec4 c = texture2D(map, vUv * crop.xy + crop.zw);
    return mix(INK, c.rgb, c.a);
  }
  void main() {
    vec3 c = INK;
    if (vFace < 0.5) c = look(uMap[0], uCrop[0]);
    else if (vFace < 1.5) c = look(uMap[1], uCrop[1]);
    else if (vFace < 2.5) c = look(uMap[2], uCrop[2]);
    vec3 n = normalize(vNormal2);
    vec3 toEye = normalize(-vView);
    // Printed slats under a light from above: full when they face you, darker as they turn away.
    float facing = max(dot(n, toEye), 0.0);
    c *= mix(0.16, 1.0, smoothstep(0.0, 0.8, facing));
    float shine = pow(max(dot(n, normalize(toEye + vec3(0.0, 0.95, 0.35))), 0.0), 42.0);
    c += shine * 0.34 * step(vFace, 2.5);
    // The gap between two slats.
    float edge = min(vIn, 1.0 - vIn);
    // Never thinner than a pixel, or the line breaks up into dashes.
    c *= mix(0.66, 1.0, smoothstep(0.0, max(0.05, fwidth(vIn) * 1.3), edge));
    float a = uAlpha;
    if (uMirror > 0.0) a *= uMirror * smoothstep(0.42, 1.0, vDown) * 0.5;
    gl_FragColor = vec4(c, a);
  }
`;

function set(texture, mipmaps) {
  // The picture is shown as it is, so nothing converts its colours.
  texture.colorSpace = LinearSRGBColorSpace;
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = mipmaps ? LinearMipmapLinearFilter : LinearFilter;
  texture.generateMipmaps = mipmaps;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export const whole = new Vector4(1, 1, 0, 0);

export function createBoard(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = LinearSRGBColorSpace;
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.5, 200);
  const board = new Group();
  scene.add(board);

  const blank = set(new Texture(Object.assign(document.createElement('canvas'), { width: 1, height: 1 })), false);
  /** What the board can show, in order. A picture that is still loading is ink. */
  const pictures = [];
  const uniforms = {
    uTurn: { value: 0 },
    uHeight: { value: 10 },
    uHover: { value: 0 },
    uHoverRow: { value: 0 },
    uAlpha: { value: 1 },
    uMap: { value: [blank, blank, blank] },
    uCrop: { value: [whole, whole, whole] },
  };
  const material = (mirror) =>
    new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { ...uniforms, uMirror: mirror },
      transparent: true,
      side: DoubleSide,
    });
  const geometry = slats();
  const front = new Mesh(geometry, material({ value: 0 }));
  front.frustumCulled = false;
  front.renderOrder = 2;
  const mirror = { value: 0 };
  const below = new Mesh(geometry, material(mirror));
  below.frustumCulled = false;
  below.scale.y = -1;
  below.renderOrder = 1;
  board.add(front, below);

  // The reads: every viewfinder and tag is a small pane that can lift off the board.
  const lift = { value: 0 };
  const found = { value: 0 };
  let panes = null;
  function setReads(source, boxes) {
    const at = [];
    const uv = [];
    const depth = [];
    const index = [];
    boxes.forEach(({ x, y, w, h }, i) => {
      const n = i * 4;
      // The score bar floats a little higher than the rest, so the depth shows when the camera moves.
      const z = y < 100 ? 0.95 : 0.6;
      for (const [u, v] of [[x, y + h], [x + w, y + h], [x + w, y], [x, y]]) {
        at.push((u / source.width - 0.5) * WIDTH, (0.5 - v / source.height) * 10, 0);
        uv.push(u / source.width, 1 - v / source.height);
        depth.push(z);
      }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setAttribute('depth', new BufferAttribute(new Float32Array(depth), 1));
    g.setIndex(index);
    const texture = set(new CanvasTexture(source), true);
    const pane = (shadow) =>
      new Mesh(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { uMap: { value: texture }, uLift: lift, uFound: found, uShadow: { value: shadow } },
        vertexShader: `attribute float depth; uniform float uLift, uShadow; varying vec2 vUv; varying float vDepth;
          void main() { vUv = uv; vDepth = (depth - 0.6) * 1.5; float up = uLift * depth;
            vec3 at = mix(vec3(position.xy, 0.16 + up), vec3(position.x + up * 0.1, position.y - up * 0.22, 0.12), uShadow);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0); }`,
        fragmentShader: `uniform sampler2D uMap; uniform float uFound, uShadow; varying vec2 vUv; varying float vDepth;
          void main() { vec4 c = texture2D(uMap, vUv, uShadow * 2.0);
            float a = c.a * smoothstep(vDepth, vDepth + 0.35, uFound * 1.35);
            gl_FragColor = vec4(c.rgb * (1.0 - uShadow), a * mix(1.0, 0.5, uShadow)); }`,
      }),
    );
    panes = [pane(1), pane(0)];
    panes.forEach((p, i) => (p.renderOrder = 3 + i));
    board.add(...panes);
    return () => (texture.needsUpdate = true);
  }

  /** Where the board is. `fill` is its width as a part of the window's; x and y are parts of the window from the middle. */
  const pose = { fill: 0.6, x: 0, y: 0, yaw: 0, pitch: 0, roll: 0, height: 10, turn: 0, lift: 0, found: 0, mirror: 0 };
  const lean = { yaw: 0, pitch: 0 };
  const size = new Vector2();
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    size.set(w, h);
    camera.updateProjectionMatrix();
  }

  function place() {
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const far = WIDTH / (pose.fill * 2 * half * camera.aspect);
    camera.position.z = far;
    board.position.set(pose.x * far * half * camera.aspect, pose.y * far * half, 0);
    board.rotation.set(pose.pitch + lean.pitch, pose.yaw + lean.yaw, pose.roll, 'YXZ');
    uniforms.uTurn.value = Math.min(pose.turn, pictures.length - 1);
    uniforms.uHeight.value = pose.height;
    below.position.y = -pose.height - 0.35;
    mirror.value = pose.mirror;
    below.visible = pose.mirror > 0.01;
    lift.value = pose.lift;
    found.value = pose.found;
    panes?.forEach((p) => (p.visible = pose.found > 0.01));
    const stage = Math.floor(uniforms.uTurn.value + 0.0001);
    for (let k = 0; k < 3; k++) {
      const p = pictures[stage + k];
      const f = (stage + k) % 3;
      uniforms.uMap.value[f] = p?.texture ?? blank;
      uniforms.uCrop.value[f] = p?.crop ?? whole;
    }
  }

  const ray = new Raycaster();
  const plane = new Plane();
  const hit = new Vector3();
  const normal = new Vector3();
  /** The slat under a point of the window (-1 to 1), or null when the pointer is beside the board. */
  function rowAt(point) {
    ray.setFromCamera(point, camera);
    board.updateMatrixWorld();
    plane.setFromNormalAndCoplanarPoint(normal.set(0, 0, 1).transformDirection(board.matrixWorld), board.position);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    board.worldToLocal(hit);
    if (Math.abs(hit.x) > WIDTH / 2 || Math.abs(hit.y) > pose.height / 2) return null;
    return (0.5 - hit.y / pose.height) * ROWS - 0.5;
  }

  return {
    pose,
    lean,
    uniforms,
    pictures,
    resize,
    rowAt,
    setReads,
    picture: (image) => ({ texture: set(new Texture(image), true), crop: whole }),
    video: (el, crop) => ({ texture: set(new VideoTexture(el), false), crop }),
    render() {
      place();
      renderer.render(scene, camera);
    },
    rows: ROWS,
  };
}
