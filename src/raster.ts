// A small depth-buffer renderer for school devices where WebGL 2 is disabled.
// It draws the same Three.js meshes and uses the same camera and simulation.
import * as T from 'three'
export class CanvasRenderer {
  private ratio = 1
  private image!: ImageData
  private depth!: Float32Array
  private colors!: Uint32Array
  private projected = new Float32Array(0)
  private matrix = new T.Matrix4()
  private view = new T.Matrix4()
  private light = new T.Vector3(-18, 23, 10).normalize()
  private ctx: CanvasRenderingContext2D
  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!
  }
  setPixelRatio(v: number) {
    this.ratio = v
  }
  getPixelRatio() {
    return this.ratio
  }
  setSize(w: number, h: number) {
    this.canvas.width = Math.floor(w * this.ratio)
    this.canvas.height = Math.floor(h * this.ratio)
    this.image = this.ctx.createImageData(this.canvas.width, this.canvas.height)
    this.colors = new Uint32Array(this.image.data.buffer)
    this.depth = new Float32Array(this.colors.length)
  }
  render(scene: T.Scene, camera: T.PerspectiveCamera) {
    if (!this.image) this.setSize(this.canvas.clientWidth, this.canvas.clientHeight)
    const { width: w, height: h } = this.image
    const fog = scene.fog as T.FogExp2
    const night = fog.color.r < 0.1
    const sky = night ? 0xff3a2016 : 0xff97c3f9
    this.depth.fill(0)
    this.colors.fill(sky)
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    scene.updateMatrixWorld()
    const instance = new T.Matrix4()
    scene.traverseVisible((mesh) => {
      if (!(mesh instanceof T.Mesh) || !mesh.material.color) return
      if (mesh instanceof T.InstancedMesh) {
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, instance)
          instance.premultiply(mesh.matrixWorld)
          this.draw(mesh, instance, night, fog.density)
        }
      } else this.draw(mesh, mesh.matrixWorld, night, fog.density)
    })
    this.ctx.putImageData(this.image, 0, 0)
  }
  private draw(mesh: T.Mesh, world: T.Matrix4, night: boolean, density: number) {
    const { width: w, height: h } = this.image
    const m = this.matrix.multiplyMatrices(this.view, world).elements
    const g = mesh.geometry
    const vertices = g.attributes.position.array
    if (this.projected.length < vertices.length) this.projected = new Float32Array(vertices.length)
    const points = this.projected
    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i],
        y = vertices[i + 1],
        z = vertices[i + 2]
      const d = m[3] * x + m[7] * y + m[11] * z + m[15]
      const inv = d > 0.1 ? 1 / d : 0
      points[i] = w * 0.5 * (1 + (m[0] * x + m[4] * y + m[8] * z + m[12]) * inv)
      points[i + 1] = h * 0.5 * (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) * inv)
      points[i + 2] = inv
    }
    const indices = g.index?.array
    const material = mesh.material as T.MeshStandardMaterial
    const terrain = !!material.map
    const color = terrain ? 0xc2744c : material.color.getHex()
    const glow = material.emissive?.getHex() || material.isMeshStandardMaterial === undefined
    const count = indices?.length ?? vertices.length / 3
    const localLight = this.light.clone().transformDirection(new T.Matrix4().copy(world).invert())
    for (let i = 0; i < count; i += 3) {
      const a = 3 * (indices ? indices[i] : i),
        b = 3 * (indices ? indices[i + 1] : i + 1),
        c = 3 * (indices ? indices[i + 2] : i + 2)
      const az = points[a + 2],
        bz = points[b + 2],
        cz = points[c + 2]
      if (!az || !bz || !cz) continue
      const ax = points[a],
        ay = points[a + 1],
        bx = points[b],
        by = points[b + 1],
        cx = points[c],
        cy = points[c + 1]
      const dx = bx - ax,
        dy = by - ay,
        ex = cx - ax,
        ey = cy - ay
      const area = dx * ey - dy * ex
      if (area > -0.03 && (material.side !== T.DoubleSide || area < 0.03)) continue
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
        x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx)))
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
        y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)))
      if (x0 > x1 || y0 > y1) continue
      const ux = vertices[b] - vertices[a],
        uy = vertices[b + 1] - vertices[a + 1],
        uz = vertices[b + 2] - vertices[a + 2]
      const vx = vertices[c] - vertices[a],
        vy = vertices[c + 1] - vertices[a + 1],
        vz = vertices[c + 2] - vertices[a + 2]
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx
      const light = (nx * localLight.x + ny * localLight.y + nz * localLight.z) / Math.sqrt(nx * nx + ny * ny + nz * nz)
      const brightness = glow ? 1 : 0.63 + 0.52 * Math.max(0, light)
      const fog = Math.min(0.79, ((3 * density) / (az + bz + cz)) ** 2)
      const scale = brightness * (1 - fog)
      const r = Math.min(255, (color >> 16) * scale * (night && !glow ? 0.32 : 1) + (night ? 24 : 235) * fog)
      const green = Math.min(255, ((color >> 8) & 255) * scale * (night && !glow ? 0.44 : 1) + (night ? 34 : 157) * fog)
      const blue = Math.min(255, (color & 255) * scale * (night && !glow ? 0.66 : 1) + (night ? 62 : 118) * fog)
      const packed = (255 << 24) | (blue << 16) | (green << 8) | r
      // Interpolate reciprocal depth in screen space, including intersections with roads.
      for (let y = y0; y <= y1; y++) {
        let u = ((x0 - ax) * ey - (y - ay) * ex) / area,
          v = (dx * (y - ay) - dy * (x0 - ax)) / area
        for (let x = x0; x <= x1; x++, u += ey / area, v -= dy / area) {
          if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue
          const z = az + u * (bz - az) + v * (cz - az),
            k = y * w + x
          if (z <= this.depth[k]) continue
          this.depth[k] = z
          const grain = terrain ? ((Math.imul(k, 1597334677) >>> 28) - 7) * 65793 : 0
          this.colors[k] = packed + grain
        }
      }
    }
  }
}
