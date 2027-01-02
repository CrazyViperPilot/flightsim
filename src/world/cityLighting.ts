import * as T from 'three'
import { beltRadius } from './urbanPlan'

// Night intensity is shared by all cached districts, including ones loaded
// after a change of time of day. Grids use metres, never screen coordinates.
export type NightLevel = { value: number }
export const windowShader = `
uniform float nightLevel,cityTime;
float lightSeed(vec2 cell) {
  vec3 p=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
vec3 litWindows(vec2 grid, float mask, float detail, float seed) {
  if(nightLevel<=0.) return vec3(0.);
  vec2 id=floor(grid)+vec2(seed,0.);
  float occupied=lightSeed(id);
  // A minority of rooms change occupancy. Stagger the transition by room,
  // driven by simulation seconds so a replay restores the same windows.
  float clock=cityTime/39.+lightSeed(id+17.);
  float phase=floor(clock);
  float oldLamp=step(.58,lightSeed(id+phase));
  float newLamp=step(.58,lightSeed(id+phase+1.));
  float lamp=mix(step(.58,occupied),mix(oldLamp,newLamp,smoothstep(.954,1.,fract(clock))),
                 step(.77,lightSeed(id+12.)));

  vec3 bulb=mix(vec3(1.,.51,.19),vec3(.55,.78,1.),smoothstep(.72,.93,occupied));
  // Integrate small windows into a muted average at long range.
  vec3 panes=bulb*mask*lamp*(.54+.4*lightSeed(id.yx+23.));
  return nightLevel*mix(vec3(.096,.062,.032),panes,detail);
}
`

