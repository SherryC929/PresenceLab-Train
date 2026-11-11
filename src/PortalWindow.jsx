import React,{useEffect,useMemo,useRef} from 'react'
import {useLoader,useThree} from '@react-three/fiber'
import * as THREE from 'three'
import {createAperture,createPortalScreen,portalVertexShader,portalFragmentShader} from './portalGeometry'

// One self-contained, masked destination. The GLB is only read, never edited.
// Each instance needs a unique stencilRef (1..255) and registry id.
export default function PortalWindow({definition,location,model,registry}) {
  const texture=useLoader(THREE.TextureLoader,location.panorama)
  const {gl}=useThree(),mask=useRef()
  const {aperture,surface}=definition
  const placement=useMemo(()=>{
    model.updateMatrixWorld(true)
    const window=model.getObjectByName(definition.meshName)
    if(!window)throw Error(`Portal window missing: ${definition.meshName}`)
    const position=window.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(...definition.positionOffset))
    const rotation=definition.rotationDegrees.map(THREE.MathUtils.degToRad)
    return {position:position.toArray(),rotation}
  },[model,definition])
  const opening=useMemo(()=>createAperture(aperture),[aperture])
  const screen=useMemo(()=>createPortalScreen(surface),[surface])
  const uniforms=useMemo(()=>{
    const o=location.orientation
    const orientation=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-THREE.MathUtils.degToRad(o.pitchDegrees),-THREE.MathUtils.degToRad(o.yawDegrees),-THREE.MathUtils.degToRad(o.rollDegrees),'YXZ'))
    const heading=new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(-90-surface.yawDegrees))
    return {panorama:{value:texture},referencePosition:{value:new THREE.Vector3(...surface.referencePosition)},sourceRotation:{value:new THREE.Matrix3().setFromMatrix4(orientation.multiply(heading))},imageScale:{value:surface.scale},lensShiftY:{value:surface.lensShiftY}}
  },[texture,location,surface])
  useEffect(()=>{
    if(!gl.getContext().getContextAttributes().stencil)throw Error('PortalWindow requires a stencil-enabled renderer.')
    if(texture.image.width>gl.capabilities.maxTextureSize)throw Error('Panorama exceeds this GPU’s maximum texture size.')
    texture.colorSpace=THREE.SRGBColorSpace;texture.needsUpdate=true
  },[texture,gl])
  useEffect(()=>{
    const ray=new THREE.Raycaster()
    const hit=(camera,ndc)=>{
      ray.far=Infinity;ray.setFromCamera(ndc,camera)
      const apertureHit=ray.intersectObject(mask.current,false)[0]
      if(!apertureHit)return null
      ray.far=apertureHit.distance-.002
      if(ray.intersectObject(model,true).length)return null
      return {distance:apertureHit.distance,destination:definition.destination}
    }
    registry.set(definition.id,hit)
    return()=>{registry.delete(definition.id)}
  },[definition,model,registry])
  useEffect(()=>()=>{opening.dispose();screen.dispose()},[opening,screen])
  return <group position={placement.position} rotation={placement.rotation}>
    {/* Model depth first; mask writes stencil only where this opening is visible. */}
    <mesh ref={mask} geometry={opening} renderOrder={1}>
      <meshBasicMaterial colorWrite={false} depthWrite={false} stencilWrite stencilRef={definition.stencilRef}
        stencilFunc={THREE.AlwaysStencilFunc} stencilZPass={THREE.ReplaceStencilOp}/>
    </mesh>
    {/* A physical surface metres beyond the opening, never drawn outside its stencil. */}
    <mesh geometry={screen} renderOrder={2}>
      <shaderMaterial uniforms={uniforms} vertexShader={portalVertexShader} fragmentShader={portalFragmentShader}
        depthWrite={false} stencilWrite stencilRef={definition.stencilRef} stencilFunc={THREE.EqualStencilFunc}/>
    </mesh>
  </group>
}
