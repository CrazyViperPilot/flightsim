#include <color_fragment>
// A section has five bays. Work in metres along the wall and in local
// storeys above the foundation. The face and address seeds are constant.
float lengthM=abs(face.x)>.5?span.z:span.x;
float u=abs(face.x)>.5?block.z:block.x;
float parts=max(1.,floor(lengthM/19.+.5));
float address=u/lengthM*parts;
float top=span.y-block.y;
float height=span.y-10.;
float floors=max(2.,floor(height/3.55+.5));
vec2 grid=vec2(address*5.,(block.y-10.)*floors/height);
float footprint=max(fwidth(grid.x),fwidth(grid.y));
float detail=1.-smoothstep(.17,.95,footprint);
float fine=1.-smoothstep(.05,.29,footprint);
float pixel=length(fwidth(block.xz));
float roofDetail=1.-smoothstep(.4,2.,pixel);
float tilesVisible=1.-smoothstep(.09,.34,pixel);
float id=blockSeed+floor(address)*13.;
float style=lightSeed(vec2(id,3.));
float finish=lightSeed(vec2(id,8.));
if(face.y<.01){
  float office=max(terrace,step(.92,style));
  vec3 plaster=mix(vec3(.39,.335,.245),vec3(.88,.81,.68),finish);
  vec3 masonry=mix(vec3(.205,.062,.032),vec3(.46,.19,.108),finish);
  vec3 wall=style<brickShare?masonry:plaster;
  wall=mix(wall,mix(vec3(.09,.154,.205),vec3(.64,.673,.65),finish),office);
  float corner=abs(fract(address)-.5);
  float base=1.-smoothstep(.91,1.04,grid.y);
  float shop=base*step(.42,style);
  vec2 pos=fract(grid);
  vec2 cell=abs(pos-.5);
  float entry=base*(1.-step(.095,corner));
  float broad=max(office,shop);
  vec2 opening=vec2(mix(.187+.07*finish,.426,broad),.304+.058*broad);
  float edge=max(cell.x/opening.x,(cell.y-.21*entry*step(pos.y,.5))/opening.y);
  float glass=1.-smoothstep(.89,1.,edge);
  float trim=1.-smoothstep(1.03,1.16,edge);
  float mullion=1.-smoothstep(.008,.028,min(cell.x,abs(pos.y-.615)));
  float band=1.-smoothstep(.021,.065,abs(pos.y-.045));
  float sill=(1.-smoothstep(.008,.054,abs(pos.y+opening.y-.455)))*step(cell.x,opening.x+.08);
  float cornice=1.-smoothstep(.06,.19,abs(top-.39));
  float stripes=(1.-smoothstep(.02,.07,abs(grid.y-1.)))+.52*band*step(.46,finish);
  wall*=1.-.33*base-.29*smoothstep(.454,.496,corner)*detail;
  wall*=1.-.21*detail*(1.-smoothstep(.02,.13,pos.y))-.21*fine*step(.77,edge)*trim;
  wall+=vec3(.21,.194,.164)*(trim+cornice+stripes+sill)*detail;
  float blind=lightSeed(floor(grid)+vec2(id,12.));
  // Shallow lintel and jamb shadows, venetian blinds and reflected daylight.
  vec3 eye=normalize(vViewPosition)*mat3(viewMatrix);
  float sky=1.-smoothstep(.0,.56,eye.y+.12*(blind-.5));
  vec3 pane=mix(vec3(.021,.034,.045),vec3(.16,.233,.282),.41*blind+.59*sky);
  pane*=.52+.48*smoothstep(.0,.32,pos.y);
  pane*=1.-.57*smoothstep(.58,.98,edge)*fine;
  float shade=step(.73,blind)*smoothstep(.38+(blind-.73)*1.5,.44+(blind-.73)*1.5,pos.y);
  pane=mix(pane,vec3(.38,.337,.276),shade*(1.-broad));
  pane=mix(pane,vec3(.014,.028,.031),entry*.73);
  pane+=mix(vec3(.29,.26,.23),vec3(.055),office)*mullion*fine;
  vec3 facade=mix(wall,pane,mix(.26+.33*office,glass,detail));
  float lintel=1.-smoothstep(.048,.092,abs(grid.y-.91));
  vec3 cloth=mix(vec3(.046,.16,.13),vec3(.39,.062,.032),step(.51,finish));
  facade=mix(facade,cloth,shop*lintel*detail);
  float foundation=.52+.48*smoothstep(0.,6.,block.y-10.);
  diffuseColor.rgb=facade*foundation*(.6+.4*smoothstep(.0,1.15,top));
  totalEmissiveRadiance+=(.66+finish*.88+office*.34)*litWindows(grid,glass*(1.-mullion*fine)*(1.-shade*.86),detail,id);
  totalEmissiveRadiance+=nightLevel*shop*glass*detail*vec3(.47,.27,.12);
}else{
  float ridge=abs(block.z-span.z*.5);
  vec2 edgeM=min(block.xz,span.xz-block.xz);
  float rim=min(edgeM.x,edgeM.y);
  float seam=min(fract(address),1.-fract(address))*span.x/parts;
  vec3 roof=diffuseColor.rgb*(.82+.31*finish);
  if(terrace>.5){
    float join=max(abs(fract(block.x/3.)-.5),abs(fract(block.z/6.)-.5));
    roof*=.98-.18*smoothstep(.46,.5,join)*roofDetail;
    roof*=1.-.41*(1.-smoothstep(.2,1.9,rim));
    roof+=vec3(.24)*(1.-smoothstep(.2,.48,rim))*roofDetail;
  }else{
    float tiles=cos(block.x*18.)*.108+cos(ridge*16.)*.13;
    roof*=1.+tilesVisible*tiles-.37*roofDetail*(1.-smoothstep(.11,.29,seam));
    roof*=.58+.42*smoothstep(.0,1.5,rim);
    roof+=vec3(.083)*(1.-smoothstep(.09,.34,ridge))*roofDetail;
    // Leave the hips and the line of chimneys clear.
    vec2 p=vec2((fract(address)-.5)*span.x/parts,ridge-span.z*.275);
    float solar=step(.64,finish)*step(.0,face.z);
    vec2 bounds=mix(abs(vec2(abs(p.x)-3.4,p.y))-vec2(.79,1.03),abs(p)-vec2(5.41,1.73),solar);
    float pane=(1.-smoothstep(-.06,.08,max(bounds.x,bounds.y)))*step(.19,style)*step(span.x*.119,edgeM.x);
    vec2 rail=abs(fract(p/vec2(1.35,1.72))-.5);
    float bars=smoothstep(.43,.5,max(rail.x,rail.y));
    vec3 glass=mix(vec3(.062,.103,.154),vec3(.022,.046,.09),solar);
    glass+=vec3(.13,.135,.146)*bars*roofDetail;
    roof=mix(roof,glass,pane*roofDetail);
  }
  diffuseColor.rgb=roof;
}
