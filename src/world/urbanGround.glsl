// Centroids in projected metres and inverse city radius. Empty slots have
// zero radius. Do the distance tests only on mapped residential land.
uniform vec3 urbanAreas[4];
float urbanStrength(vec2 metres){
  float r2=1.;
  for(int i=0;i<4;i++){
    if(urbanAreas[i].z==0.)break;
    vec2 d=(metres-urbanAreas[i].xy)*urbanAreas[i].z;
    r2=min(r2,dot(d,d));
  }
  return smoothstep(.12,.52,1.-sqrt(r2));
}

// Mirror height.hash and the eight-bit park selection in urbanLots. The
// block index wraps at 512, including for negative world coordinates.
float blockTone(vec2 plan){
  uvec2 cell=uvec2(ivec2(floor(plan/125.))&511);
  uint n=(cell.x*1597334677u)^(cell.y*3812015801u);
  n=(n^(n>>16u))*0x45d9f3bu;
  return float(n^(n>>16u))*(1./4294967296.);
}

// The curved 125 m grid is also used to place the buildings. Every sixth
// street is a 17.6 m arterial. Blend the far rooftops into the courtyards
// as the actual facades recede, retaining the smaller green park islands.
vec3 urbanGround(vec2 plan,float pixel,float rangeM,float grain,float night,out float glow){
  float tone=blockTone(plan);
  float park=1.-step(19./255.,tone);
  vec2 sides=abs(fract(plan/125.+.5)-.5)*125.;
  float edge=min(sides.x,sides.y);
  vec2 arterial=abs(fract(plan/750.+.5)-.5)*750.;
  float major=1.-step(12.,min(arterial.x,arterial.y));
  float width=4.+4.8*major;
  float aa=clamp(pixel*.23,.3,5.);
  float road=1.-smoothstep(width-aa,width+aa,edge);
  vec3 yard=mix(vec3(.17,.158,.146),vec3(.32,.288,.246),tone);
  yard=mix(yard,vec3(.067,.119,.039),max(park,.7*step(.8,tone)));
  float rows=smoothstep(11.,18.,sides.y)*(1.-smoothstep(35.,44.,sides.y))*smoothstep(10.,17.,sides.x);
  vec3 tiles=mix(vec3(.105,.092,.091),vec3(.34,.211,.157),fract(tone*13.));
  yard=mix(yard,tiles,smoothstep(2200.,3450.,rangeM)*rows*(1.-park));
  #ifndef GROUND_LITE
    float walk=1.-smoothstep(width+2.,width+4.,edge);
    yard=mix(yard,vec3(.34,.327,.302),walk);
  #endif
  vec3 city=mix(yard,vec3(.074,.079,.086)*(1.-.27*major),road)*(1.+grain);
  #ifndef GROUND_LITE
    float median=1.-smoothstep(.2,.8,edge);
    city+=vec3(.29,.26,.21)*median*major*(1.-smoothstep(1.9,6.8,pixel));
  #endif
  glow=0.;
  if(night>.01){
    float along=abs(fract((plan.x+plan.y)/35.)-.5)*35.;
    float lamp=exp(-length(vec2(edge,along))*.17);
    glow=(mix(lamp,.06,smoothstep(3.,21.,pixel))+.061*road+.018*(1.-park))*(.86+.92*major);
  }
  return city;
}
