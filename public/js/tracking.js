// Camera + MediaPipe face and pose tracking, with One Euro smoothing.
import {
  FaceLandmarker,
  FilesetResolver,
  PoseLandmarker,
} from '/vendor/vision_bundle.mjs'

// Smooths many values at once. Low cutoff when still (no jitter), higher when
// moving fast (no lag). https://gery.casiez.net/1euro/
class OneEuro {
  constructor(size, { minCutoff, beta, dCutoff = 1 }) {
    this.x = new Float32Array(size)
    this.dx = new Float32Array(size)
    this.minCutoff = minCutoff
    this.beta = beta
    this.dCutoff = dCutoff
    this.t = null
  }

  reset() {
    this.t = null
  }

  static alpha(dt, cutoff) {
    const tau = 1 / (2 * Math.PI * cutoff)
    return 1 / (1 + tau / dt)
  }

  filter(values, tMs) {
    if (this.t === null) {
      this.x.set(values)
      this.dx.fill(0)
      this.t = tMs
      return this.x
    }
    const dt = Math.max(1e-3, (tMs - this.t) / 1000)
    this.t = tMs
    const aD = OneEuro.alpha(dt, this.dCutoff)
    for (let i = 0; i < values.length; i++) {
      const rawDx = (values[i] - this.x[i]) / dt
      this.dx[i] += aD * (rawDx - this.dx[i])
      const cutoff = this.minCutoff + this.beta * Math.abs(this.dx[i])
      this.x[i] += OneEuro.alpha(dt, cutoff) * (values[i] - this.x[i])
    }
    return this.x
  }
}

async function createTask(TaskClass, fileset, modelAssetPath, extra) {
  const options = (delegate) => ({
    baseOptions: { modelAssetPath, delegate },
    runningMode: 'VIDEO',
    ...extra,
  })
  try {
    return { task: await TaskClass.createFromOptions(fileset, options('GPU')), delegate: 'GPU' }
  } catch (e) {
    console.warn('GPU tracking unavailable, using CPU', e)
    return { task: await TaskClass.createFromOptions(fileset, options('CPU')), delegate: 'CPU' }
  }
}

async function openCamera(match) {
  // Ask once with any camera so device labels become visible, then pick ours.
  const probe = await navigator.mediaDevices.getUserMedia({ video: true })
  probe.getTracks().forEach((t) => t.stop())
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === 'videoinput'
  )
  const device =
    devices.find((d) => d.label.toLowerCase().includes(match.toLowerCase())) ||
    devices.find((d) => !/virtual/i.test(d.label)) ||
    devices[0]
  if (!device) throw new Error('No camera found')
  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      deviceId: { exact: device.deviceId },
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 30 },
    },
  })
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.srcObject = stream
  await video.play()
  return { element: video, label: device.label }
}

async function loadImage(url) {
  const img = new Image()
  img.src = url
  await img.decode()
  return { element: img, label: `image ${url}` }
}

const FACE_POINTS = 478

/**
 * Returns { source, label, width, height, delegate, update(now) }.
 * update() returns the latest { face, shoulders, faceMs, poseMs } where face is an
 * array of 478 normalised {x, y} points (or null) and shoulders is
 * { imgLeft, imgRight } in normalised coordinates (or null).
 */
export async function createTracking({ cameraMatch, imageUrl, onStage }) {
  onStage('loading trackers')
  const fileset = await FilesetResolver.forVisionTasks('/vendor/wasm')
  const face = await createTask(FaceLandmarker, fileset, '/models/face_landmarker.task', {
    numFaces: 1,
  })
  const pose = await createTask(PoseLandmarker, fileset, '/models/pose_landmarker_lite.task', {
    numPoses: 1,
  })

  onStage('opening camera')
  const source = imageUrl ? await loadImage(imageUrl) : await openCamera(cameraMatch)
  const el = source.element
  const width = el.videoWidth || el.naturalWidth
  const height = el.videoHeight || el.naturalHeight
  const isVideo = el instanceof HTMLVideoElement

  const faceFilter = new OneEuro(FACE_POINTS * 2, { minCutoff: 1.2, beta: 25 })
  const poseFilter = new OneEuro(4, { minCutoff: 0.8, beta: 12 })
  const raw = new Float32Array(FACE_POINTS * 2)

  let lastVideoTime = -1
  let frameNo = 0
  let lastFaceAt = -Infinity
  let lastPoseAt = -Infinity
  const out = { face: null, shoulders: null, faceMs: 0, poseMs: 0, frame: 0 }

  function update(now) {
    if (isVideo) {
      if (el.currentTime === lastVideoTime) return out
      lastVideoTime = el.currentTime
    }
    frameNo++
    out.frame = frameNo

    let t0 = performance.now()
    const faceResult = face.task.detectForVideo(el, now)
    out.faceMs = performance.now() - t0
    const lms = faceResult.faceLandmarks?.[0]
    if (lms) {
      for (let i = 0; i < FACE_POINTS; i++) {
        raw[i * 2] = lms[i].x
        raw[i * 2 + 1] = lms[i].y
      }
      const f = faceFilter.filter(raw, now)
      const pts = new Array(FACE_POINTS)
      for (let i = 0; i < FACE_POINTS; i++) pts[i] = { x: f[i * 2], y: f[i * 2 + 1] }
      out.face = pts
      lastFaceAt = now
    } else if (now - lastFaceAt > 400) {
      out.face = null
      faceFilter.reset()
    }

    // Shoulders move slowly: track them on every other frame to save time.
    if (frameNo % 2 === 0) {
      t0 = performance.now()
      const poseResult = pose.task.detectForVideo(el, now + 0.5)
      out.poseMs = performance.now() - t0
      const p = poseResult.landmarks?.[0]
      // 11 = person's left shoulder (right side of the image), 12 = person's right.
      if (p && (p[11].visibility ?? 1) > 0.5 && (p[12].visibility ?? 1) > 0.5) {
        const f = poseFilter.filter([p[12].x, p[12].y, p[11].x, p[11].y], now)
        out.shoulders = {
          imgLeft: { x: f[0], y: f[1] },
          imgRight: { x: f[2], y: f[3] },
        }
        lastPoseAt = now
      } else if (now - lastPoseAt > 600) {
        out.shoulders = null
        poseFilter.reset()
      }
    }
    return out
  }

  return {
    source: el,
    label: source.label,
    width,
    height,
    delegate: face.delegate,
    update,
  }
}
