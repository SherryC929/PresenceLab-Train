import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {createAperture,createPortalScreen} from '../src/portalGeometry.js'
import {createTrainCollision} from '../src/collision.js'
const config=JSON.parse(await readFile(new URL('../src/scenes.json',import.meta.url),'utf8'))
assert.equal(config.train.portals.length,1,'only one configured destination')
const def=config.train.portals[0]
assert.equal(def.meshName,'Window_Left_03')
assert.equal(def.destination,'chapel')
const b=await readFile(new URL('../exports/carriage_phase1.glb',import.meta.url))
const {scene}=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
scene.updateMatrixWorld(true)
const collision=createTrainCollision(scene,config.train.controller),center=scene.getObjectByName(def.meshName).getWorldPosition(new Vector3())
const group=new Group();group.position.copy(center).add(new Vector3(...def.positionOffset))
const aperture=new Mesh(createAperture(def.aperture),new MeshBasicMaterial())
const screen=new Mesh(createPortalScreen(def.surface),new MeshBasicMaterial())
group.add(aperture,screen);group.updateMatrixWorld(true)
for(const dx of [-.5,0,.5])for(const dy of [-.42,0,.43]){
 const ray=new Raycaster(new Vector3(center.x+dx,center.y+dy,0),new Vector3(0,0,-1),0,2)
 assert.equal(ray.intersectObject(scene,true).length,0,'actual opening has no opaque blocker')
}
for(const offset of [-.8,0,.8]){
 const camera=new PerspectiveCamera(80,16/9,.03,100)
 camera.position.set(center.x+offset,1.65,.25);camera.lookAt(center.x,1.65,center.z);camera.updateMatrixWorld()
 assert(collision.canStand(camera.position.x,camera.position.z),'viewpoint is walkable')
 // Screen must cover the aperture from all three positions without revealing its edges.
 for(const dx of [-.5,0,.5])for(const dy of [-.4,0,.4]){
  const target=group.localToWorld(new Vector3(dx,dy,0))
  const ray=new Raycaster(camera.position.clone(),target.sub(camera.position).normalize())
  assert(ray.intersectObject(aperture).length,'test ray enters selected aperture')
  assert(ray.intersectObject(screen).length,'curved screen covers that aperture ray')
 }
 // Every other window center lies outside this stencil aperture, on both sides.
 scene.traverse(object=>{
  if(!/^Window_(Left|Right)_\d\d$/.test(object.name)||object.name===def.meshName)return
  const target=object.getWorldPosition(new Vector3()),distance=target.distanceTo(camera.position)
  const ray=new Raycaster(camera.position.clone(),target.sub(camera.position).normalize(),0,distance+.01)
  assert.equal(ray.intersectObject(aperture).length,0,`no aperture mask at ${object.name}`)
 })
}
assert(screen.geometry.boundingBox.max.z<-.5,'screen is behind the opening, not on the glass')
assert(screen.geometry.boundingBox.max.z-screen.geometry.boundingBox.min.z<.2,'curve is shallow')
const flat=createPortalScreen({...def.surface,curvatureRadius:0})
assert.equal(flat.boundingBox.min.z,flat.boundingBox.max.z,'radius zero provides a stable flat fallback')
// Vertical extrusion + a fixed pinhole projector: source azimuth cannot vary with height.
const vertices=screen.geometry.attributes.position
for(let i=0;i<65;i++){
 assert.equal(vertices.getX(i),vertices.getX(i+65))
 assert.equal(vertices.getZ(i),vertices.getZ(i+65))
}
console.log('PASS: one portal; 9 clear GLB opening rays; 3 walkable views with full screen coverage; all other 11 window centers excluded from mask; shallow curvature and flat fallback; upright vertical geometry.')
