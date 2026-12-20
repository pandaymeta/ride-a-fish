import { AvatarBase, ColliderLayer, engine, Entity, Font, getWorldPosition, InputAction, Material, MeshCollider,
  MeshRenderer, pointerEventsSystem, TextAlignMode, TextShape, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { formatGameNumber } from '../shared/formatNumber'
import { GLOBAL_SIZE_LIMIT, LEADERBOARD_FRAME_NAME, ONLINE_SIZE_LIMIT, SizeRow } from '../shared/leaderboard'
import { room } from '../shared/messages'
import { updateOnlineHud } from './onlineRanks'

const HEADER = Color4.create(1, .84, .53, 1)
const INK = Color4.create(.98, .95, .87, 1)
const DISPLAY_RANGE_SQUARED = 34 ** 2
const TEXT_SCALE = .046
const FRAME_ALBEDO = 'assets/Models/island-materials-v2/leaderboard-frame-albedo.png'
// Frame-local units. The cutout spans approximately x[-.282, .289], y[.219, .779].
const PANEL_WIDTH = .61
const PANEL_HEIGHT = .594
const PANEL_DEPTH = .024
const PAGE_SIZE = 10
const PAGE_COUNT = GLOBAL_SIZE_LIMIT / PAGE_SIZE
const TITLE = 'GLOBAL TOP 20 - FISH SIZE'

class BillboardDisplay {
  private readonly root: Entity
  private readonly columns: Entity[]
  private readonly status: Entity
  private readonly pageButtonText: Entity
  private readonly refreshButtonText: Entity
  private rows: SizeRow[] = []
  private page = 0
  private notice = 'Connecting…'
  private readonly position: Vector3
  private visible = false

  constructor(frame: Entity, refresh: () => void) {
    this.position = getWorldPosition(engine, frame)
    this.root = engine.addEntity()
    // Anchor the lettering at the front of a panel centered inside the timber rails.
    // Local -Z faces the reader after the half turn.
    Transform.create(this.root, { parent: frame, position: Vector3.create(.003, .499, PANEL_DEPTH / 2),
      rotation: Quaternion.fromEulerDegrees(0, 180, 0) })
    this.addWoodPanel()
    this.box(0, .222, .537, .002, HEADER, -.003)
    this.box(0, -.226, .537, .002, HEADER, -.003)
    this.text(TITLE, 0, .254, .537, .046, 6.5, HEADER, TextAlignMode.TAM_MIDDLE_CENTER)
    const widths = [.157, .223, .157]
    const headings = ['Rank #', 'Player', 'Size']
    let left = -.2685
    this.columns = widths.map((width, index) => {
      const x = left + width / 2
      left += width
      this.text(headings[index], x, .202, width, .029, 4.1, HEADER, TextAlignMode.TAM_MIDDLE_CENTER)
      // Center each block between the headings and footer. A top anchor starts at the transform itself.
      return this.text('', x, -.013, width, .4, 3.4, INK, TextAlignMode.TAM_MIDDLE_CENTER, Font.F_MONOSPACE)
    })
    this.status = this.text('', 0, -.254, .24, .036, 3.7, INK, TextAlignMode.TAM_MIDDLE_CENTER)
    this.pageButtonText = this.button(-.195, 'Next', 'Switch leaderboard page', () => {
      this.page = (this.page + 1) % PAGE_COUNT
      this.renderPage()
    })
    this.refreshButtonText = this.button(.195, 'Refresh', 'Refresh leaderboard', refresh)
    this.renderPage()
    this.setVisible(false)
  }

  updateVisibility(position?: Vector3): void {
    const visible = !!position && Vector3.distanceSquared(position, this.position) <= DISPLAY_RANGE_SQUARED
    if (visible !== this.visible) this.setVisible(visible)
  }

  private setVisible(visible: boolean): void {
    this.visible = visible
    VisibilityComponent.createOrReplace(this.root, { visible, propagateToChildren: true })
  }

  setSnapshot(rows: SizeRow[], resetPage = false): void {
    this.rows = rows
    if (resetPage) this.page = 0
    this.renderPage()
  }

  private renderPage(): void {
    const columns: string[][] = [[], [], []]
    const start = this.page * PAGE_SIZE
    for (let i = start; i < start + PAGE_SIZE; i++) {
      const row = this.rows[i]
      columns[0].push('#' + (i + 1))
      columns[1].push(row?.name ?? '—')
      columns[2].push(row ? formatGameNumber(row.size) : '—')
    }
    // Use one text mesh per column, with a blank line between entries.
    columns.forEach((lines, i) => this.write(this.columns[i], lines.join('\n\n')))
    this.write(this.pageButtonText, this.page === 0 ? 'Next' : 'Previous')
    this.updateStatus()
  }

  message(value: string, busy = false): void {
    this.notice = value
    this.updateStatus()
    this.write(this.refreshButtonText, busy ? 'Refreshing…' : 'Refresh')
  }

  private updateStatus(): void {
    const number = (this.page + 1) + ' / ' + PAGE_COUNT
    this.write(this.status, this.notice ? number + '   ' + this.notice : 'Page ' + number)
  }

  private button(x: number, label: string, hoverText: string, action: () => void): Entity {
    const button = this.box(x, -.254, .144, .041, Color4.create(.23, .13, .085, 1), -.004)
    MeshCollider.setBox(button, ColliderLayer.CL_POINTER)
    pointerEventsSystem.onPointerDown({ entity: button, opts: {
      button: InputAction.IA_POINTER, maxDistance: 6, hoverText, showFeedback: true
    } }, () => { if (this.visible) action() })
    return this.text(label, x, -.254, .144, .034, 4.2, HEADER, TextAlignMode.TAM_MIDDLE_CENTER, Font.F_SANS_SERIF, -.0075)
  }

  private write(entity: Entity, value: string): void {
    if (TextShape.get(entity).text !== value) TextShape.getMutable(entity).text = value
  }

  private addWoodPanel(): void {
    const panel = engine.addEntity()
    Transform.create(panel, { parent: this.root, position: Vector3.create(0, 0, PANEL_DEPTH / 2),
      scale: Vector3.create(PANEL_WIDTH, PANEL_HEIGHT, PANEL_DEPTH) })
    // Use a quiet stretch of horizontal grain from the existing 512px frame atlas on all six faces.
    const u0 = 192 / 512, u1 = 342 / 512, v0 = 1 - 183 / 512, v1 = 1 - 150 / 512
    const face = [u0, v0, u0, v1, u1, v1, u1, v0, u1, v0, u1, v1, u0, v1, u0, v0]
    MeshRenderer.setBox(panel, Array(6).fill(face).flat())
    Material.setPbrMaterial(panel, {
      texture: Material.Texture.Common({ src: FRAME_ALBEDO }), albedoColor: Color4.create(.9, .88, .86, 1),
      metallic: 0, roughness: .86, specularIntensity: 0, castShadows: false
    })
  }

  private box(x: number, y: number, width: number, height: number, color: Color4, z = 0): Entity {
    const entity = engine.addEntity()
    Transform.create(entity, { parent: this.root, position: Vector3.create(x, y, z), scale: Vector3.create(width, height, .003) })
    MeshRenderer.setBox(entity)
    Material.setBasicMaterial(entity, { diffuseColor: color, castShadows: false })
    return entity
  }

  private text(value: string, x: number, y: number, width: number, height: number, fontSize: number,
    color: Color4, align: TextAlignMode, font = Font.F_SANS_SERIF, z = -.004): Entity {
    const entity = engine.addEntity()
    Transform.create(entity, { parent: this.root, position: Vector3.create(x, y, z),
      scale: Vector3.create(TEXT_SCALE, TEXT_SCALE, TEXT_SCALE) })
    TextShape.create(entity, { text: value, font, fontSize, textColor: color, textAlign: align,
      width: width / TEXT_SCALE, height: height / TEXT_SCALE, textWrapping: false, fontAutoSize: false, outlineWidth: 0 })
    return entity
  }
}

export class LeaderboardsClient {
  private readonly display?: BillboardDisplay
  private runId = ''
  private onlineRevision = -1
  private onlineRows: SizeRow[] = []
  private placement = 0
  private initial = true
  private sequence = 0
  private ready = false
  private pending?: { request: string; deadline: number; nextSend: number }

  constructor(private readonly sessionId: string) {
    const frame = engine.getEntityOrNullByName(LEADERBOARD_FRAME_NAME)
    if (frame !== null) this.display = new BillboardDisplay(frame, () => this.refresh())
    else console.error('[CLIENT] Missing Leaderboard Billboard frame in the island scene.')
    room.onMessage('leaderboardResult', data => {
      if (data.runId !== this.runId || data.request !== this.pending?.request) return
      this.pending = undefined
      if (!data.available) {
        this.display?.message('Try Refresh')
        return
      }
      this.display?.setSnapshot(data.rows)
      this.display?.message(data.rows.length ? '' : 'No scores yet')
    })
    room.onMessage('onlineSizeRanks', data => {
      if (data.runId !== this.runId || data.revision <= this.onlineRevision) return
      this.onlineRevision = data.revision
      this.placement = data.placement
      this.onlineRows = data.rows.slice(0, ONLINE_SIZE_LIMIT + 1)
    })
  }

  update(runId: string, ready: boolean, position?: Vector3): void {
    this.display?.updateVisibility(position)
    this.ready = ready && !!runId
    if (runId && this.runId !== runId) {
      this.runId = runId
      this.pending = undefined
      this.initial = true
      this.display?.setSnapshot([], true)
      this.display?.message('Connecting…')
      this.onlineRevision = -1
      this.onlineRows = []
      this.placement = 0
    }
    updateOnlineHud(this.onlineRows, this.placement)
    if (this.initial && this.ready) this.refresh()
    const pending = this.pending
    if (!pending) return
    const now = Date.now()
    if (now >= pending.deadline) {
      this.pending = undefined
      this.display?.message('Try Refresh')
    } else if (this.ready && now >= pending.nextSend) {
      pending.nextSend = now + 3_000
      void room.send('leaderboardRefresh', { request: pending.request, runId: this.runId,
        displayName: AvatarBase.getOrNull(engine.PlayerEntity)?.name ?? '' })
    }
  }

  private refresh(): void {
    if (this.pending) return
    if (!this.ready) {
      this.display?.message('Connecting…')
      return
    }
    this.initial = false
    this.pending = { request: this.sessionId + '-' + (++this.sequence), deadline: Date.now() + 15_000, nextSend: 0 }
    this.display?.message('', true)
  }
}
