#include <color_fragment>
// In metres relative to the unscaled building. Filter fine seams and
// window divisions as their projected width falls below a pixel.
float footprintM=length(fwidth(facade));
float closeUp=1.-smoothstep(.07,.55,footprintM);
float detail=1.-smoothstep(.58,3.8,footprintM);
float style=lightSeed(vec2(seed,7.));
float variant=lightSeed(vec2(seed,17.));
float endWall=step(.8,abs(localFace.x));
float u=mix(facade.x,facade.z,endWall);
float floorM=facade.y;
vec2 grid=vec2(u/3.6+.5,floorM/3.5);
if(urban.x>0.){
  float section=floor(u/17.);
  float finish=lightSeed(vec2(seed,section));
  if(roof>.5){
    float strips=step(.84,fract(facade.z/8.))*urban.y;
    diffuseColor.rgb*=.78+.36*finish+.29*strips*detail;
  }else{
    vec2 cell=abs(fract(grid)-.5);
    float pane=1.-smoothstep(.21,.26,max(cell.x*(1.-.4*urban.y),cell.y));
    vec3 surface=mix(vec3(.64,.568,.48),vec3(.34,.122,.069),urban.z);
    surface=mix(surface,vec3(.34,.4,.43),urban.y*.66)*(.65+.55*finish);
    vec3 glass=vec3(.053,.102,.136);
    diffuseColor.rgb=mix(surface,glass,mix(.24+.14*urban.y,pane,detail));
    diffuseColor.rgb*=.5+.5*smoothstep(0.,5.,floorM);
    totalEmissiveRadiance+=litWindows(grid,pane,detail,seed);
  }
}else if(wall>.5){
  // Separate plaster, brick and stone finishes. A darker foundation
  // anchors the walls. The overhanging eave shades the upper storey.
  vec3 plaster=mix(vec3(.47,.442,.361),vec3(.93,.85,.67),variant);
  vec3 brick=mix(vec3(.218,.069,.036),vec3(.46,.196,.082),variant);
  float course=floorM*10.;
  vec2 bonds=vec2(u*4.+.5*mod(floor(course),2.),course);
  float mortar=step(.87,max(fract(bonds.x),fract(bonds.y)));
  brick*=1.+closeUp*(.28*mortar+.24*(lightSeed(floor(bonds))-.5));
  vec3 wallTint=style<.32?brick:style>.91?vec3(.38,.424,.419):plaster;
  float edge=abs(u);
  float shade=1.-.53*(1.-smoothstep(-.4,1.9,floorM));
  float eave=7.+endWall*max(0.,4.9-.734*edge);
  shade*=1.-.46*smoothstep(eave-1.14,eave-.07,floorM)*(1.-step(12.,floorM));
  shade*=1.-.42*(1.-smoothstep(.24,.48,floorM));
  vec2 cell=abs(fract(grid)-.5);
  float span=max(cell.x,cell.y*.92);
  float windowBay=step(.6,floorM)*(1.-step(7.,floorM))*(1.-step(mix(8.45,5.25,endWall),edge));
  // The door has its own mesh on the +Z side.
  if(localFace.z>.8 && floorM<3.5 && edge<1.78)windowBay=0.;
  float pane=(1.-smoothstep(.19,.235,span))*windowBay;
  float frame=(1.-smoothstep(.24,.29,span))*windowBay;
  float bar=1.-smoothstep(.009,.028,min(cell.x,abs(fract(grid.y)-.61)));
  float ledge=(1.-smoothstep(.015,.05,abs(fract(grid.y)-.21)))*step(cell.x,.31)*windowBay;
  float shutter=step(.27,cell.x)*step(cell.x,.414)*step(cell.y,.259)*windowBay*step(.61,variant);
  vec3 trim=style>.73?vec3(.075,.099,.098):vec3(.84,.80,.69);
  wallTint=mix(wallTint,vec3(.045,.109,.082),shutter*detail);
  wallTint=mix(wallTint,trim,detail*max(frame,ledge));
  float blind=lightSeed(floor(grid)+vec2(seed,32.));
  vec3 glass=mix(vec3(.026,.043,.063),vec3(.142,.208,.261),blind);
  glass*=.5+.54*smoothstep(.22,.62,fract(grid.y));
  glass=mix(glass,trim,bar*closeUp);
  diffuseColor.rgb=mix(wallTint,glass,mix(.16,pane,detail))*shade;
  totalEmissiveRadiance+=litWindows(grid,pane*(1.-bar*closeUp),detail,seed);
}else if(roof>.5){
  float across=abs(facade.z);
  vec2 tiles=vec2(facade.x*3.6,across*4.);
  float wear=lightSeed(floor(tiles));
  float rowShadow=.12*cos(tiles.y*6.283)+.098*sin(tiles.x*6.283);
  vec3 tile=diffuseColor.rgb*(.82+.24*style);
  tile*=1.+closeUp*(rowShadow+.29*(wear-.5));
  tile*=.76+.24*smoothstep(.0,1.1,6.8-across);
  float edge=max(across-6.57,abs(facade.x)-9.45);
  tile*=1.-.55*detail*smoothstep(-.12,.06,edge);
  tile*=1.+.29*(1.-smoothstep(.09,.26,across))*detail;
  // Glazed collectors favour the southerly pitch. Keep the chimney clear.
  vec2 panel=vec2(facade.x-1.45,across-3.5);
  vec2 border=abs(panel)-vec2(4.05,1.58);
  float outline=max(border.x,border.y);
  float solar=step(.67,style)*step(.0,southFacing);
  float window=max(abs(abs(facade.x)-2.54)-.73,abs(across-3.37)-.79);
  if(variant<.31 || (variant<.64 && facade.x<0.))window=10.;
  float inset=mix(window,outline,solar);
  float unit=1.-smoothstep(-.06,.08,inset);
  vec2 rails=abs(fract(panel/vec2(1.34,1.58))-.5);
  float frame=mix(smoothstep(-.22,-.13,inset),smoothstep(.45,.495,max(rails.x,rails.y)),solar);
  vec3 glass=mix(vec3(.061,.108,.13),vec3(.024,.043,.079),solar);
  glass+=vec3(.13,.162,.188)*frame*(.24+.76*closeUp);
  diffuseColor.rgb=mix(tile,glass,unit*detail);
}
