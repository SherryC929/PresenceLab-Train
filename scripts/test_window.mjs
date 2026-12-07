import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Vector3 } from 'three'
import { createWindowPicker } from '../src/windowPicking.js'

const bytes = await readFile(new URL('../exports/carriage_phase1.glb', import.meta.url))
const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
const pick = createWindowPicker(scene)
let windows = 0
scene.traverse(frame => {
  if (frame.userData.interaction_type !== 'portal_window') return
  const center = frame.getWorldPosition(new Vector3())
  const direction = new Vector3(0, 0, Math.sign(center.z))
  for (const dx of [-.5, 0, .5]) {
    const origin = new Vector3(center.x + dx, 1.65, 0)
    assert.equal(pick(origin, direction), frame.name, 'clear opening is selectable')
  }
  assert.equal(pick(new Vector3(center.x + .67, 1.65, 0), direction), null, 'frame is solid')
  assert.equal(pick(new Vector3(center.x + .60, center.y + .55, 0), direction), null, 'rounded corner is solid')
  const nearSeat = new Vector3(center.x - .51, 1.65, 0)
  const down = new Vector3(center.x - .51, 1, center.z).sub(nearSeat).normalize()
  assert.equal(pick(nearSeat, down), null, 'seat in front of a window blocks the ray')
  windows++
})
assert.equal(windows, 12)
assert.equal(pick(new Vector3(0, 1.65, 0), new Vector3(1, 0, 0)), null, 'end door is solid')
console.log('PASS: 36 clear rays across 12 GLB windows; frames, corners, seats and end door block selection.')
