import { Box3, Raycaster, Vector3 } from 'three'

export function createWindowPicker(model) {
  model.updateMatrixWorld(true)
  const windows = []
  model.traverse(frame => {
    const { interaction_type, opening_width_m, opening_height_m } = frame.userData
    if (interaction_type !== 'portal_window') return

    const center = frame.getWorldPosition(new Vector3())
    const wall = model.getObjectByName(frame.name.replace(/^Window_/, 'Wall_') + '_Opening')
    const bounds = new Box3().setFromObject(frame)
    if (wall) bounds.expandByObject(wall)
    windows.push({
      center,
      width: opening_width_m,
      height: opening_height_m,
      outerZ: center.z < 0 ? bounds.min.z : bounds.max.z,
      name: frame.name
    })
  })
  const raycaster = new Raycaster()

  // The metadata identifies each opening; the real frame, wall thickness and
  // furniture decide whether a ray can make it through.
  return (origin, direction) => {
    if (Math.abs(direction.z) < 1e-6) return null
    for (const { center, width, height, outerZ, name } of windows) {
      const distance = (center.z - origin.z) / direction.z
      if (distance <= 0 || center.z * direction.z <= 0) continue
      if (Math.abs(origin.x + distance * direction.x - center.x) > width / 2 ||
          Math.abs(origin.y + distance * direction.y - center.y) > height / 2) continue
      raycaster.set(origin, direction)
      raycaster.far = (outerZ - origin.z) / direction.z + .001
      return raycaster.intersectObject(model, true).length ? null : name
    }
    return null
  }
}
