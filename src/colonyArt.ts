import * as T from 'three'
import type { Gear } from './catalog.ts'

export const lots = [
  [-8, -7],
  [0, -8],
  [8, -7],
  [10, 0],
  [8, 7],
  [0, 8],
  [-8, 7],
  [-10, 0],
]
export const landing = [0, 3.65]
export const deposits = [
  [13, -5],
  [-13, 5],
  [5, 12],
]
const ivory = 0xe5ddd0,
  steel = 0x53616a,
  ink = 0x23313a,
  orange = 0xdb5626,
  glass = 0x204e62,
  light = 0xbffff2
const materials = new Map<number, T.MeshStandardMaterial>()
const cube = new T.BoxGeometry()
const cylinder = new T.CylinderGeometry(1, 1, 1, 16)
const ball = new T.SphereGeometry(1, 24, 14)
const dome = new T.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2)
const stone = new T.DodecahedronGeometry(1, 0)

function paint(color: number) {
  if (!materials.has(color))
    materials.set(
      color,
      new T.MeshStandardMaterial({
        color,
        roughness: color === glass ? 0.2 : 0.73,
        metalness: color === steel ? 0.48 : 0.13,
        emissive: color === light ? 0x52daca : color === 0xffbb45 ? 0xff8112 : 0,
        emissiveIntensity: 1.4,
      }),
    )
  return materials.get(color)!
}
function part(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const mesh = new T.Mesh(geometry, paint(color))
  mesh.position.set(x, y, z)
  mesh.scale.set(w, h, d)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
function box(parent: T.Object3D, color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  return part(parent, cube, color, x, y, z, w, h, d)
}
function drum(parent: T.Object3D, color: number, x: number, y: number, z: number, r: number, h: number) {
  return part(parent, cylinder, color, x, y, z, r, h, r)
}
function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
function conduit(parent: T.Object3D, a: number[], b: number[], width: number, color: number, height: number) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1]
  const line = box(parent, color, (a[0] + b[0]) / 2, height, (a[1] + b[1]) / 2, width, 0.065, Math.hypot(dx, dz))
  line.rotation.y = Math.atan2(dx, dz)
  return line
}
function habitat(parent: T.Object3D, x: number, z: number, r: number) {
  const g = group(parent, x, 0, z)
  drum(g, steel, 0, 0.2, 0, r * 1.04, 0.4)
  drum(g, ivory, 0, 0.79, 0, r, 1.18)
  drum(g, glass, 0, 1.09, 0, r * 1.015, 0.41)
  drum(g, orange, 0, 1.38, 0, r * 1.04, 0.13)
  part(g, dome, ivory, 0, 1.42, 0, r, 0.89, r)
  drum(g, steel, 0, 2.27, 0, r * 0.36, 0.12)
  drum(g, light, 0, 2.35, 0, r * 0.25, 0.06)
  for (let i = 0; i < 12; i++) {
    const rib = group(g)
    rib.rotation.y = (i * Math.PI) / 6
    box(rib, ivory, 0, 0.93, r, 0.11, 1.02, 0.085)
    box(rib, steel, 0, 0.41, r, 0.19, 0.62, 0.14)
    box(rib, steel, 0, 1.91, r * 0.57, 0.054, 0.055, r * 0.97).rotation.x = 0.49
  }
  for (let i = 0; i < 6; i++) {
    const edge = group(g)
    edge.rotation.y = ((i + 0.5) * Math.PI) / 3
    box(edge, steel, 0, 0.47, r, 0.51, 0.32, 0.075)
    for (let j = 0; j < 4; j++) box(edge, ink, 0, 0.36 + j * 0.066, r + 0.044, 0.46, 0.029, 0.021)
    box(edge, light, 0, 1.26, r + 0.012, 0.21, 0.025, 0.037)
  }
  box(g, steel, 0, 0.57, r, 0.91, 1.12, 0.55)
  box(g, ink, 0, 0.45, r + 0.29, 0.6, 0.9, 0.05)
  box(g, light, 0, 0.96, r + 0.32, 0.62, 0.07, 0.04)
  box(g, steel, 0, 0.46, r + 0.33, 0.024, 0.78, 0.03)
  for (const side of [-1, 1]) {
    box(g, orange, side * 0.36, 0.46, r + 0.33, 0.047, 0.84, 0.055)
    for (let n = 0; n < 3; n++) box(g, ivory, side * 0.36, 0.32 + n * 0.23, r + 0.36, 0.048, 0.072, 0.014)
  }
  for (let i = 0; i < 3; i++) box(g, steel, 0, 0.15 - 0.045 * i, r + 0.4 + i * 0.17, 0.96, 0.12, 0.18)
}
function panels(parent: T.Object3D) {
  for (const x of [-1.02, 1.02])
    for (const z of [-0.93, 0.93]) {
      drum(parent, steel, x, 0.46, z, 0.09, 0.92)
      const unit = group(parent, x, 0.98, z)
      unit.rotation.x = 0.4
      box(unit, ivory, 0, 0, 0, 1.88, 0.1, 1.66)
      box(unit, 0x163865, 0, 0.06, 0, 1.79, 0.04, 1.57)
      for (let i = -2; i < 3; i++) box(unit, 0x7b99ab, i * 0.31, 0.089, 0, 0.019, 0.015, 1.58)
      for (const offset of [-0.4, 0, 0.4]) box(unit, 0x7b99ab, 0, 0.09, offset, 1.78, 0.018, 0.018)
    }
}
function tanks(parent: T.Object3D, color: number, height: number) {
  for (const x of [-1, 0, 1]) {
    drum(parent, ivory, x, height * 0.5, 0, 0.46, height)
    part(parent, ball, ivory, x, height, 0, 0.46, 0.32, 0.46)
    for (const h of [0.22, 0.68, 0.86])
      drum(parent, h === 0.68 ? color : steel, x, height * h, 0, 0.475, h === 0.68 ? 0.36 : 0.075)
    drum(parent, steel, x, height + 0.33, 0, 0.13, 0.25)
  }
  box(parent, color, 0, 0.47, 0.84, 3.42, 0.82, 0.69)
  for (const x of [-1, 0, 1]) box(parent, light, x, 0.62, 1.2, 0.42, 0.085, 0.04)
}
function mast(g: T.Object3D, x: number, z: number, h: number) {
  drum(g, steel, x, h * 0.5, z, 0.07, h)
  drum(g, orange, x, h - 0.4, z, 0.082, 0.49)
  drum(g, 0xffbb45, x, h, z, 0.095, 0.17)
  box(g, ivory, x, h - 0.75, z, 0.74, 0.09, 0.08)
}
export function facility(id: Gear) {
  const g = new T.Group()
  box(g, steel, 0, 0.08, 0, 4.16, 0.18, 3.94)
  box(g, 0xa69c8b, 0, 0.19, 0, 4, 0.13, 3.8)
  const floor = group(g, 0, 0.25, 0)
  switch (id) {
    case 'solar':
      panels(floor)
      break
    case 'electrolyzer':
      tanks(floor, 0x2492ac, 2.7)
      break
    case 'recycler':
      tanks(floor, 0x28618d, 1.65)
      box(floor, steel, 0, 0.7, -1.05, 3.2, 1.3, 0.87)
      break
    case 'reactor':
      drum(floor, steel, 0, 0.3, 0, 1.55, 0.57)
      drum(floor, ivory, 0, 1.65, 0, 1.1, 2.6)
      for (let i = 0; i < 10; i++) drum(floor, i === 6 ? orange : steel, 0, 0.65 + i * 0.23, 0, 1.2, 0.1)
      part(floor, dome, ivory, 0, 2.97, 0, 1.1, 0.5, 1.1)
      mast(floor, 1.36, 1.12, 3.7)
      break
    case 'greenhouse':
      for (const x of [-0.86, 0.86]) {
        box(floor, 0x316456, x, 0.43, 0, 1.64, 0.8, 3.35)
        const arch = drum(floor, 0x77b69a, x, 0.77, 0, 0.8, 3.3)
        arch.rotation.x = Math.PI / 2
        for (let i = -2; i <= 2; i++) drum(floor, ivory, x, 0.78, i * 0.78, 0.82, 0.067).rotation.x = Math.PI / 2
        box(floor, glass, x, 0.64, 1.69, 1.19, 0.82, 0.06)
      }
      break
    case 'battery':
      for (const z of [-1.17, 0, 1.17]) {
        box(floor, ivory, 0, 0.76, z, 3.4, 1.49, 0.95)
        box(floor, orange, 0, 1.45, z, 3.5, 0.21, 1)
        for (let i = -3; i <= 3; i++) box(floor, ink, i * 0.41, 0.74, z + 0.48, 0.27, 0.87, 0.04)
      }
      break
    case 'rover':
      box(floor, steel, 0, 1, -0.5, 3.57, 1.94, 2.21)
      box(floor, orange, 0, 2.04, -0.43, 3.87, 0.25, 2.65)
      box(floor, ink, 0, 0.8, 0.63, 2.77, 1.57, 0.08)
      floor.add(vehicle(false))
      floor.children.at(-1)!.position.z = 1.28
      mast(floor, 1.64, -1.27, 3.35)
      break
    case 'shield':
      habitat(floor, 0, 0, 1.53)
      for (let i = 0; i < 8; i++) {
        const rib = group(floor)
        rib.rotation.y = (i * Math.PI) / 4
        box(rib, 0x9b8570, 0, 0.7, 1.55, 1.17, 1.4, 0.48)
      }
      break
  }
  return g
}
export function vehicle(player: boolean) {
  const g = new T.Group()
  box(g, ink, 0, 0.28, 0, 0.78, 0.23, 1.35)
  box(g, player ? orange : ivory, 0, 0.58, 0.28, 0.92, 0.54, 0.75)
  box(g, glass, 0, 0.68, 0.57, 0.94, 0.29, 0.29)
  box(g, ivory, 0, 0.91, 0.24, 0.97, 0.1, 0.87)
  box(g, steel, 0, 0.44, -0.47, 0.83, 0.16, 0.77)
  for (const x of [-0.49, 0.49])
    for (const z of [-0.57, 0, 0.57]) {
      drum(g, ink, x, 0.23, z, 0.228, 0.21).rotation.z = Math.PI / 2
      drum(g, 0x97877b, x * 1.14, 0.23, z, 0.13, 0.115).rotation.z = Math.PI / 2
    }
  for (const x of [-0.3, 0.3]) box(g, light, x, 0.42, 0.675, 0.15, 0.11, 0.08)
  for (const x of [-0.37, 0.37]) {
    box(g, steel, x, 0.76, 0.71, 0.024, 0.32, 0.06)
    box(g, steel, x, 0.65, -0.48, 0.07, 0.36, 0.75)
    box(g, ink, x, 0.52, 0.74, 0.15, 0.05, 0.045)
    box(g, ivory, x, 0.96, 0.22, 0.05, 0.044, 0.73)
  }
  box(g, steel, 0, 0.75, 0.73, 0.04, 0.31, 0.06)
  box(g, steel, 0, 0.26, 0.78, 0.97, 0.1, 0.13)
  box(g, 0xffbb45, 0, 1.01, 0.13, 0.31, 0.12, 0.12)
  return g
}

