import {useEffect, useRef} from 'react'
import {useFrame, useThree} from '@react-three/fiber'
import * as THREE from 'three'
import {walkingDirection} from './collision'
import config from './scenes.json'
import { entranceVisible } from './Scenes'

// Desktop input owns no scene data; XR can take over without mouse interference.
export default function LookControls({view, walking, world, entrance, onAim, onEnter, onLockChange, onStatus}) {
  const {camera,gl} = useThree()
  const input = useRef({keys: new Set(), velocity: new THREE.Vector2()})
  const direction = useRef(new THREE.Vector3())
  const previousTarget = useRef(null)
  const pick = () => {
    camera.getWorldDirection(direction.current)
    if (walking) {
      return world.current?.pick(camera.position, direction.current) ? config.train.windowDestination : null
    }
    const target = entrance.current
    if (!entranceVisible(target)) return null
    const angle = Math.atan2(target.diameter / 2, target.distance)
    return direction.current.dot(target.direction) >= Math.cos(angle) ? target.target : null
  }

  useEffect(() => {
    const el=gl.domElement, state=input.current
    state.keys.clear();state.velocity.set(0,0)
    camera.position.fromArray(view.position);camera.fov=view.fov;camera.updateProjectionMatrix()
    const reset=()=>{state.keys.clear();state.velocity.set(0,0)}
    const changed=()=>{reset();onLockChange(document.pointerLockElement===el)}
    const click=async ()=>{
      if(gl.xr.isPresenting)return
      const locked=document.pointerLockElement===el
      const destination=locked && pick()
      if(destination) {
        document.exitPointerLock()
        onEnter(destination);return
      }
      if(!locked){
        if(!el.requestPointerLock){onStatus('Open in desktop Chrome or Firefox for mouse look.');return}
        try{await el.requestPointerLock();onStatus('')}catch{onStatus('Mouse lock unavailable. Click the scene to retry.')}
      }
    }
    const mouse=e=>{
      if(document.pointerLockElement!==el||gl.xr.isPresenting)return
      view.yaw+=e.movementX*config.train.controller.mouseSensitivity
      view.pitch=THREE.MathUtils.clamp(view.pitch-e.movementY*config.train.controller.mouseSensitivity,-Math.PI/2+.05,Math.PI/2-.05)
    }
    const keydown=e=>{
      if(document.pointerLockElement!==el)return
      if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();state.keys.add(e.code)}
    }
    const keyup=e=>state.keys.delete(e.code)
    const wheel=e=>{e.preventDefault();view.fov=THREE.MathUtils.clamp(view.fov+e.deltaY*.035,35,100);camera.fov=view.fov;camera.updateProjectionMatrix()}
    const lockError=()=>onStatus('Mouse lock unavailable. Click the scene to retry.')
    el.addEventListener('click',click);el.addEventListener('wheel',wheel,{passive:false})
    document.addEventListener('mousemove',mouse);document.addEventListener('pointerlockchange',changed);document.addEventListener('pointerlockerror',lockError)
    window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);window.addEventListener('blur',reset)
    return()=>{
      reset();el.removeEventListener('click',click);el.removeEventListener('wheel',wheel)
      document.removeEventListener('mousemove',mouse);document.removeEventListener('pointerlockchange',changed);document.removeEventListener('pointerlockerror',lockError)
      window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('blur',reset)
      if(document.pointerLockElement===el)document.exitPointerLock()
      onLockChange(false)
    }
  },[camera,gl,view,walking,world,entrance,onEnter,onLockChange,onStatus])
  useFrame((_,delta)=>{
    if(gl.xr.isPresenting)return
    const dt=Math.min(delta,.05), {keys,velocity}=input.current
    if(walking && world.current?.collision){
      const locked=document.pointerLockElement===gl.domElement
      const forward=locked?(Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))):0
      const strafe=locked?(Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))):0
      const [x,z]=walkingDirection(view.yaw,forward,strafe)
      // Exponential acceleration; releasing input stops promptly, with no drift.
      if(!forward&&!strafe)velocity.set(0,0)
      else velocity.lerp(new THREE.Vector2(x,z).multiplyScalar(config.train.controller.walkSpeed),1-Math.exp(-16*dt))
      world.current.collision.move(view.position,velocity.x*dt,velocity.y*dt)
    }
    camera.position.fromArray(view.position)
    camera.up.set(0,1,0)
    camera.lookAt(camera.position.x+Math.cos(view.pitch)*Math.cos(view.yaw),camera.position.y+Math.sin(view.pitch),camera.position.z+Math.cos(view.pitch)*Math.sin(view.yaw))
    const target = document.pointerLockElement === gl.domElement ? pick() : null
    if (target !== previousTarget.current) {
      previousTarget.current = target
      onAim(target)
    }
  })
  return null
}
