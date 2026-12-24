import RAPIER from '@dimforge/rapier3d-compat'
import { blocks, type Point } from '@nightfall/shared'

await RAPIER.init()

/** Floor height follows the ramps. Kinematic collision only needs the horizontal footprint. */
export class Physics {
  private world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  private controller = this.world.createCharacterController(.012)
  private mover = this.world.createCollider(RAPIER.ColliderDesc.capsule(.43, .34))
  private walls = blocks.map(b => this.world.createCollider(
    RAPIER.ColliderDesc.cuboid(b.w / 2, 2, b.d / 2).setTranslation(b.x, 0, b.z)
  ))

  sync(open: number[]) {
    for (const b of blocks) {
      if (b.kind === 'door') this.walls[b.id]!.setEnabled(!open.includes(b.id))
    }
    this.world.step()
  }

  move(p: Point, dx: number, dz: number) {
    this.mover.setTranslation({ x:p.x, y:0, z:p.z })
    this.controller.computeColliderMovement(this.mover, { x:dx, y:0, z:dz })
    const d = this.controller.computedMovement()
    p.x += d.x
    p.z += d.z
  }

  dispose() { this.world.free() }
}
