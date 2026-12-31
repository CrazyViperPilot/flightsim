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
float lightLevel=clamp(dot(ambientLightColor,vec3(.33))+.08,0.,1.);
#if NUM_HEMI_LIGHTS > 0
  lightLevel=clamp(hemisphereLights[0].skyColor.g*.64,0.,1.);
#endif

// The MFD keys stand proud of their rims. The inboard shelf lips take
// more wear than the cable channels. Both grips have their own local origin.
vec3 p=vec3(abs(enamelPoint.x),enamelPoint.yz);
vec2 frame=abs(p.xy-vec2(.35,-.396));
float keys=(1.-smoothstep(.012,.036,abs(max(frame.x,frame.y)-.155)))
          *(1.-smoothstep(.009,.025,abs(p.z+.641)));
float shelf=(1.-smoothstep(.014,.045,abs(p.x-.396)))
           *(1.-smoothstep(.012,.036,abs(p.y+.475)))
           *smoothstep(-.45,-.37,p.z);
float grip=(1.-smoothstep(.075,.105,max(p.x,abs(p.z))))*smoothstep(.0,.06,p.y);
float contact=max(keys,max(shelf,grip));

// A single filtered 128 mm tile stays attached to the part as it moves.
// Keep scoring faint on flats, letting isolated chips break through at edges.
vec3 bevel=abs(normalize(enamelNormal));
float rolled=1.-smoothstep(.82,.998,max(bevel.x,max(bevel.y,bevel.z)));
vec2 marks=enamelPoint.xy+vec2(.73,.67)*enamelPoint.z;
vec3 patina=texture2D(wearMap,marks/.128).rgb;
float edge=rolled*(.17+.83*contact);
float chips=patina.g*(.012+edge*1.35)+patina.r*(.026+edge*.35);
float polished=edge*(.075+.16*patina.b)+chips;
float bare=smoothstep(.2,.55,metalnessFactor);
float sheen=mix(clamp(polished*2.,0.,1.),1.,bare);

// Matte paint scatters a broad sky reflection. Exposed metal catches
// a tighter horizon highlight that strengthens at grazing incidence.
float horizon=abs(reflected.y-.18);
vec3 sky=vec3(.39,.58,.82)*smoothstep(-.18,.74,reflected.y);
sky+=vec3(.76,.88,1.)*exp(-horizon*mix(4.,15.,sheen));
float specular=mix(.005+.025*rim,.049+.12*rim,sheen);
float exposed=lightLevel*(1.-.56*blocked-.23*joint);
outgoingLight+=exposed*(sky*specular*(.88+.24*patina.b)
    +vec3(.16,.18,.2)*polished*(1.-.75*bare));

// Falloff from the nearest rail lamp, the MFD rims and the central keypad.
// Keep the green spill independent of the warm flood circuit.
vec3 rail=p-vec3(.498,-.298,clamp(p.z,-.427,.395));
float lamp=1./(1.+85.*dot(rail,rail));
float front=exp(-10.*abs(p.z+.645));
float lip=exp(-24.*abs(p.y+.21));
float flood=(.044+.83*lamp+front*(.095+.52*lip))*sources.w;
float albedo=.42+metalnessFactor+.68*diffuseColor.g+polished;
outgoingLight+=vec3(.121,.042,.011)*flood*albedo;
vec2 screen=frame-vec2(.126,.129);
float mfd=enamelPoint.x<0.?sources.x:sources.y;
float spill=mfd*exp(-42.*length(max(screen,0.)));
spill+=.39*sources.z*exp(-21.*length(max(abs(p.xy-vec2(0.,-.333))-vec2(.11,.087),0.)));
outgoingLight+=front*albedo*spill*(1.38-.98*lightLevel)*vec3(.003,.042,.022);
if(caution>.5){
  vec3 delta=max(abs(enamelPoint-vec3(-.33,-.148,-.713))-vec3(.048,.016,.0),0.);
  outgoingLight+=vec3(.28,.054,.003)*exp(-64.*length(delta))*albedo;
}
