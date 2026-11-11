import {Raycaster, Vector3} from 'three'

// This carriage has one flat floor and no stairs. A grounded vertical cylinder
// (circle in XZ) against mesh-derived boxes avoids a physics engine and gravity jitter.
export function createTrainCollision(scene, {radius = .2, eyeHeight = 1.65} = {}) {
  scene.updateMatrixWorld(true)
  const floor = scene.getObjectByName('Floor_Main')
  if (!floor?.isMesh) throw Error('Floor_Main missing: review the train collision setup.')
  floor.geometry.computeBoundingBox()
  const bounds = floor.geometry.boundingBox.clone().applyMatrix4(floor.matrixWorld)
  const floorY = bounds.max.y
  const boxes = []
  scene.traverse(object => {
    if (!object.isMesh || object === floor) return
    object.geometry.computeBoundingBox()
    // Use this mesh only, not descendants: a window-frame parent's subtree
    // includes the sill and would otherwise produce an overly large collider.
    const box = object.geometry.boundingBox.clone().applyMatrix4(object.matrixWorld)
    if (box.max.y <= floorY + .015 || box.min.y >= floorY + 1.8) return
    boxes.push({name: object.name, minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z})
  })
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, .2)
  const samples = [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]]
  function canStand(x, z) {
    if (x - radius < bounds.min.x || x + radius > bounds.max.x || z - radius < bounds.min.z || z + radius > bounds.max.z) return false
    for (const box of boxes) {
      const dx = x - Math.max(box.minX, Math.min(x, box.maxX))
      const dz = z - Math.max(box.minZ, Math.min(z, box.maxZ))
      if (dx * dx + dz * dz < radius * radius) return false
    }
    // Support checks use the floor triangles, not a guessed rectangular nav area.
    for (const [dx,dz] of samples) {
      ray.ray.origin.set(x + dx, floorY + .1, z + dz)
      const hit = ray.intersectObject(floor, false)[0]
      if (!hit || Math.abs(hit.point.y - floorY) > .01) return false
    }
    return true
  }
  function move(position, dx, dz) {
    // Small steps prevent tunnelling even during slow frames. Try the full move
    // first; if blocked, slide along either axis without accumulating velocity.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx,dz) / .035))
    for (let i=0; i<steps; i++) {
      const sx=dx/steps, sz=dz/steps
      if (canStand(position[0]+sx,position[2]+sz)) {position[0]+=sx;position[2]+=sz}
      else {
        if (canStand(position[0]+sx,position[2])) position[0]+=sx
        if (canStand(position[0],position[2]+sz)) position[2]+=sz
      }
    }
    position[1] = floorY + eyeHeight
    return position
  }
  return {bounds, floorY, eyeHeight, radius, boxes, canStand, move}
}

// Yaw is measured from +X toward +Z; pitch never affects walking speed.
export function walkingDirection(yaw, forward, strafe) {
  const length = Math.hypot(forward, strafe)
  if (!length) return [0,0]
  return [(Math.cos(yaw)*forward-Math.sin(yaw)*strafe)/length,
          (Math.sin(yaw)*forward+Math.cos(yaw)*strafe)/length]
}
