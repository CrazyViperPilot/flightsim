// Project the sill and glare shield onto the recessed hardware. The separate
// grip meshes use coordinates relative to their pivots and sit below the sill.
float rise=-.185-enamelPoint.y;
vec2 deck=enamelPoint.xz+localLight.xz*rise/max(.04,localLight.y);
float sideShade=smoothstep(.486,.56,abs(deck.x));
float brow=(1.-smoothstep(-.69,-.61,deck.y))*(1.-smoothstep(.49,.6,abs(deck.x)));
float under=smoothstep(.0,.052,rise);
float blocked=max(sideShade,brow)*under*smoothstep(.01,.15,localLight.y);
float joint=under*exp(-16.*abs(enamelPoint.z+.665));
outgoingLight*=1.-blocked*.48-joint*.23;

vec3 reflected=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
float rim=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.);
vec3 skylight=vec3(.39,.58,.82)*smoothstep(-.06,.7,reflected.y);
skylight+=vec3(.76,.88,1.)*exp(-abs(reflected.y-.18)*13.);
float lightLevel=clamp(dot(ambientLightColor,vec3(.33))+.08,0.,1.);
#if NUM_HEMI_LIGHTS > 0
  lightLevel=clamp(hemisphereLights[0].skyColor.g*.64,0.,1.);
#endif

// The same physical scale across small switches and large panels. Round
// edges show through to primer, flat surfaces keep only the finest scratches.
vec3 bevel=abs(normalize(enamelNormal));
float rolled=1.-smoothstep(.82,.998,max(bevel.x,max(bevel.y,bevel.z)));
vec2 marks=enamelPoint.xy+vec2(.73,.67)*enamelPoint.z;
vec3 patina=texture2D(wearMap,marks/.128).rgb;
float chips=patina.g*(.09+rolled*1.6)+patina.r*(.28+rolled*.6);
float polished=rolled*(.055+.16*patina.b)+chips;
float exposed=lightLevel*(1.-.56*blocked-.23*joint);
outgoingLight+=exposed*(skylight*(.012+.071*metalnessFactor+.085*rim)*(.73+.38*patina.b)
    +vec3(.16,.18,.2)*polished);

// Falloff from the nearest rail lamp, the MFD rims and the central keypad.
// Keep the green spill independent of the warm flood circuit.
vec3 p=vec3(abs(enamelPoint.x),enamelPoint.yz);
vec3 rail=p-vec3(.498,-.298,clamp(p.z,-.427,.395));
float lamp=1./(1.+85.*dot(rail,rail));
float front=exp(-10.*abs(p.z+.645));
float lip=exp(-24.*abs(p.y+.21));
float flood=(.044+.83*lamp+front*(.095+.52*lip))*sources.w;
float albedo=.42+metalnessFactor+.68*diffuseColor.g+polished;
outgoingLight+=vec3(.121,.042,.011)*flood*albedo;
vec2 screen=abs(p.xy-vec2(.35,-.396))-vec2(.126,.129);
float mfd=enamelPoint.x<0.?sources.x:sources.y;
float spill=mfd*exp(-42.*length(max(screen,0.)));
spill+=.39*sources.z*exp(-21.*length(max(abs(p.xy-vec2(0.,-.333))-vec2(.11,.087),0.)));
outgoingLight+=front*albedo*spill*(1.38-.98*lightLevel)*vec3(.003,.042,.022);
if(caution>.5){
  vec3 delta=max(abs(enamelPoint-vec3(-.33,-.148,-.713))-vec3(.048,.016,.0),0.);
  outgoingLight+=vec3(.28,.054,.003)*exp(-64.*length(delta))*albedo;
}
