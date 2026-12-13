import * as T from 'three'
import { CanvasRenderer } from './raster.ts'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { crew, deposits, facility, ground, horizon, landing, lots, outpost, vehicle } from './colonyArt.ts'
import { equipment, type Gear } from './catalog.ts'
import { connectedLots } from './terrain.ts'
import { haulJobs } from './engine.ts'

interface ViewState {
  plots: (Gear | null)[]
  active: number
  newPlot?: number
  survey?: number
  paused: () => boolean
  collected: number[]
  deliver: (index: number) => void
  turn: number
  canDrive: boolean
  network: boolean
  dust: boolean
  emergency?: number
}

// Static modules share a draw call per material, even when a block has many parts.
function batch(group: T.Group) {
  group.updateMatrixWorld(true)
  const parts = new Map<T.Material, T.BufferGeometry[]>()
  group.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
    geo.applyMatrix4(mesh.matrixWorld)
    if (!parts.has(mesh.material)) parts.set(mesh.material, [])
    parts.get(mesh.material)!.push(geo)
  })
  group.clear()
  for (const [material, geos] of parts) {
    const merged = mergeGeometries(geos)
    const mesh = new T.Mesh(merged, material)
    mesh.receiveShadow = mesh.castShadow = true
    group.add(mesh)
    geos.forEach((g) => g.dispose())
  }
  return group
}

