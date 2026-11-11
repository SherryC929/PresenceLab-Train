import React,{useEffect,useMemo,useRef,useState} from 'react'
import {useFrame,useLoader,useThree} from '@react-three/fiber'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import * as THREE from 'three'
import config from './scenes.json'
import {createTrainCollision} from './collision'
import PortalWindow from './PortalWindow'
export function Train({world,active,onHover}){
 const {scene}=useLoader(GLTFLoader,config.train.model)
 const collision=useMemo(()=>createTrainCollision(scene,config.train.controller),[scene])
 const {camera,gl,pointer}=useThree()
 const registry=useMemo(()=>new Map(),[]),hovered=useRef(false)
 useEffect(()=>{
  const pick=(ndc)=>[...registry.values()].map(hit=>hit(camera,ndc)).filter(Boolean).sort((a,b)=>a.distance-b.distance)[0]
  const data={collision,registry,interact:(viewCamera,locked,event)=>{
   const rect=gl.domElement.getBoundingClientRect()
   const ndc=locked?new THREE.Vector2(0,0):new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1)
   return pick(ndc)?.destination
  },aim:()=>Boolean(pick(document.pointerLockElement===gl.domElement?new THREE.Vector2(0,0):pointer))}
  world.current=data
  scene.traverse(object=>{if(object.isLight)object.intensity=Math.min(object.intensity,3)})
  return()=>{if(world.current===data)world.current=null}
 },[camera,gl,pointer,collision,registry,world,scene])
 useFrame(()=>{
  const value=active&&Boolean(world.current?.aim())
  if(value!==hovered.current){hovered.current=value;onHover(value);gl.domElement.style.cursor=value?'pointer':''}
 })
 return <><hemisphereLight args={['#fff4dc','#6c5141',2.4]}/><ambientLight intensity={.6}/><pointLight position={[0,2.3,0]} intensity={25} distance={15}/><pointLight position={[-4,2.3,0]} intensity={15} distance={10}/><pointLight position={[4,2.3,0]} intensity={15} distance={10}/><primitive object={scene}/>
 {config.train.portals.map(definition=><PortalWindow key={definition.id} definition={definition} location={config[definition.destination]} model={scene} registry={registry}/>)}</>
}
// Keep the full-resolution viewer texture; never silently select the mobile image.
export function Panorama({location=config.chapel}){
 const texture=useLoader(THREE.TextureLoader,location.panorama)
 const {scene,gl}=useThree()
 useEffect(()=>{
  if(texture.image.width>gl.capabilities.maxTextureSize)throw Error(`Panorama needs ${texture.image.width}px textures; this GPU supports ${gl.capabilities.maxTextureSize}px. Use a supported GPU or explicitly configure another asset.`)
  texture.mapping=THREE.EquirectangularReflectionMapping;texture.colorSpace=THREE.SRGBColorSpace;scene.background=texture
  const o=location.orientation;scene.backgroundRotation.set(THREE.MathUtils.degToRad(o.pitchDegrees),THREE.MathUtils.degToRad(o.yawDegrees),THREE.MathUtils.degToRad(o.rollDegrees),'YXZ')
  return()=>{scene.background=null;scene.backgroundRotation.set(0,0,0)}
 },[texture,scene,gl,location])
 return null
}
export function SpatialAudio({active,enabled,onStatus,location=config.chapel}){
 const {camera}=useThree();const [audio]=useState(()=>{const listener=new THREE.AudioListener();const sound=new THREE.PositionalAudio(listener);sound.panner.panningModel='HRTF';sound.position.fromArray(location.audio.position);sound.setRefDistance(location.audio.refDistance);sound.setVolume(location.audio.volume);sound.setLoop(true);return {listener,sound}})
 const [ready,setReady]=useState(false)
 useEffect(()=>{camera.add(audio.listener);return()=>{camera.remove(audio.listener);if(audio.sound.isPlaying)audio.sound.stop();audio.sound.disconnect()}},[camera,audio])
 useEffect(()=>{if(!enabled||ready)return;let cancelled=false;onStatus('Loading audio…');new THREE.AudioLoader().load(location.audio.url,buffer=>{if(cancelled)return;/* A point source uses mono, rather than treating a stereo recording as ambisonics. */const mono=audio.listener.context.createBuffer(1,buffer.length,buffer.sampleRate);const out=mono.getChannelData(0);for(let c=0;c<buffer.numberOfChannels;c++){const input=buffer.getChannelData(c);for(let i=0;i<buffer.length;i++)out[i]+=input[i]/buffer.numberOfChannels}audio.sound.setBuffer(mono);setReady(true);onStatus('')},undefined,()=>{if(!cancelled)onStatus('Audio unavailable. Mute and enable to retry.')});return()=>{cancelled=true}},[enabled,ready,audio,onStatus,location])
 useEffect(()=>{if(active&&enabled&&ready){if(!audio.sound.isPlaying)audio.sound.play()}else if(audio.sound.isPlaying)audio.sound.pause()},[active,enabled,ready,audio])
 return <primitive object={audio.sound}/>
}
