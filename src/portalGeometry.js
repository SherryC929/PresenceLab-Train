import {BufferGeometry, Float32BufferAttribute, Shape, ShapeGeometry} from 'three'

export function createAperture({width,height,cornerRadius}) {
  const x=width/2,y=height/2,r=Math.min(cornerRadius,x,y),s=new Shape()
  s.moveTo(-x+r,-y);s.lineTo(x-r,-y);s.quadraticCurveTo(x,-y,x,-y+r)
  s.lineTo(x,y-r);s.quadraticCurveTo(x,y,x-r,y)
  s.lineTo(-x+r,y);s.quadraticCurveTo(-x,y,-x,y-r)
  s.lineTo(-x,-y+r);s.quadraticCurveTo(-x,-y,-x+r,-y)
  return new ShapeGeometry(s,12)
}

// Vertical extrusion of a shallow cylindrical arc. Radius 0 gives a flat
// screen using exactly the same projection, masking, and interaction.
export function createPortalScreen({width,height,depth,curvatureRadius}) {
  const segments=64,vertices=[],indices=[]
  for(let row=0;row<2;row++)for(let i=0;i<=segments;i++){
    const arc=width*(i/segments-.5),a=curvatureRadius?arc/curvatureRadius:0
    vertices.push(curvatureRadius?curvatureRadius*Math.sin(a):arc,(row-.5)*height,
      -depth+(curvatureRadius?curvatureRadius*(1-Math.cos(a)):0))
  }
  for(let i=0;i<segments;i++){
    const a=i,b=i+1,c=i+segments+1,d=c+1
    indices.push(a,b,c,b,d,c)
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingBox()
  return geometry
}

// Fixed rectilinear projector, independent of the moving player. Vertical
// panorama meridians map to vertical screen lines; there is no image roll,
// camera-dependent UV offset, or pitch rotation used to frame the tower.
export const portalVertexShader=`
  varying vec3 screenPoint;
  void main(){screenPoint=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
`
export const portalFragmentShader=`
  uniform sampler2D panorama;
  uniform vec3 referencePosition;
  uniform mat3 sourceRotation;
  uniform float imageScale;
  uniform float lensShiftY;
  varying vec3 screenPoint;
  void main(){
    vec3 delta=screenPoint-referencePosition;
    vec3 ray=vec3(delta.x*imageScale,delta.y*imageScale-delta.z*lensShiftY,delta.z);
    vec3 direction=normalize(sourceRotation*ray);
    vec2 uv=vec2(atan(direction.z,direction.x)/6.28318530718+.5,
                 asin(clamp(direction.y,-1.0,1.0))/3.14159265359+.5);
    gl_FragColor=texture2D(panorama,uv);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