const clamp = T.MathUtils.clamp
const position = (p: number[], height = 0) => new T.Vector3(p[0], height, p[1])
function ring(color: number, r: number) {
  const mesh = new T.Mesh(new T.RingGeometry(r - 0.1, r, 48), new T.MeshBasicMaterial({ color, side: T.DoubleSide }))
  mesh.rotation.x = -Math.PI / 2
  return mesh
}
export function createColony() {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false })
  const renderer = context ? new T.WebGLRenderer({ canvas, context, antialias: true }) : new CanvasRenderer(canvas)
  canvas.dataset.graphics = context ? 'webgl' : 'canvas'
  const cpuOnly =
    !context ||
    /SwiftShader|llvmpipe/i.test(
      context.getParameter(
        context.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER,
      ),
    )
  renderer.setPixelRatio(!context ? 0.85 : cpuOnly ? 0.68 : Math.min(window.devicePixelRatio, 1.5))
  if (renderer instanceof T.WebGLRenderer) {
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = cpuOnly ? T.BasicShadowMap : T.PCFSoftShadowMap
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = true
  }
  const scene = new T.Scene()
  scene.background = new T.Color(0xf2b889)
  scene.fog = new T.FogExp2(0xe3a079, 0.012)
  const camera = new T.PerspectiveCamera(44, 1, 0.1, 145)
  const sun = new T.DirectionalLight(0xffebcc, 3.4)
  sun.position.set(-18, 23, 10)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 0.5, far: 75 })
  sun.shadow.normalBias = 0.034
  const sky = new T.HemisphereLight(0xe7efff, 0xf19b6a, 1.64)
  scene.add(sun, sky)
  batch(ground(scene))
  const atmosphere = horizon(scene)
  const dish = outpost(scene)
  const staticBase = dish.parent as T.Group
  staticBase.remove(dish)
  scene.add(dish)
  batch(staticBase)
  const structures = new Map<Gear, T.Group>()
  const freight = batch(vehicle(false))
  scene.add(freight)
  const trucks = Array.from({ length: 4 }, () => {
    const t = batch(vehicle(false))
    scene.add(t)
    return t
  })
  const people = Array.from({ length: 4 }, () => {
    const t = crew()
    scene.add(t)
    return t
  })
  const mover = batch(vehicle(true))
  mover.position.copy(position(landing))
  scene.add(mover)
  const packageBox = new T.Mesh(new T.BoxGeometry(0.77, 0.53, 0.66), new T.MeshStandardMaterial({ color: 0x98eeef }))
  packageBox.position.set(0, 0.76, -0.47)
  mover.add(packageBox)
  // Shadows of static structures are cached. Keep moving models out of that atlas.
  for (const model of [dish, mover, freight, ...trucks, ...people]) {
    model.traverse((part) => (part.castShadow = false))
  }
  const contact = new T.MeshBasicMaterial({ color: 0x281713, transparent: true, opacity: 0.43, depthWrite: false })
  const ellipse = new T.CircleGeometry(1, 20)
  for (const model of [mover, freight, ...trucks, ...people]) {
    const shadow = new T.Mesh(ellipse, contact)
    shadow.rotation.x = -Math.PI / 2
    shadow.scale.setScalar(people.includes(model) ? 0.34 : 0.66)
    shadow.scale.y *= 1.58
    shadow.position.y = model === mover ? 0.105 : 0.035
    model.add(shadow)
  }
  const links = (['solar', 'recycler'] as const).map((from, i) => {
    const to: Gear = i === 0 ? 'battery' : 'electrolyzer'
    const mesh = new T.Mesh(
      new T.BoxGeometry(1, 1, 1),
      new T.MeshBasicMaterial({ color: i === 0 ? 0xffc46b : 0x71e2ff }),
    )
    scene.add(mesh)
    return { from, to, mesh }
  })
  const marker = ring(0xffdf8e, 2.45),
    destination = ring(0x86ffe6, 1.32)
  scene.add(marker, destination)
  const dustPositions = new Float32Array(600 * 3)
  for (let i = 0; i < dustPositions.length; i += 3) {
    dustPositions[i] = Math.random() * 54 - 27
    dustPositions[i + 1] = Math.random() * 3
    dustPositions[i + 2] = Math.random() * 45 - 22
  }
  const specks = new T.BufferGeometry()
  specks.setAttribute('position', new T.BufferAttribute(dustPositions, 3))
  const dust = new T.Points(
    specks,
    new T.PointsMaterial({ color: 0xffd1a1, size: 0.055, transparent: true, opacity: 0.36 }),
  )
  scene.add(dust)
  const road = [
    [-7, -3.65],
    [7, -3.65],
    [7, 3.65],
    [-7, 3.65],
  ]
  const path = new T.CurvePath<T.Vector3>()
  road.forEach((p, i) => path.add(new T.LineCurve3(position(p, 0.08), position(road[(i + 1) % 4], 0.08))))
  const idle = matchMedia('(prefers-reduced-motion: reduce)').matches
  const aim = new T.Vector3()
  const keys = new Set<string>()
  let state: ViewState,
    host: HTMLElement,
    buttons: HTMLButtonElement[] = []
  let angle = 0.36,
    pitch = 0.82,
    zoom = 1,
    time = 0,
    previous = 0,
    frame = 0,
    turn = -1
  let drive = false,
    street = false,
    night = false,
    job = 0,
    load = false,
    work = 0,
    charge = 100,
    notice = '',
    until = 0
  let manualX = 0,
    manualY = 0,
    stop: AbortController | undefined
  let focusLot = -1,
    previousEmergency = 0
  const buildingTimes = new Map<Gear, number>()
  const observer = new ResizeObserver(resize)
  function resize() {
    if (!host?.isConnected || !host.clientWidth || !host.clientHeight) return
    camera.aspect = host.clientWidth / host.clientHeight
    camera.updateProjectionMatrix()
    const ratio = renderer.getPixelRatio()
    if (
      canvas.width !== Math.floor(host.clientWidth * ratio) ||
      canvas.height !== Math.floor(host.clientHeight * ratio)
    )
      renderer.setSize(host.clientWidth, host.clientHeight, false)
    draw(0)
  }
  function resetTruck() {
    load = false
    work = 0
    charge = 100
    mover.position.copy(position(landing))
    mover.rotation.y = Math.PI / 2
    job = haulJobs.slice(0, 3).findIndex((_, i) => !state.collected.includes(i))
  }
  function message(text: string) {
    notice = text
    until = time + 2.8
  }
  function goal() {
    return position(load ? landing : deposits[Math.max(0, job)])
  }
  function operate() {
    if (!drive || job < 0 || state.paused() || work) return
    if (charge <= 0) {
      resetTruck()
      message('기지 견인 완료 · 화물은 현장에 남았습니다.')
      return
    }
    if (mover.position.distanceTo(goal()) > 1.9) {
      message('청록색 원 안으로 이동하세요.')
      return
    }
    if (load) {
      const completed = job
      state.deliver(completed)
      resetTruck()
      message('인계 완료 · ' + haulJobs[completed].reward)
    } else work = 0.001
  }
  function release() {
    keys.clear()
    manualX = manualY = 0
  }
  function enterDrive(on: boolean) {
    drive = on
    street = false
    focusLot = -1
    release()
    work = 0
    host.classList.toggle('driving', drive)
    const driveButton = host.querySelector('#drive')
    if (driveButton) driveButton.textContent = drive ? '건설 복귀' : '직접 운전'
    host.querySelector('#view')!.textContent = '지상 시점'
    if (on) {
      angle = 0
      zoom = 1
    } else {
      angle = 0.36
      pitch = 0.82
    }
  }
  function mount(node: HTMLElement, next: ViewState) {
    stop?.abort()
    stop = new AbortController()
    const opts = { signal: stop.signal }
    observer.disconnect()
    state = next
    host = node
    if (turn !== state.turn || (job < 0 && state.collected.length < 3)) {
      turn = state.turn
      resetTruck()
      drive = false
    }
    if (!state.canDrive) drive = false
    if (previousEmergency && !state.emergency) {
      night = false
      if (renderer instanceof T.WebGLRenderer) renderer.shadowMap.needsUpdate = true
    }
    previousEmergency = state.emergency ?? 0
    if (state.emergency) {
      street = false
      night = state.emergency === 3
      angle = 0.28
      pitch = 0.86
      zoom = 1
      focusLot = -1
      if (renderer instanceof T.WebGLRenderer) renderer.shadowMap.needsUpdate = true
    }
    // A newly built module may occupy the spot where the player left the rover.
    if (next.newPlot !== undefined && mover.position.distanceTo(position(lots[next.newPlot])) < 3.35) {
      resetTruck()
      message('건설 구역에서 차량을 기지로 회수했습니다.')
    }
    host.classList.add('in-3d')
    host.prepend(canvas)
    buttons = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-plot]'))
    buttons.forEach((b, i) => {
      b.removeAttribute('style')
      b.textContent = i + 1 + (state.plots[i] ? '' : ' +')
      b.title = state.plots[i] ? equipment[state.plots[i]!].name : '빈 부지'
      host.append(b)
    })
    for (const [id, model] of structures)
      if (!state.plots.includes(id)) {
        model.visible = false
        if (renderer instanceof T.WebGLRenderer) renderer.shadowMap.needsUpdate = true
      }
    state.plots.forEach((id, i) => {
      if (!id) return
      if (!structures.has(id)) {
        const model = batch(facility(id))
        scene.add(model)
        structures.set(id, model)
      }
      const building = structures.get(id)!
      building.visible = true
      building.position.copy(position(lots[i], 0.06))
      if (i === state.newPlot) {
        buildingTimes.set(id, time)
        if (renderer instanceof T.WebGLRenderer) renderer.shadowMap.needsUpdate = true
      }
    })
    for (const { from, to, mesh } of links) {
      mesh.visible = state.network && connectedLots(state.plots, from, to)
      if (!mesh.visible) continue
      const a = position(lots[state.plots.indexOf(from)], 0.3)
      const b = position(lots[state.plots.indexOf(to)], 0.3)
      mesh.position.copy(a).lerp(b, 0.5)
      mesh.scale.set(0.115, 0.12, a.distanceTo(b))
      mesh.lookAt(b)
    }
    if (focusLot >= 0) focusLot = state.active
    marker.position.copy(position(lots[state.active], 0.14))
    const on = (id: string, handler: () => void) =>
      host.querySelector('#' + id)?.addEventListener('click', handler, opts)
    const expand = host.querySelector<HTMLButtonElement>('#expand-map')!
    function setWide(wide: boolean) {
      host.classList.toggle('wide-map', wide)
      expand.setAttribute('aria-pressed', String(wide))
      expand.textContent = wide ? '화면 복귀' : '큰 화면'
    }
    on('expand-map', () => setWide(!host.classList.contains('wide-map')))
    on('zoom-in', () => {
      zoom = clamp(zoom * 1.3, 0.72, 3.4)
      focusLot = state.active
    })
    on('zoom-out', () => {
      zoom = clamp(zoom / 1.3, 0.72, 3.4)
      if (zoom <= 1.1) focusLot = -1
    })
    on('overview', () => {
      zoom = 1
      pitch = 0.82
      angle = 0.36
      focusLot = -1
      street = false
      enterDrive(false)
    })
    on('view', () => {
      street = !street
      focusLot = -1
      host.querySelector('#view')!.textContent = street ? '상공 시점' : '지상 시점'
    })
    on('lighting', () => {
      night = !night
      host.querySelector('#lighting')!.textContent = night ? '낮' : '밤'
    })
    on('drive', () => {
      if (drive) setWide(false)
      enterDrive(!drive)
    })
    on('work', operate)
    on('target', () => {
      if (load || work || job < 0) return
      do {
        job = (job + 1) % 3
      } while (state.collected.includes(job))
    })
    host.querySelector('#lighting')!.textContent = night ? '낮' : '밤'
    host.querySelector('#view')!.textContent = street ? '상공 시점' : '지상 시점'
    if (drive) enterDrive(true)
    else release()
    let startX = 0,
      startY = 0
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        canvas.setPointerCapture(e.pointerId)
        startX = e.clientX
        startY = e.clientY
      },
      opts,
    )
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (!canvas.hasPointerCapture(e.pointerId) || drive) return
        angle -= (e.clientX - startX) * 0.008
        pitch = clamp(pitch + (e.clientY - startY) * 0.005, 0.38, 1.42)
        startX = e.clientX
        startY = e.clientY
      },
      opts,
    )
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (drive || street) return
        e.preventDefault()
        zoom = clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.72, 3.4)
        focusLot = zoom > 1.12 ? state.active : -1
      },
      { ...opts, passive: false },
    )
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'Escape') setWide(false)
        if (
          !drive ||
          state.paused() ||
          e.altKey ||
          e.ctrlKey ||
          e.metaKey ||
          (e.target instanceof Element && e.target.matches('input,select,textarea'))
        )
          return
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
          keys.add(e.code)
          e.preventDefault()
        }
        if (e.code === 'KeyE' && !e.repeat) operate()
      },
      opts,
    )
    window.addEventListener('keyup', (e) => keys.delete(e.code), opts)
    window.addEventListener('blur', release, opts)
    const stick = host.querySelector<HTMLElement>('.stick')!
    function steer(e: PointerEvent) {
      const bounds = stick.getBoundingClientRect()
      const x = e.clientX - bounds.left - bounds.width / 2,
        y = e.clientY - bounds.top - bounds.height / 2
      const scale = Math.max(24, Math.hypot(x, y))
      manualX = x / scale
      manualY = y / scale
      stick.style.setProperty('--x', manualX * 23 + 'px')
      stick.style.setProperty('--y', manualY * 23 + 'px')
    }
    stick.addEventListener(
      'pointerdown',
      (e) => {
        stick.setPointerCapture(e.pointerId)
        steer(e)
      },
      opts,
    )
    stick.addEventListener(
      'pointermove',
      (e) => {
        if (stick.hasPointerCapture(e.pointerId)) steer(e)
      },
      opts,
    )
    stick.addEventListener(
      'lostpointercapture',
      () => {
        release()
        stick.removeAttribute('style')
      },
      opts,
    )
    observer.observe(host)
    resize()
    if (!frame) frame = requestAnimationFrame(tick)
  }
  let parked = false
  function move(dt: number) {
    const dx =
      manualX + Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'))
    const dz =
      manualY + Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'))
    const length = Math.hypot(dx, dz)
    const pos = mover.position
    if (length <= 0.05) parked = false
    if (length > 0.05 && charge > 0 && !parked) {
      const distanceBefore = pos.distanceTo(goal())
      if (work) {
        work = 0
        message('이동으로 작업 중단')
      }
      const step = (dt * (load ? 3.9 : 5.4)) / Math.max(1, length)
      mover.rotation.y = Math.atan2(dx, dz)
      const blocked = (x: number, z: number) =>
        (Math.abs(x) < 4.1 && z > -2.7 && z < 1.66) ||
        lots.some(([a, b], i) => state.plots[i] && Math.abs(x - a) < 2.35 && Math.abs(z - b) < 2.35)
      const x = clamp(pos.x + dx * step, -16, 16),
        z = clamp(pos.z + dz * step, -14, 14)
      if (!blocked(x, pos.z)) pos.x = x
      if (!blocked(pos.x, z)) pos.z = z
      if (job >= 0 && distanceBefore >= 1.9 && pos.distanceTo(goal()) < 1.9) parked = true
      charge = Math.max(0, charge - dt * 6)
    }
    if (pos.distanceTo(position(landing)) < 1.45) charge = Math.min(100, charge + dt * 35)
    if (work) {
      work += dt
      if (work >= 1.6) {
        load = true
        work = 0
        message('작업 완료 · 기지로 돌아가세요.')
      }
    }
    const dist = pos.distanceTo(goal())
    destination.visible = job >= 0
    destination.position.copy(goal())
    destination.position.y = 0.23
    const messageNode = host.querySelector<HTMLElement>('#direction')!
    messageNode.dataset.east = String(Math.round((goal().x - pos.x) * 10))
    messageNode.dataset.south = String(Math.round((goal().z - pos.z) * 10))
    const jobInfo = haulJobs[job]
    const a = Math.atan2(goal().z - pos.z, goal().x - pos.x)
    const bearing = ['동', '남동', '남', '남서', '서', '북서', '북', '북동'][(Math.round(a / (Math.PI / 4)) + 8) % 8]
    const hint =
      job < 0
        ? '현장 임무 완료 · 건설로 복귀하세요'
        : (load ? '기지 착륙장' : jobInfo.label) +
          ' · ' +
          (dist < 1.9 ? '도착' : bearing + '쪽 ' + Math.round(dist * 10) + ' m') +
          ' · ' +
          jobInfo.reward
    const text =
      (charge <= 0 ? '방전 · 견인 시 화물을 잃습니다' : time < until ? notice : hint) +
      '  |  ' +
      Math.ceil(charge) +
      '%'
    if (messageNode.textContent !== text) messageNode.textContent = text
    const action = host.querySelector<HTMLButtonElement>('#work')!
    action.disabled = job < 0 || (charge > 0 && dist >= 1.9)
    const actionLabel =
      charge <= 0
        ? '견인'
        : work
          ? '작업 ' + Math.floor((work / 1.6) * 100) + '%'
          : load
            ? '기지 인계'
            : (jobInfo?.action ?? '완료')
    if (action.textContent !== actionLabel) action.textContent = actionLabel
    host.querySelector<HTMLButtonElement>('#target')!.disabled = load || !!work || job < 0
  }
  function draw(dt: number) {
    time += dt
    if (drive) move(dt)
    else destination.visible = false
    marker.visible = !drive && !street
    packageBox.visible = load
    const activeTime = idle ? 0 : time
    sun.intensity = night ? 0.34 : 3.4
    sky.intensity = night ? 0.85 : 1.64
    sky.color.set(night ? 0x7294df : 0xe7efff)
    const fog = scene.fog as T.FogExp2
    fog.density = state.dust ? 0.026 : 0.012
    fog.color.set(night ? 0x17243c : 0xe3a079)
    ;(scene.background as T.Color).set(night ? 0x16233e : 0xf2b889)
    dust.position.x = (activeTime * (state.dust ? 3 : 0.62)) % 7
    dish.rotation.y = activeTime * 0.46
    for (const [id, stamp] of buildingTimes) {
      const amount = idle ? 1 : Math.min(1, (time - stamp) / 1.65)
      structures.get(id)!.scale.y = Math.max(0.015, 1 - (1 - amount) ** 2)
      if (amount >= 1) {
        buildingTimes.delete(id)
        if (renderer instanceof T.WebGLRenderer) renderer.shadowMap.needsUpdate = true
      }
    }
    trucks.forEach((t, i) => {
      const p = (activeTime * (0.037 + i * 0.005) + i * 0.25) % 1
      const point = path.getPointAt(p),
        ahead = path.getPointAt((p + 0.002) % 1)
      t.position.copy(point)
      t.rotation.y = Math.atan2(ahead.x - point.x, ahead.z - point.z)
    })
    people.forEach((p, i) => {
      const k = activeTime * 0.47 + i * 1.12
      p.position.set(Math.sin(k) * 4.6, 0.08 + Math.abs(Math.sin(activeTime * 7 + i)) * 0.052, i % 2 ? 2.42 : -2.87)
      p.rotation.y = Math.cos(k) > 0 ? Math.PI / 2 : -Math.PI / 2
    })
    const destinations = lots.filter((_, i) => state.plots[i])
    freight.visible = destinations.length > 0
    if (destinations.length) {
      const target = destinations[Math.floor(activeTime / 7) % destinations.length]
      const origin = position([clamp(target[0], -7, 7), clamp(target[1], -3.65, 3.65)], 0.09)
      const depot = position(target, 0.09)
      const approach = 1 - Math.abs((activeTime % 7) / 3.5 - 1)
      freight.position.copy(origin).lerp(depot, approach * Math.max(0.2, 1 - 2.2 / origin.distanceTo(depot)))
      freight.rotation.y = Math.atan2(depot.x - origin.x, depot.z - origin.z) + (activeTime % 7 > 3.5 ? Math.PI : 0)
    }
    if (state.survey !== undefined) {
      const p = position(lots[state.survey])
      const truck = trucks[0]
      const phase = (time - surveyStart) / 2.2
      truck.position.copy(position(landing)).lerp(p, clamp(phase, 0, 1) * 0.81)
      truck.lookAt(p)
    }
    const radius = Math.max(29, 34 / Math.max(camera.aspect, 0.45)) / zoom
    const orbit = drive ? Math.max(15, 13 / camera.aspect) : street ? 13.6 : radius
    const elevation = drive ? 1.07 : street ? 0.123 : pitch
    if (drive) aim.copy(mover.position)
    else if (focusLot >= 0 && !street) aim.copy(position(lots[focusLot], 0.6))
    else aim.set(0, street ? 1.05 : 0.25, 0)
    camera.position
      .set(
        Math.sin(angle) * Math.cos(elevation) * orbit,
        Math.sin(elevation) * orbit,
        Math.cos(angle) * Math.cos(elevation) * orbit,
      )
      .add(aim)
    camera.lookAt(aim)
    camera.updateMatrixWorld()
    atmosphere.position.copy(camera.position)
    atmosphere.material.uniforms.night.value = night ? 1 : 0
    buttons.forEach((b, i) => {
      const v = position(lots[i], state.plots[i] ? 3.35 : 0.34).project(camera)
      b.style.left = clamp((v.x + 1) * 50, 7, 93) + '%'
      b.style.top = clamp((1 - v.y) * 50, 16, 88) + '%'
      b.hidden = drive || street || Math.abs(v.x) > 0.99 || Math.abs(v.y) > 0.99
    })
    if (drive && job >= 0) {
      const v = goal().project(camera)
      const indicator = host.querySelector<HTMLElement>('.compass')!
      indicator.style.left = clamp((v.x + 1) * 50, 8, 92) + '%'
      indicator.style.top = clamp((1 - v.y) * 50, 18, 66) + '%'
      indicator.textContent = load ? '기지' : haulJobs[job].label
      indicator.hidden = false
    } else host.querySelector<HTMLElement>('.compass')!.hidden = true
    renderer.render(scene, camera)
  }
  let surveyStart = 0
  let previousSurvey: number | undefined
  function tick(now: number) {
    if (!host.isConnected) {
      detach()
      return
    }
    if (previousSurvey !== state.survey) {
      surveyStart = time
      previousSurvey = state.survey
    }
    if (!document.hidden && now - previous >= (cpuOnly ? 110 : 30)) {
      if (!state.paused()) draw(Math.min(0.25, (now - previous) / 1000))
      previous = now
    }
    frame = requestAnimationFrame(tick)
  }
  function detach() {
    turn = -1
    drive = false
    stop?.abort()
    release()
    observer.disconnect()
    cancelAnimationFrame(frame)
    frame = 0
  }
  return { mount, detach }
}
