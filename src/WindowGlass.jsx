import React, { useMemo } from 'react'
import { Color, DoubleSide, Shape, Vector3 } from 'three'

const vertexShader = `
  varying vec3 surfacePosition;
  varying vec3 surfaceNormal;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    surfacePosition = world.xyz;
    surfaceNormal = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const fragmentShader = `
  uniform vec3 tint;
  uniform float opacity;
  uniform float grazingOpacity;
  varying vec3 surfacePosition;
  varying vec3 surfaceNormal;
  void main() {
    vec3 eye = normalize(cameraPosition - surfacePosition);
    float grazing = 1.0 - abs(dot(eye, normalize(surfaceNormal)));
    gl_FragColor = vec4(tint, opacity + grazingOpacity * pow(grazing, 3.0));
    #include <colorspace_fragment>
  }
`

export default function WindowGlass({ model, settings }) {
  const panes = useMemo(() => {
    const windows = []
    model.traverse(frame => {
      const { interaction_type, opening_width_m, opening_height_m } = frame.userData
      if (interaction_type !== 'portal_window') return
      const x = opening_width_m / 2 - settings.inset
      const y = opening_height_m / 2 - settings.inset
      const radius = settings.cornerRadius - settings.inset
      const shape = new Shape()
      shape.absarc(x - radius, y - radius, radius, 0, Math.PI / 2)
      shape.absarc(-x + radius, y - radius, radius, Math.PI / 2, Math.PI)
      shape.absarc(-x + radius, -y + radius, radius, Math.PI, Math.PI * 1.5)
      shape.absarc(x - radius, -y + radius, radius, Math.PI * 1.5, Math.PI * 2)
      shape.closePath()
      windows.push({ name: frame.name, center: model.worldToLocal(frame.getWorldPosition(new Vector3())), shape })
    })
    return windows
  }, [model, settings])
  const uniforms = useMemo(() => ({
    tint: { value: new Color(settings.color) },
    opacity: { value: settings.opacity },
    grazingOpacity: { value: settings.grazingOpacity }
  }), [settings])

  // Panes are siblings of the GLB. Collision and window picking use the GLB mesh tree.
  return panes.map(({ name, center, shape }) => <mesh key={name} position={center}>
    <shapeGeometry args={[shape, 6]} />
    <shaderMaterial vertexShader={vertexShader} fragmentShader={fragmentShader}
      uniforms={uniforms} side={DoubleSide} transparent depthWrite={false} forceSinglePass toneMapped={false} />
  </mesh>)
}
