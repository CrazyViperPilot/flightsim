#include <color_fragment>
// Ground of the training valley. World metres, x east, y (here m.y) south.
// Every layer reads the same seamless structure at its own scale, the mipmaps
// calm it with distance. Layout of fields and river: valleyPlan.ts.
vec2 groundXZ=vMapUv*860.;
vec2 m=groundXZ;
vec2 mx=dFdx(m),my=dFdy(m);
float pixelM=max(length(mx),length(my));
float rangeXZ=length(vViewPosition);

// Light and cover follow the baked relief, finer than the triangles. Beyond
// its border the normals of the mesh take over.
vec2 reliefUV=(m-reliefArea.xy)/reliefArea.zw;
vec2 rim=smoothstep(vec2(0.),vec2(.05),reliefUV)*smoothstep(vec2(0.),vec2(.05),1.-reliefUV);
float mapped=rim.x*rim.y;
vec4 relief=texture2D(reliefMap,reliefUV);
vec3 coarse=normalize(vNormal*mat3(viewMatrix));
vec2 tiltXZ=(relief.xy*255.-128.)/127.;
vec3 fine=vec3(tiltXZ.x,sqrt(max(.02,1.-dot(tiltXZ,tiltXZ))),tiltXZ.y);
vec3 ground=normalize(mix(coarse,fine,mapped));
float crest=mix(0.,(relief.a*255.-128.)/127.,mapped);
float steep=1.-ground.y;

const mat2 turn=mat2(.8,.6,-.6,.8);
vec4 wide=texture2D(natureMap,m/2900.);
vec4 area=texture2D(natureMap,turn*m/640.);
vec4 mid=texture2D(natureMap,turn*m/131.);
// The finest layer is gone in the mipmaps beyond this range.
vec4 tuft=vec4(.5);
if(rangeXZ<6000.) tuft=texture2D(natureMap,m/23.);
// Steep slopes take the fine layers from the side, seen from above they smear.
vec3 weight=ground*ground;
float across=weight.x/max(.0001,weight.x+weight.z);
float tilt=smoothstep(.09,.24,steep)*smoothstep(34.,60.,groundHeight);
if(rich>.5&&tilt>0.&&rangeXZ<7000.){
  mid=mix(mid,mix(texture2D(natureMap,vec2(m.x,groundHeight)/131.),texture2D(natureMap,vec2(m.y,groundHeight)/131.),across),tilt);
  tuft=mix(tuft,mix(texture2D(natureMap,vec2(m.x,groundHeight)/23.),texture2D(natureMap,vec2(m.y,groundHeight)/23.),across),tilt);
}else tuft=mix(tuft,vec4(.5),tilt);
float broad=wide.g-.5, patchy=area.g-.5, speck=mid.r-.5, blade=tuft.r-.5;
float h=groundHeight;

// Grass: lush in hollows, paler on crests and higher up.
float vigour=clamp(.47+1.1*broad+.7*patchy+.5*speck-.35*crest,0.,1.);
vec3 grass=mix(vec3(.07,.155,.042),vec3(.285,.335,.108),vigour);
float upland=smoothstep(420.,1150.,h+patchy*420.);
grass=mix(grass,vec3(.235,.235,.1)*(.75+.6*vigour),upland*.72);
grass*=1.+.62*speck+.95*blade+.4*patchy;
vec3 surface=grass;

// Woods. The crowns of the map continue the trees standing in it.
float woods=mapped*relief.b+.42*(area.r-.5)+.24*speck;
float forest=smoothstep(.36,.54,woods)*smoothstep(.02,.12,mapped*relief.b);
float wet=0.;
// Soil and roots hold under the woods, the cliffs between them stay bare.
float rooted=smoothstep(.1,.42,woods)*mapped;

