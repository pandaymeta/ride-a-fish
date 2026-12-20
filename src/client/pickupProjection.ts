import { engine, Entity, MainCamera, Transform, UiCanvasInformation, VirtualCamera } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { state } from '../ui/RideHud'
import { useInteractableHudArea } from './hudInsets'

export interface PickupCanvas {
  width: number; height: number; aspect: number; scale: number
  left: number; top: number; safeWidth: number; safeHeight: number
}
export interface ScreenPoint { x: number; y: number }

let cachedCanvas: PickupCanvas | undefined
let previousWidth = 0, previousHeight = 0, previousLeft = 0, previousTop = 0, previousRight = 0, previousBottom = 0
let previousMobile = false

export function pickupCanvas(deviceOnly = false): PickupCanvas {
  const info = UiCanvasInformation.getOrNull(engine.RootEntity)
  const rawWidth = info?.width || 1920
  const rawHeight = info?.height || 1080
  const mobile = isMobile()
  const inset = !deviceOnly && useInteractableHudArea() ? info?.interactableArea : info?.screenInsetArea
  const insetLeft = inset?.left ?? 0, insetTop = inset?.top ?? 0
  const insetRight = inset?.right ?? 0, insetBottom = inset?.bottom ?? 0
  if (cachedCanvas && rawWidth === previousWidth && rawHeight === previousHeight && mobile === previousMobile
    && insetLeft === previousLeft && insetTop === previousTop && insetRight === previousRight && insetBottom === previousBottom) return cachedCanvas
  previousWidth = rawWidth; previousHeight = rawHeight; previousMobile = mobile
  previousLeft = insetLeft; previousTop = insetTop; previousRight = insetRight; previousBottom = insetBottom
  const scale = Math.min(rawWidth / (mobile ? 1600 : 1920), rawHeight / (mobile ? 720 : 1080))
  // Match the single safe-area owner in the HUD; projection itself uses the whole screen.
  const left = insetLeft / scale
  const top = insetTop / scale
  return cachedCanvas = { width: rawWidth / scale, height: rawHeight / scale, aspect: rawWidth / rawHeight,
    scale, left, top, safeWidth: rawWidth / scale - left - insetRight / scale,
    safeHeight: rawHeight / scale - top - insetBottom / scale }
}

export function projectPickup(point: Vector3, canvas: PickupCanvas, allowOffscreen = false): ScreenPoint | null {
  const camera = Transform.getOrNull(engine.CameraEntity)
  if (!camera) return null
  const q = camera.rotation
  const local = Vector3.rotate(Vector3.subtract(point, camera.position), Quaternion.create(-q.x, -q.y, -q.z, q.w))
  if (local.z <= 0.05) return null
  const activeCamera = MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity
  const fov = activeCamera === undefined ? 60 : VirtualCamera.getOrNull(activeCamera as Entity)?.fov ?? 60
  const tangent = Math.tan(fov * Math.PI / 360)
  const nx = local.x / (local.z * tangent * canvas.aspect)
  const ny = local.y / (local.z * tangent)
  if (!allowOffscreen && (Math.abs(nx) > 1.05 || Math.abs(ny) > 1.05)) return null
  return { x: (nx + 1) * canvas.width / 2, y: (1 - ny) * canvas.height / 2 }
}

export function pickupTarget(cash: boolean, canvas: PickupCanvas): ScreenPoint {
  // Aim at the fixed icon centres, even while an earlier pickup is pulsing.
  const s = state.headerScale
  const fromRight = cash ? state.cashRight + 188 * s : state.indexRight + 40 * s
  return {
    x: canvas.left + canvas.safeWidth - fromRight,
    y: canvas.top + (cash ? state.cashTop : state.indexTop) + 34 * s
  }
}