export function illuminateLandmark(
  material: T.MeshLambertMaterial,
  level: NightLevel,
  time: { value: number },
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.nightLevel = level
    shader.uniforms.cityTime = time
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
      vec3 c=diffuseColor.rgb;
      float vertical=1.-smoothstep(.15,.55,abs(n.y));
      float seed=floor(dot(localPoint.xz,n.xz)*.5);
      vec2 cell=fract(grid);
      float frame=smoothstep(.404,.49,max(abs(cell.x-.5),abs(cell.y-.5)));
      if(c.b>c.r*1.6 && c.b>.14 && vertical>.1){
        // Reflect the sky in blue glazing. Individual panels pick up
        // slightly different colours and low-angle specular highlights.
        vec3 eye=normalize(vViewPosition)*mat3(viewMatrix);
        float variation=lightSeed(floor(grid)+vec2(seed,7.));
        vec3 ray=reflect(-eye,normalize(n+vec3(0.,(variation-.5)*.064,0.)));
        float band=smoothstep(-.28,.22,ray.y+.09*sin(ray.x*7.+ray.z*2.));
        vec3 glass=mix(c*.21,vec3(.39,.61,.76),band);
        glass*=.65+.25*variation+.32*smoothstep(0.,120.,localPoint.y);
        float dusk=1.-smoothstep(.0,.48,abs(nightLevel-.48));
        glass=mix(glass,vec3(.9,.38,.16),dusk*band*.61);
        #if NUM_DIR_LIGHTS > 0
          vec3 light=directionalLights[0].direction*mat3(viewMatrix);
          float spec=pow(max(0.,dot(ray,light)),86.);
          totalEmissiveRadiance+=directionalLights[0].color*spec*.5;
        #endif
        diffuseColor.rgb=mix(glass,vec3(.28,.35,.37),frame*detail*.69);
        totalEmissiveRadiance+=litWindows(grid,1.-frame,detail,seed);
      }else if(c.r>.26 && c.g<.10 && c.b<.07 && vertical>.1){
        vec2 brick=grid*vec2(4.,9.);
        brick.x+=step(.5,fract(brick.y*.5))*.5;
        float brickDetail=1.-smoothstep(.4,1.3,length(fwidth(grid*vec2(4.,9.))));
        float grout=max(step(.94,fract(brick.x)),step(.86,fract(brick.y)));
        diffuseColor.rgb*=.87+brickDetail*(.27*lightSeed(floor(brick))+.46*grout);
      }
      if(nightLevel>0.){
        float uplight=.12+.19*abs(n.z*.85+n.x*.52);
        float wash=pow(.5+.5*cos(grid.x*1.41),5.)*exp(-abs(localPoint.y-7.)*.063);
        totalEmissiveRadiance+=nightLevel*(uplight+.85*wash)*c*vec3(1.,.72,.44);
        if(c.r>.95 && c.g>.56 && c.g<.82 && c.b<.29)
          totalEmissiveRadiance+=nightLevel*vec3(2.,1.22,.44);
        if(localPoint.y>145. && c.r>c.g*4.){
          float pulse=smoothstep(.78,.97,cos(cityTime*3.14));
          totalEmissiveRadiance+=nightLevel*vec3(.75,.025,.009)*(.16+1.76*pulse);
        }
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
  float radius=length(metres);
  float visibility=1.-smoothstep(2220.,2340.,radius);
  float land=visibility*(1.-water);
  float pavement=land*asphalt;
  float nearEdge=min(edges.x,edges.y);
  float along=max(edges.x,edges.y);
  float pixel=length(fwidth(street));
  vec2 avenues=abs(fract((street-57.5)/690.+.5)-.5)*690.;
  float major=1.-smoothstep(8.,11.,min(avenues.x,avenues.y));
  float width=clamp(pixel*.4,.04,.94);
  float kerb=smoothstep(4.1-width,4.1+width,nearEdge-2.6*major);
  float walk=kerb*(1.-smoothstep(6.6,7.5,nearEdge));
  float lane=1.-smoothstep(.085-width,.135+width,nearEdge);
  float stripe=step(.49,fract(along/8.))*smoothstep(10.3,11.5,along);
  float paint=lane*stripe*min(1.,.165/width)*(1.-smoothstep(.65,2.,pixel));
  float road=1.-kerb;
  diffuseColor.rgb*=1.+pavement*(.42*walk-(.39+.22*major)*road);
  diffuseColor.rgb+=vec3(.52,.51,.46)*paint*pavement;
  // Local material grain uses the same fixed map projection as the rivers.
  // Paint is depth-filtered so crossings merge smoothly on climb-out.
  vec2 grit=texture2D(natureMap,metres/61.).rg-.5;
  float mottling=texture2D(natureMap,street/248.).g-.5;
  float close=1.-smoothstep(.76,3.8,pixel);
  float green=smoothstep(.002,.032,diffuseColor.g-diffuseColor.r);
  float verge=1.-smoothstep(.052,.13,abs(nearEdge-4.02));
  float slabs=max(abs(fract(along*.82)-.5),abs(fract(nearEdge*1.14)-.5));
  float joint=smoothstep(.437,.497,slabs)*(1.-smoothstep(.15,.55,pixel));
  float gutter=1.-smoothstep(.08,.38,abs(nearEdge-3.77));
  float wear=smoothstep(.03,.24,abs(abs(nearEdge-2.)-.87));
  float crossing=1.-smoothstep(1.38-width,1.48+width,abs(along-7.5));
  float zebra=.5+.5*cos(nearEdge*6.283)*(1.-smoothstep(.18,.83,pixel));
  float stopLine=(1.-smoothstep(.11-width,.14+width,abs(along-10.4)))*min(1.,.19/width);
  // The axis points along each street. In right-hand traffic only the
  // approaching half of each carriageway has a stop bar.
  vec2 junction=(fract(street/115.)-.5)*115.;
  vec2 laneUV=edges.x>edges.y?junction:vec2(junction.y,-junction.x);
  float approaching=step(laneUV.x*laneUV.y,0.);
  float crossroad=(crossing*zebra+stopLine*approaching)*road;
  vec2 arrow=vec2(along-20.,abs(nearEdge-2.));
  float shaft=1.-smoothstep(.085-width,.1+width,arrow.y);
  float tip=1.-smoothstep(.54-width,.58+width,arrow.y-.38*(arrow.x+1.6));
  float straight=max(shaft,tip*step(arrow.x,-1.6))*(1.-smoothstep(2.64-width,2.7+width,abs(arrow.x)));
  crossroad+=straight*approaching*min(1.,.2/width)*(1.-smoothstep(.28,1.3,pixel));
  diffuseColor.rgb*=1.+land*(.86*grit.y+.55*mottling+.46*grit.x)
                    +land*green*(.53*mottling+.084*cos(street.x*1.12)*close);
  diffuseColor.rgb*=1.+pavement*close*(.16*road*(wear-.7)-.38*gutter-.36*joint*walk+.23*verge);
  diffuseColor.rgb+=vec3(.44,.443,.39)*pavement*crossroad*close;
  // Rain-darkened asphalt, patchy sky reflection and elongated pools of
  // sodium light along the road. Keep the waterways on their own shader.
  float wetStreet=wetness*pavement*road;
  vec3 eyeStreet=normalize(vViewPosition)*mat3(viewMatrix);
  float grazing=pow(1.-clamp(eyeStreet.y,0.,1.),3.);
  float wetPatch=smoothstep(-.17,.23,.7*mottling+grit.y*.51+gutter*.17);
  diffuseColor.rgb*=1.-wetStreet*.47;
  float daylight=1.-smoothstep(.36,1.,nightLevel);
  vec3 skyStreet=mix(vec3(.39,.5,.61),vec3(.88,.39,.19),smoothstep(.0,.48,nightLevel));
  totalEmissiveRadiance+=skyStreet*wetStreet*daylight*(.029+grazing*.66)*(.19+.81*wetPatch);
  float lampDist=edges.x>edges.y?bulbs.x:bulbs.y;
  float streak=exp(-lampDist*.26-nearEdge*.51)*wetStreet*nightLevel;
  totalEmissiveRadiance+=vec3(.83,.38,.07)*streak*(.18+wetPatch+grazing);
  float cone=.14*exp(-dist*.085)+1.55*exp(-dist*.65);
  float aa=smoothstep(3.,16.,pixel);
  float lamps=mix(asphalt*cone,.008+.17*road*asphalt,aa);
  totalEmissiveRadiance+=nightLevel*land*vec3(1.,.48,.13)*(1.+major*1.65)*lamps;
  // Collect streets from the rotated centre and the outer curved grid.
  // Only asphalt in the hand-painted plan can carry the ring road.
  if(abs(radius-${beltRadius}.)<40.){
    float offset=radius-${beltRadius}.-15.*cos(metres.x*.003)*cos(metres.y*.002);
    float belt=(1.-smoothstep(8.-width,9.+width,abs(offset)))*asphalt*(1.-water);
    float median=(1.-smoothstep(.75,1.52,abs(offset)))*(1.-road);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.067,.07,.073),vec3(.16,.18,.09),median),belt);
    diffuseColor.a=max(diffuseColor.a,.92*belt*opacity);
    totalEmissiveRadiance+=nightLevel*belt*vec3(.135,.064,.021);
  }
`