if(h<48.&&abs(m.x)<2600.){
  float level=1.-smoothstep(30.,46.,h+patchy*16.);
  float seed,edge,kind; vec2 furrows;
  if(level>0.&&plan(m,seed,edge,kind,furrows)){
    float lot=fract(seed*13.7);
    vec3 crop=seed<.2?mix(vec3(.115,.069,.042),vec3(.235,.145,.085),lot)
      :seed<.5?mix(vec3(.37,.268,.098),vec3(.52,.4,.19),lot)
      :seed<.78?mix(vec3(.118,.196,.047),vec3(.25,.3,.085),lot)
      :grass*mix(vec3(.88,1.,.84),vec3(1.16,1.06,.9),lot);
    float tilled=1.-step(.78,seed);
    // Furrows, sowing rows and wheel tracks fade before they could flicker.
    float print=pixelM;
    float rows=sin(furrows.x*3.9+speck*2.)*(1.-smoothstep(.25,.8,print));
    float swath=sin(furrows.x*.52+patchy*3.)*(1.-smoothstep(1.8,6.5,print));
    float wheel=abs(fract(furrows.x/21.)-.5)*21.;
    float ruts=1.-smoothstep(.25+print*.5,.6+print,abs(wheel-1.));
    ruts*=min(1.,.7/max(print,.01));
    float streak=textureGrad(natureMap,furrows/vec2(38.,310.),mx/38.,my/38.).g-.5;
    vec3 tilledCrop=crop*(1.+.8*speck+.75*blade+.55*patchy+.62*streak);
    tilledCrop*=1.+.1*rows+.085*swath-.28*ruts*step(.2,seed);
    crop=mix(crop*(1.+.35*speck),tilledCrop,tilled);
    // Unmown headland, then hedge, track or a plain verge along the boundary.
    float ragged=edge+1.9*(mid.g-.5)+1.3*speck;
    float border=1.-smoothstep(1.7,3.6+pixelM,ragged);
    vec3 verge=grass*vec3(1.05,1.02,.82)*(1.+.5*blade);
    crop=mix(crop,verge,border*max(tilled,.35));
    if(kind<.5){
      float hedge=1.-smoothstep(1.6,3.2+.6*pixelM,ragged);
      crop=mix(crop,vec3(.032,.066,.021)*(1.+1.5*speck+blade),hedge*.9);
    }else if(kind<1.5){
      float lane=1.-smoothstep(1.35,1.75+.6*pixelM,edge);
      float crown=(1.-smoothstep(.22,.5+pixelM*.3,edge))*(1.-smoothstep(.3,1.4,pixelM));
      vec3 gravel=vec3(.34,.295,.215)*(1.+.8*speck+.7*blade);
      crop=mix(crop,mix(gravel,verge,crown*.8),lane*min(1.,2.6/max(1.,pixelM)));
    }
    surface=mix(surface,crop,level);
  }
  // River, its banks and the road beside it. Distances across the course.
  float axis=riverAt(m.y);
  if(m.y<-2100.&&m.y>-14600.&&abs(m.x-axis)<250.){
    float course=(riverAt(m.y+4.)-riverAt(m.y-4.))/8.;
    float stretch=1./sqrt(1.+course*course);
    float off=(m.x-axis)*stretch, d=abs(off), halfM=riverHalf(m.y);
    float bankM=d-halfM+2.2*speck+5.*patchy;
    // The stream runs deep in the outer bend, gravel bars lie in the inner one.
    float bend=(riverAt(m.y+60.)+riverAt(m.y-60.)-2.*axis)/42.;
    float bar=7.+8.*smoothstep(-.1,.35,-bend*sign(off)*.5+patchy)*smoothstep(0.,8.,halfM);
    float shore=(1.-smoothstep(bar,bar+5.,bankM))*smoothstep(0.,6.,halfM);
    vec3 pebbles=mix(vec3(.25,.235,.205),vec3(.47,.445,.385),clamp(.5+1.5*blade+speck,0.,1.));
    // Reeds and tall grass reach into the gravel in tongues.
    vec3 reeds=mix(vec3(.088,.142,.04),vec3(.25,.235,.088),clamp(.5+patchy+blade,0.,1.));
    float tall=(1.-smoothstep(bar+4.,bar+22.,bankM))*smoothstep(0.,6.,halfM);
    surface=mix(surface,reeds*(1.+.8*blade),tall*.75);
    surface=mix(surface,pebbles,shore*(1.-.55*smoothstep(.08,.3,patchy+speck)));
    wet=smoothstep(.6,-.6-.5*pixelM,d-halfM+1.1*speck)*smoothstep(1.,6.,halfM);
    surface*=1.-.42*shore*(1.-wet)*(1.-smoothstep(0.,2.6,d-halfM));
    if(wet>0.){
      float deep=smoothstep(0.,.62,1.-d/max(halfM,1.)+.12*bend*sign(off));
      surface=mix(surface,mix(vec3(.17,.225,.165),vec3(.018,.068,.07),deep),wet);
    }
    float lane=abs(m.x-axis-162.)*stretch;
    float tar=1.-smoothstep(3.3,3.6+.6*pixelM,lane);
    surface=mix(surface,vec3(.34,.31,.25)*(1.+blade),(1.-smoothstep(4.2,5.4+pixelM,lane+speck))*.8);
    surface=mix(surface,vec3(.1,.102,.106)*(1.+.4*blade+.5*speck),tar);
    float dash=(1.-smoothstep(.07,.1+.5*pixelM,lane))*step(.5,fract(m.y/9.));
    surface=mix(surface,vec3(.62),dash*tar*min(1.,.16/max(.08,pixelM)));
    forest*=smoothstep(150.,190.,abs(m.x-axis))*(1.-tar);
  }
  // Road over the bridge, hidden below the deck.
  float ramp=abs(m.y+5500.);
  float along=abs(m.x-bridgeX);
  surface=mix(surface,vec3(.1,.102,.106)*(1.+.5*speck),
    (1.-smoothstep(6.6,7.1+.5*pixelM,ramp))*(1.-smoothstep(226.,230.,along))*(1.-wet));
  // Worn ground of the shooting range, kept short around the targets.
  vec2 yard=smoothstep(vec2(112.,128.),vec2(88.,104.),abs(m-vec2(-215.,-3320.))+14.*patchy+6.*speck);
  float worn=yard.x*yard.y;
  surface=mix(surface,mix(vec3(.31,.268,.165),vec3(.25,.262,.105),smoothstep(-.18,.16,patchy+speck))
    *(1.+.6*blade+.5*speck),worn*.85);
}