export function outpost(scene: T.Scene) {
  const base = group(scene)
  habitat(base, 0, -0.7, 2.2)
  habitat(base, -3.12, 0.08, 1.19)
  habitat(base, 2.92, -0.1, 1.28)
  for (const side of [-1, 1]) {
    box(base, ivory, side * 1.98, 0.74, 0, 1.4, 1.19, 1.12)
    box(base, orange, side * 2.38, 1.37, 0, 0.24, 0.16, 1.25)
    mast(base, side * 3, -1.71, side === 1 ? 4.6 : 3.35)
  }
  box(base, steel, 0, 0.13, 2.12, 1.4, 0.2, 1.06)
  for (const x of [-0.63, 0.63]) box(base, light, x, 0.26, 2.1, 0.08, 0.06, 1.07)
  const antenna = group(base, 1.33, 2.32, -1.45)
  drum(antenna, steel, 0, 0.46, 0, 0.09, 1.35)
  const dish = group(antenna, 0, 1.09, 0)
  dish.rotation.x = 1
  part(dish, ball, ivory, 0, 0, 0, 0.88, 0.18, 0.88)
  drum(dish, steel, 0, 0.32, 0, 0.046, 0.72)
  drum(dish, orange, 0, 0.67, 0, 0.095, 0.16)
  for (const x of [-5, 5])
    for (const z of [-5, 5]) {
      mast(base, x, z, 1.3)
      const sign = box(base, light, x, 1.32, z, 0.4, 0.12, 0.2)
      sign.rotation.y = 0.3
    }
  for (const x of [-5.5, 5.5]) {
    const depot = group(base, x, 0, 0)
    depot.scale.setScalar(0.64)
    if (x < 0) panels(depot)
    else tanks(depot, orange, 2.3)
  }
  for (const [x, z] of lots) {
    const pad = group(base, x, 0, z)
    box(pad, 0x99664e, 0, 0.018, 0, 4.4, 0.05, 4.26)
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        box(pad, 0xdec5a1, side * 1.8, 0.064, end * 2, 0.64, 0.05, 0.075)
        box(pad, 0xdec5a1, side * 2.1, 0.066, end * 1.72, 0.075, 0.05, 0.64)
      }
  }
  return antenna
}
export function crew() {
  const g = new T.Group()
  box(g, ivory, 0, 0.48, 0, 0.35, 0.47, 0.31)
  box(g, orange, 0, 0.46, -0.22, 0.31, 0.39, 0.16)
  part(g, ball, ivory, 0, 0.82, 0, 0.229, 0.22, 0.218)
  part(g, ball, glass, 0, 0.84, 0.096, 0.202, 0.153, 0.177)
  for (const side of [-1, 1]) {
    box(g, ivory, side * 0.22, 0.53, 0, 0.11, 0.42, 0.13)
    box(g, steel, side * 0.09, 0.18, 0, 0.14, 0.34, 0.16)
  }
  return g
}
export function ground(scene: T.Scene) {
  let seed = 4287
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  const map = document.createElement('canvas')
  map.width = map.height = 1536
  const pen = map.getContext('2d')!
  pen.fillStyle = '#b86c48'
  pen.fillRect(0, 0, 1536, 1536)
  for (let i = 0; i < 37000; i++) {
    const x = random() * 1536,
      y = random() * 1536,
      r = i < 2500 ? random() * 46 : random() * 3
    pen.fillStyle = random() > 0.5 ? '#67251714' : '#ffdb9c1f'
    pen.beginPath()
    pen.ellipse(x, y, r, r * 0.47, 0, 0, Math.PI * 2)
    pen.fill()
  }
  const tex = new T.CanvasTexture(map)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(4, 4)
  const pixels = pen.getImageData(0, 0, 1536, 1536)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (random() + random() - 1) * 41
    for (let c = 0; c < 3; c++) pixels.data[i + c] += grain
  }
  pen.putImageData(pixels, 0, 0)
  const plane = new T.PlaneGeometry(150, 150, 115, 115)
  plane.rotateX(-Math.PI / 2)
  const pos = plane.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      r = Math.hypot(x, z)
    const height =
      Math.min(1, Math.max(0, (r - 15) / 17)) *
      (4 + 2 * Math.sin(x * 0.42) + Math.sin(z * 0.56) + 2.5 * Math.sin(z * 0.17 + x * 0.21) + random() * 1.3)
    pos.setY(i, height - 0.06)
  }
  plane.computeVertexNormals()
  const terrain = new T.Mesh(plane, new T.MeshStandardMaterial({ map: tex, roughness: 1, flatShading: false }))
  terrain.receiveShadow = true
  scene.add(terrain)
  const rubble = new T.InstancedMesh(stone, paint(0x874632), 380)
  const transform = new T.Object3D()
  for (let i = 0; i < 380; i++) {
    const a = random() * Math.PI * 2,
      r = 12 + random() * 14,
      s = random() ** 3 * 0.66 + 0.045
    transform.position.set(r * Math.cos(a), 0, r * Math.sin(a))
    transform.rotation.set(random(), random(), random())
    transform.scale.set(s * 1.65, s, s * 1.2)
    transform.updateMatrix()
    rubble.setMatrixAt(i, transform.matrix)
  }
  rubble.castShadow = true
  scene.add(rubble)
  const fixed = group(scene)
  const board = group(fixed)
  for (let i = 0; i < 5; i++) {
    const x = -3.9 + i * 0.6
    box(board, i % 2 === 0 ? orange : ivory, x, 0.29, -1.96, 0.54, 0.49, 0.77)
    box(board, steel, x, 0.54, -1.96, 0.57, 0.06, 0.8)
  }
  for (const x of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const pipe = drum(board, i === 1 ? orange : steel, x * 4.45, 0.14 + i * 0.11, 0.22, 0.056, 4.8)
      pipe.rotation.x = Math.PI / 2
    }
  const loop = [
    [-7, -3.65],
    [7, -3.65],
    [7, 3.65],
    [-7, 3.65],
  ]
  function road(a: number[], b: number[]) {
    conduit(fixed, a, b, 1.75, 0x72584a, 0.012)
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = Math.hypot(dx, dz)
    for (let i = 0.07; i < 0.99; i += 1.05 / length) {
      const start = [a[0] + dx * i, a[1] + dz * i],
        end = [start[0] + (dx / length) * 0.44, start[1] + (dz / length) * 0.44]
      conduit(fixed, start, end, 0.048, 0xe9bb7b, 0.048)
    }
    for (const dir of [-1, 1]) {
      const ox = (dz / length) * 0.48 * dir,
        oz = (-dx / length) * 0.48 * dir
      conduit(fixed, [a[0] + ox, a[1] + oz], [b[0] + ox, b[1] + oz], 0.18, 0x745348, 0.03)
    }
  }
  loop.forEach((p, i) => road(p, loop[(i + 1) % 4]))
  lots.forEach(([x, z]) => road([T.MathUtils.clamp(x, -7, 7), T.MathUtils.clamp(z, -3.65, 3.65)], [x, z]))
  for (let j = 0; j < 8; j++) {
    const angle = (j * Math.PI) / 4
    const post = group(fixed, Math.sin(angle) * 11.94, 0, Math.cos(angle) * 11.94)
    drum(post, steel, 0, 0.39, 0, 0.053, 0.8)
    box(post, 0xffbb45, 0, 0.83, 0, 0.14, 0.14, 0.14)
  }
  deposits.forEach(([x, z], i) => {
    for (let j = 0; j < 15; j++) {
      const r = random() * 0.47 + 0.13
      part(
        fixed,
        stone,
        [0x99dae4, 0x67473e, 0xe8a453][i],
        x + random() * 1.6 - 0.8,
        0.17,
        z + random() * 1.5 - 0.75,
        r,
        r * 1.7,
        r,
      )
    }
  })
  return fixed
}

// Colour the horizon with suspended dust and a pale disk of sunlight.
export function horizon(scene: T.Scene) {
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { night: { value: 0 } },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform float night;
      void main(){
        vec3 n=normalize(ray);
        float h=smoothstep(.0,.52,n.y);
        vec3 daylight=mix(vec3(1.,.63,.34),vec3(.55,.205,.115),h);
        vec3 twilight=mix(vec3(.032,.055,.105),vec3(.003,.006,.021),h);
        float d=distance(n,normalize(vec3(-.66,.27,-1.)));
        daylight+=vec3(1.,.97,.81)*(.46*exp(-9.*d)+1.-smoothstep(.037,.041,d));
        gl_FragColor=vec4(mix(daylight,twilight,night),1.);
        #include <colorspace_fragment>
      }`,
  })
  const atmosphere = new T.Mesh(new T.SphereGeometry(109, 32, 18), material)
  scene.add(atmosphere)
  return atmosphere
}
