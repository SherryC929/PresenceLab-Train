// Integration checks against the actual GLB, not a duplicated rectangular layout.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createTrainCollision,walkingDirection} from '../src/collision.js'
const bytes=await readFile(new URL('../exports/carriage_phase1.glb',import.meta.url))
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
const config=JSON.parse(await readFile(new URL('../src/scenes.json',import.meta.url),'utf8'))
const c=createTrainCollision(scene,config.train.controller)
assert(Math.abs(c.bounds.min.x+5.6)<.001 && Math.abs(c.bounds.max.z-1.4)<.001)
assert(c.boxes.some(b=>b.name.startsWith('Seat_')))
assert(c.boxes.some(b=>b.name==='Door_Front'))
assert(c.canStand(-.8,0))
assert(!c.canStand(-1.31,-.95),'seat cushion is solid')
assert(!c.canStand(-.8,-.95),'table is solid')
assert(!c.canStand(-.8,-1.4),'window boundary is solid')
assert(c.canStand(5.1,.8),'wider vestibule must remain accessible')
assert(!c.canStand(5.65,0),'closed door is not an exit')
for(const yaw of [0,Math.PI/2,-Math.PI/2,Math.PI]){
 for(const [f,s] of [[1,0],[-1,0],[0,-1],[0,1],[1,1],[-1,-1]]){
  const d=walkingDirection(yaw,f,s)
  assert(Math.abs(Math.hypot(...d)-1)<1e-9,'diagonal speed normalized')
  const p=[0,100,0]
  for(let i=0;i<600;i++){
   c.move(p,d[0]*.03,d[1]*.03)
   assert(c.canStand(p[0],p[2]),'movement stays clear of geometry and supported')
   assert.equal(p[1],c.floorY+c.eyeHeight,'no vertical drift')
  }
 }
}
assert.deepEqual(walkingDirection(0,1,0),[1,0])
assert.deepEqual(walkingDirection(0,0,1),[0,1])
// Large steps cannot tunnel through a seat; side collision still allows aisle travel.
const seat=[-1.31,1.65,0];c.move(seat,0,-5);assert(seat[2]>-.34)
const door=[0,1.65,0];c.move(door,20,0);assert(door[0]<5.4)
const vestibule=[4.3,1.65,0];c.move(vestibule,1,0);c.move(vestibule,0,.8);assert(vestibule[2]>.7)
let seed=47;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const p=[-.8,1.65,0]
for(let i=0;i<8000;i++){c.move(p,(random()-.5)*.12,(random()-.5)*.12);assert(c.canStand(p[0],p[2]))}
console.log(`PASS: ${c.boxes.length} model-derived solid bounds; camera-relative directions, normalized diagonals, seats/tables/windows/doors, vestibule access, no tunnelling or height drift, 8000 random collision steps.`)