// Painted roads, mown strips and gardens of airfield and village.
vec2 fieldUV=(m-vec2(-640.,-1664.))/vec2(1024.,3200.);
if(all(lessThan(abs(fieldUV-.5),vec2(.5)))){
  vec4 paint=textureGrad(airfieldMap,fieldUV,mx/vec2(1024.,3200.),my/vec2(1024.,3200.));
  vec2 block=(m+vec2(608.,944.))/vec2(256.,2304.);
  if(all(lessThan(abs(block-.5),vec2(.5)))){
    vec4 detail=textureGrad(streets,block,mx/vec2(256.,2304.),my/vec2(256.,2304.));
    paint=mix(paint,vec4(detail.rgb,1.),detail.a);
  }
  surface=mix(surface,paint.rgb*(1.+.35*speck+.4*blade),paint.a);
}

// Slopes. Loose stones gather below the cliffs, rock breaks through where it
// is too steep for them, and each layer meets the next along its own structure.
// Gentle slopes in the lower valley never show any of it.
if(h>34.&&(steep>.05||h>900.)&&(rooted<.97||h>900.)){
  // Beds dip a little, so their lines do not follow the contours.
  float dip=h+.42*m.x-.34*m.y;
  vec4 farRock=rockAt(vec2(m.x,dip)/vec2(690.,360.),vec2(m.y,dip)/vec2(690.,360.),across);
  vec4 nearRock=vec4(0.);
  float nearEnd=mix(3200.,9000.,rich);
  if(rangeXZ<nearEnd)
    nearRock=rockAt(vec2(m.x,dip)/vec2(118.,71.),vec2(m.y,dip)/vec2(118.,71.),across)*(1.-smoothstep(.72*nearEnd,nearEnd,rangeXZ));
  float far=farRock.w, near=nearRock.w, grit=0.;
  vec3 lean=farRock.xyz*vec3(.045,.085,.045)+nearRock.xyz*vec3(.06,.1,.06);
  if(rich>.5&&rangeXZ<1700.){
    vec4 fineRock=rockAt(vec2(m.x,h)/vec2(19.,14.),vec2(m.y,h)/vec2(19.,14.),across);
    float closeBy=1.-smoothstep(900.,1700.,rangeXZ);
    grit=fineRock.w*closeBy;
    lean+=fineRock.xyz*.055*closeBy;
  }
  float ragged=.62*far+.5*near+.22*patchy;
  float bare=smoothstep(.21,.34,steep+.3*ragged+.09*crest+.1*smoothstep(900.,1500.,h));
  float stones=smoothstep(.125,.22,steep+.2*ragged-.1*crest+.17*smoothstep(620.,1350.,h))*(1.-bare);
  bare*=1.-rooted;
  stones*=1.-rooted;
  float chips=mix(texture2D(natureMap,turn*m/47.).r-.5,.7*blade+.7*speck,tilt);
  vec3 scree=mix(vec3(.2,.188,.165),vec3(.42,.4,.36),clamp(.5+1.2*chips+.8*blade+.5*near,0.,1.));
  // Grass holds on in streaks between the stones.
  float cover=smoothstep(-.12,.16,patchy+.8*speck+.3*ragged+.35*(.5-smoothstep(700.,1300.,h)));
  scree=mix(scree,grass*.92,cover*.62);
  surface=mix(surface,scree,stones*smoothstep(34.,70.,h));
  float shade=.47+1.1*far+1.05*near+.9*grit+.5*crest;
  vec3 rock=mix(vec3(.064,.066,.072),vec3(.43,.41,.372),clamp(shade,0.,1.));
  rock*=mix(vec3(1.06,1.,.92),vec3(.93,.985,1.05),smoothstep(-.2,.2,broad+.5*patchy));
  // Lichen and turf on the ledges, dark seams where water runs down.
  float ledge=smoothstep(.0,.2,.6*ground.y-.5+.5*near+.5*far+.5*patchy)*(1.-smoothstep(1050.,1500.,h));
  rock=mix(rock,grass*vec3(.72,.78,.72),ledge*.7);
  rock*=1.-.55*smoothstep(.1,.34,-near-.45*far);
  surface=mix(surface,rock,bare*smoothstep(34.,90.,h));
  forest*=1.-bare;
  // Snow fills ledges and hollows first and slides off the steep faces.
  float lie=h+470.*patchy+360.*far+250.*near-250.*crest-950.*max(0.,steep-.3)-170.*ground.z;
  float snow=smoothstep(1500.,1690.,lie)*(1.-smoothstep(.5,.66,steep-.3*near));
  surface=mix(surface,vec3(.79,.845,.92)*(1.+.14*near+.1*speck),snow);
  // Slabs and ledges catch the light, calmed by the mipmaps in the distance.
  lean*=max(bare,.35*stones)*(1.-snow*.7);
  ground=normalize(ground-(lean-dot(lean,ground)*ground));
}
if(forest>0.){
  // Sunny and shaded side of each crown, taken from the slope of the picture.
  vec2 crownUV=turn*m/470.;
  vec2 toSun=vec2(-.0042,-.0034);
  #if NUM_DIR_LIGHTS > 0
    vec3 sunAt=directionalLights[0].direction*mat3(viewMatrix);
    toSun=turn*normalize(sunAt.xz+1e-4)*.0052;
  #endif
  float crown=texture2D(natureMap,crownUV).b;
  float behind=.5;
  if(rich>.5) behind=texture2D(natureMap,crownUV+toSun).b;
  float leafy=smoothstep(.44,.62,.5+broad*.9+patchy*1.1);
  vec3 leaves=mix(mix(vec3(.02,.058,.033),vec3(.042,.104,.05),crown),
                  mix(vec3(.04,.088,.022),vec3(.1,.168,.046),crown),leafy);
  leaves*=clamp(1.+1.5*(crown-behind)+.55*patchy+.5*speck,.3,1.9);
  // Under the standing trees lies shaded ground with moss and brushwood.
  float under=1.-smoothstep(220.,900.,rangeXZ);
  leaves=mix(leaves,mix(vec3(.03,.05,.019),vec3(.082,.092,.035),.5+blade+speck),under*.8);
  surface=mix(surface,leaves,forest);
}
// Beach of the east coast.
surface=mix(surface,vec3(.5,.4,.235)*(1.+.5*speck+.5*blade),1.-smoothstep(4.,11.,h+5.*speck));
// Hollows receive less of the sky.
surface*=1.+clamp(crest,-.9,.5)*.42*(1.-wet);
diffuseColor.rgb=surface;

