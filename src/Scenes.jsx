import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import * as THREE from 'three'
import config from './scenes.json'
import { assetUrl } from './assetUrl'
import { createTrainCollision } from './collision'
import { createWindowPicker } from './windowPicking'
import WindowGlass from './WindowGlass'

const radians = THREE.MathUtils.degToRad

export function directionVector(yaw, pitch) {
  return new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw))
}

export function Train({ world, active }) {
  const { scene } = useLoader(GLTFLoader, assetUrl(config.train.model))
  useLayoutEffect(() => {
    scene.updateWorldMatrix(true, true)
    const data = {
      collision: createTrainCollision(scene, config.train.controller),
      pick: createWindowPicker(scene)
    }
    world.current = data
    scene.traverse(object => {
      if (object.isLight) object.intensity = Math.min(object.intensity, 3)
    })
    return () => { if (world.current === data) world.current = null }
  }, [world, scene])

  return <group visible={active} position-y={config.train.elevation}>
    <hemisphereLight args={['#fff4dc', '#6c5141', 2.4]} />
    <ambientLight intensity={.6} />
    <pointLight position={[0, 2.3, 0]} intensity={25} distance={15} />
    <pointLight position={[-4, 2.3, 0]} intensity={15} distance={10} />
    <pointLight position={[4, 2.3, 0]} intensity={15} distance={10} />
    <primitive object={scene} />
    <WindowGlass model={scene} settings={config.train.glass} />
  </group>
}

const photoVertex = `
  varying vec3 sourceDirection;
  void main() {
    sourceDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const videoVertex = `
  uniform mat3 worldToSource;
  varying vec3 sourceDirection;
  void main() {
    sourceDirection = worldToSource * position;
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = clip.xyww;
  }
`
const panoramaFragment = `
  uniform sampler2D panorama;
  uniform float exposure;
  varying vec3 sourceDirection;
  #include <common>
  void main() {
    vec2 uv = equirectUv(normalize(sourceDirection));
    gl_FragColor = texture2D(panorama, uv);
    #ifdef VIDEO_PANORAMA
      gl_FragColor = sRGBTransferEOTF(gl_FragColor);
    #endif
    gl_FragColor.rgb *= exposure;
    #include <colorspace_fragment>
  }
`

function PanoramaMaterial({ texture, exposureEV = 0, videoOrientation }) {
  const maxTextureSize = useThree(state => state.gl.capabilities.maxTextureSize)
  const video = Boolean(videoOrientation)
  const { width, height } = video
    ? { width: texture.image.videoWidth, height: texture.image.videoHeight }
    : texture.image
  if (Math.max(width, height) > maxTextureSize) {
    throw Error(`The panorama requires ${width} × ${height} textures. This GPU supports up to ${maxTextureSize}px.`)
  }

  const uniforms = useMemo(() => {
    const values = { panorama: { value: texture }, exposure: { value: 2 ** exposureEV } }
    if (videoOrientation) {
      values.worldToSource = {
        value: new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationY(radians(videoOrientation.yawDegrees)))
      }
    }
    return values
  }, [texture, exposureEV, videoOrientation])

  return <shaderMaterial uniforms={uniforms} defines={video ? { VIDEO_PANORAMA: true } : {}}
    vertexShader={video ? videoVertex : photoVertex} fragmentShader={panoramaFragment}
    side={THREE.BackSide} depthTest={!video} depthWrite={!video} toneMapped={false} />
}

const ignoreRaycast = () => {}

export function PhotoPanorama({ location }) {
  const maxTextureSize = useThree(state => state.gl.capabilities.maxTextureSize)
  const panorama = location.panoramas.find(({ width }) => width <= maxTextureSize) ?? location.panoramas.at(-1)
  const texture = useLoader(THREE.TextureLoader, assetUrl(panorama.src))
  texture.colorSpace = THREE.SRGBColorSpace
  const { center, radius } = location.photoSphere
  return <mesh name="Train exterior panorama" position={center} rotation={[0, radians(location.orientation.yawDegrees), 0]}
    scale={radius} raycast={ignoreRaycast}>
    <sphereGeometry args={[1, 96, 48]} />
    <PanoramaMaterial texture={texture} exposureEV={location.photoExposureEV} />
  </mesh>
}

export function VideoPanorama({ video, location }) {
  const [texture, setTexture] = useState(null)
  useEffect(() => {
    const nextTexture = new THREE.VideoTexture(video)
    nextTexture.colorSpace = THREE.SRGBColorSpace
    // A paused return visit may have a decoded frame but no new frame callback.
    nextTexture.needsUpdate = true
    setTexture(nextTexture)
    return () => nextTexture.dispose()
  }, [video])
  return texture && <mesh frustumCulled={false} renderOrder={-1000}>
    <sphereGeometry args={[1, 48, 24]} />
    <PanoramaMaterial texture={texture} videoOrientation={location.orientation} />
  </mesh>
}

export function Entrance({ entrance, aim, video, ready, hovered }) {
  const ring = useRef(null)
  const direction = useMemo(() => directionVector(
    radians(entrance.direction.yawDegrees), radians(entrance.direction.pitchDegrees)
  ), [entrance])
  const position = useMemo(() => direction.clone().multiplyScalar(entrance.distance), [direction, entrance])
  const quaternion = useMemo(() => new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 0, 1), direction.clone().negate()
  ), [direction])

  useEffect(() => {
    const target = { ...entrance, direction, video, ready }
    aim.current = target
    return () => { if (aim.current === target) aim.current = null }
  }, [aim, entrance, direction, video, ready])
  useFrame(({ clock }) => {
    ring.current.visible = entranceVisible(aim.current)
    ring.current.material.opacity = hovered ? 1 : .78 + Math.sin(clock.elapsedTime * 2.4) * .15
  })

  return <mesh ref={ring} position={position} quaternion={quaternion} visible={false}>
    <ringGeometry args={[entrance.diameter * .36, entrance.diameter / 2, 32]} />
    <meshBasicMaterial color={hovered ? '#fff4d0' : '#ffda85'} transparent depthWrite={false} toneMapped={false} />
  </mesh>
}

export function entranceVisible(entrance) {
  if (!entrance?.ready) return false
  const time = entrance.video.currentTime
  return !entrance.timeRange || (time >= entrance.timeRange[0] && time <= entrance.timeRange[1])
}
