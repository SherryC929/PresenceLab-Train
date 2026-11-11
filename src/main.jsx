import React,{Suspense,useCallback,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Canvas} from '@react-three/fiber'
import * as THREE from 'three'
import {Train,Panorama,SpatialAudio} from './Scenes'
import LookControls from './LookControls'
import config from './scenes.json'
import './style.css'
const view=(position,direction)=>({position:[...position],yaw:THREE.MathUtils.degToRad(direction.yawDegrees),pitch:THREE.MathUtils.degToRad(direction.pitchDegrees),fov:80})
class Boundary extends React.Component{state={error:null};static getDerivedStateFromError(error){return {error}}render(){return this.state.error?<p className="status" role="alert">{this.state.error.message} · Reload to retry.</p>:this.props.children}}
function App(){
 const [place,setPlace]=useState('train'),[enabled,setEnabled]=useState(false),[status,setStatus]=useState(''),[loading,setLoading]=useState(true),[locked,setLocked]=useState(false),[crosshair,setCrosshair]=useState(true),[hovered,setHovered]=useState(false)
 const review=import.meta.env.DEV&&new URLSearchParams(window.location.search).has('window-review')
 const reviewView=(offset)=>{
  const p=[config.train.initialPosition[0]+offset,config.train.controller.eyeHeight,.25]
  if(!world.current?.collision.canStand(p[0],p[2])){setStatus('Review viewpoint is obstructed.');return}
  train.current.position=p
  train.current.yaw=Math.atan2(-1.4-p[2],config.train.initialPosition[0]-p[0])
  train.current.pitch=0;train.current.fov=80
 }
 const world=useRef(null)
 const train=useRef(view(config.train.initialPosition,config.train.initialDirection)),visits=useRef({}),lastLocation=useRef(config.train.portals[0].destination)
 if(place!=='train')lastLocation.current=place
 const location=config[lastLocation.current]
 if(!visits.current[lastLocation.current])visits.current[lastLocation.current]=view([0,0,0],location.initialDirection)
 const enter=useCallback((destination='chapel')=>{setStatus('');setHovered(false);setPlace(destination)},[])
 const toggleAudio=async()=>{try{if(!enabled)await THREE.AudioContext.getContext().resume();setEnabled(v=>!v);setStatus('')}catch{setStatus('Audio could not start. Try enabling again.')}}
 return <main><Boundary><Canvas gl={{stencil:true}} camera={{near:.03,far:100,fov:80}} dpr={[1,2]} onCreated={({gl})=>{gl.xr.enabled=true;setLoading(false)}}>
 <Suspense fallback={<LoadStatus onChange={setLoading}/>}><TrainVisibility active={place==='train'} world={world} onHover={setHovered}/>{place!=='train'&&<Panorama location={location}/>}</Suspense>
 <LookControls key={`controls:${place}`} view={place==='train'?train.current:visits.current[place]} walking={place==='train'} world={world} onEnter={enter} onLockChange={setLocked} onStatus={setStatus}/><SpatialAudio key={`audio:${lastLocation.current}`} location={location} active={place!=='train'} enabled={enabled} onStatus={setStatus}/>
 </Canvas></Boundary>
 <header><span>DUKE / DKU · PRESENCE LAB</span><h1>{place==='train'?'The Presence Train':location.title}</h1></header>
 {review&&place==='train'&&<nav style={{position:'absolute',top:100,left:30,maxWidth:'90%',flexWrap:'wrap'}} aria-label="Window review"><button onClick={()=>reviewView(0)}>Front view</button><button onClick={()=>reviewView(-.8)}>Left view</button><button onClick={()=>reviewView(.8)}>Right view</button><button onClick={()=>{train.current.position=[-.8,1.65,0];train.current.yaw=Math.PI/2;train.current.pitch=0}}>Opposite side</button><button onClick={()=>{train.current.position=[-4.8,1.65,0];train.current.yaw=0;train.current.pitch=0}}>Along aisle</button></nav>}
 {crosshair&&<div aria-hidden="true" className={`crosshair ${hovered?'interactive':''}`}>+</div>}
 <footer><span>{locked?(place==='train'?'WASD · Esc to release':'Esc to release · Scroll to zoom'):'Click to look · Esc to release'}</span><nav>{place==='train'?<><button onClick={()=>setCrosshair(v=>!v)} aria-pressed={crosshair} aria-label="Show crosshair">＋</button><button onClick={()=>{train.current.position=[...config.train.initialPosition];train.current.yaw=THREE.MathUtils.degToRad(-90);train.current.pitch=0}}>Face window</button></>:<><button onClick={toggleAudio} aria-pressed={enabled}>{enabled?'Mute audio':'Enable audio'}</button><button onClick={()=>{document.exitPointerLock?.();setStatus('');setPlace('train')}}>Back to Train</button></>}</nav></footer>
 {place!=='train'&&location.partial&&<small className="note">Partial panorama · dark areas were not captured</small>}{(loading||status)&&<p className="status" role="status">{status||'Loading scene…'}</p>}
 </main>
}
function LoadStatus({onChange}){React.useEffect(()=>{onChange(true);return()=>onChange(false)},[onChange]);return null}
// The loader cache retains the model across visits.
function TrainVisibility({active,world,onHover}){return <group visible={active}><Train world={world} active={active} onHover={onHover}/></group>}
createRoot(document.getElementById('root')).render(<App/> )