// Calm water: two layers of small ripples drift with the current. They only
// tilt the reflection, the colour of the river stays even.
vec2 ripple=vec2(0.);
if(wet>0.){
  vec2 stream=vec2(m.x-riverAt(m.y),m.y);
  // Faster in the middle, in two phases so the pattern never tears.
  float speed=2.1*(1.-.6*smoothstep(.3,1.,abs(stream.x)/max(1.,riverHalf(m.y))));
  for(int i=0;i<2;i++){
    float phase=fract(flowTime/9.+.5*float(i));
    vec2 at=(stream-vec2(0.,speed*(phase-.5)*9.+float(i)*37.))/vec2(17.,34.);
    float share=1.-abs(2.*phase-1.);
    vec2 gx=mx/vec2(17.,34.),gy=my/vec2(17.,34.);
    float a=textureGrad(natureMap,at,gx,gy).g;
    ripple+=share*vec2(textureGrad(natureMap,at+vec2(.012,0.),gx,gy).g-a,
                       textureGrad(natureMap,at+vec2(0.,.012),gx,gy).g-a);
  }
  ripple*=1.-smoothstep(300.,2200.,rangeXZ);
  ground=normalize(mix(ground,vec3(-ripple.x*1.3,1.,-ripple.y*1.3),wet));
}
