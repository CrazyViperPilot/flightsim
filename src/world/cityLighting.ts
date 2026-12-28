import * as T from 'three'

// Night intensity is shared by all cached districts, including ones loaded
// after a change of time of day. Grids use metres, never screen coordinates.
export type NightLevel = { value: number }
export const windowShader = `
uniform float nightLevel;
float lightSeed(vec2 cell) {
  vec3 p=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
vec3 litWindows(vec2 grid, float mask, float detail, float seed) {
  vec2 id=floor(grid)+vec2(seed,0.);
  float occupied=lightSeed(id);
  vec3 bulb=mix(vec3(1.,.51,.19),vec3(.55,.78,1.),smoothstep(.72,.93,occupied));
  // Integrate small windows into a muted average at long range.
  vec3 panes=bulb*mask*step(.58,occupied)*(.54+.4*lightSeed(id.yx+23.));
  return nightLevel*mix(vec3(.096,.062,.032),panes,detail);
}
`

export function illuminateLandmark(material: T.MeshLambertMaterial, level: NightLevel) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.nightLevel = level
    const varying = 'varying vec3 localPoint; varying vec3 localNormal;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      localPoint=position;
      localNormal=normal;
    `,
      )
    shader.fragmentShader =
      varying +
      windowShader +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 n=normalize(localNormal);
      vec2 grid=vec2(dot(localPoint.xz,vec2(-n.z,n.x)),localPoint.y)/vec2(3.2,3.8);
      float detail=1.-smoothstep(.32,1.,max(fwidth(grid.x),fwidth(grid.y)));
      if(nightLevel>0.){
        vec3 c=diffuseColor.rgb;
        float uplight=.21+.28*abs(n.z*.85+n.x*.52);
        totalEmissiveRadiance+=nightLevel*uplight*c*vec3(1.,.79,.58);
        if(c.b>c.r*1.65 && c.b>.22 && abs(n.y)<.45){
          vec2 pane=abs(fract(grid)-.5);
          float mask=1.-smoothstep(.32,.44,max(pane.x,pane.y));
          totalEmissiveRadiance+=litWindows(grid,mask,detail,61.);
        }
        // Light the red and white mast segments and observation galleries.
        if(localPoint.y>145. && c.r>c.g*4.)totalEmissiveRadiance+=nightLevel*vec3(.82,.025,.009);
        if(localPoint.y>145. && c.b<.12 && c.b>c.r*1.8)
          totalEmissiveRadiance+=nightLevel*vec3(.85,.46,.17);
      }
    `,
      )
  }
}

// The city plan has a rotated 115 m block grid. Cover only neutral asphalt
// between blocks, keeping parks, plazas, canals and harbours unlit.
export const streetShader = `
  vec2 metres=(vMapUv-.5)*vec2(5120.,-5120.);
  vec2 street=mat2(streetAxis.x,-streetAxis.y,streetAxis.y,streetAxis.x)*metres;
  vec2 edges=abs(fract(street/115.)-.5)*115.;
  vec2 bulbs=abs(fract(street*(3./115.))-.5)*(115./3.);
  float dist=min(length(vec2(edges.x,bulbs.y)),length(vec2(bulbs.x,edges.y)));
  float asphalt=1.-smoothstep(.009,.051,abs(diffuseColor.r-diffuseColor.g)+abs(diffuseColor.b-diffuseColor.g));
  float visibility=1.-smoothstep(1650.,2370.,length(metres));
  float cone=.14*exp(-dist*.085)+1.55*exp(-dist*.65);
  float aa=smoothstep(3.,16.,length(fwidth(street)));
  totalEmissiveRadiance+=nightLevel*visibility*asphalt*vec3(1.,.48,.13)*mix(cone,.105,aa);
`
