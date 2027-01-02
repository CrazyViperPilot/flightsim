#include <logdepthbuf_pars_fragment>
varying vec3 direction;
uniform vec3 origin, horizon, zenith, sun, weather;
uniform vec4 front, flash;
uniform float sombre, country;
uniform sampler2D ice;

// Cloud and rain of a distant front along a ray, 0 to 1. Six slabs between
// 7 and 32 km, each up to the cloud tops. Nearer clouds are volumes.
float frontWall(vec3 ray){
  float flatness=max(.05,length(ray.xz));
  float total=0.;
  for(int i=0;i<6;i++){
    float metres=7000.+5000.*float(i);
    float height=origin.y+ray.y/flatness*metres;
    if(height>5200.) break;
    vec2 place=front.xy+ray.xz/flatness*metres;
    // Billows of the upper edge, borrowed from the filaments of the cirrus.
    vec2 drift=(place-vec2(6.4,1.1)*front.z)/vec2(23000.,17000.);
    float lumps=textureLod(ice,drift+vec2(.05,.02)*height/6000.,4.).r-.33;
    float body=1.-smoothstep(2500.,3900.,height-1900.*lumps);
    vec2 local=frontAt(place,front.z);
    total+=body*(.24*local.x+.42*local.y)*exp(-metres/42000.);
  }
  return 1.-exp(-3.2*total);
}

void main(){
  #include <logdepthbuf_fragment>
  vec3 ray=normalize(direction);
  float dusk=weather.x, night=weather.y;
  float high=smoothstep(850.,9700.,origin.y);
  float grey=weather.z*(1.-smoothstep(2050.,3900.,origin.y));
  float clear=(1.-night)*(1.-grey);
  // High above the clouds on a clear day.
  float tall=smoothstep(4000.,8000.,origin.y)*(1.-night)*(1.-dusk)*(1.-weather.z);
  float elevation=max(0.,ray.y);
  vec3 upper=mix(zenith,vec3(.034,.12,.27),weather.z*(1.-grey)*clear);
  upper*=1.-high*.58*clear;
  // Meet the fog colour at the horizon. At altitude the dense band of
  // aerosols occupies a progressively narrower angular range.
  float scatter=1.-exp(-elevation*(3.25+3.3*high+7.*tall));
  vec3 color=mix(horizon,upper,scatter);
  // The sunset side retains its amber glow. Facing away from the sun,
  // blend through pink into the cooler upper sky, meeting fog at zero.
  float alignment=dot(ray,sun);
  float away=(1.-smoothstep(-.68,.64,alignment))*dusk*clear;
  float belt=smoothstep(.0,.09,elevation)*(1.-smoothstep(.095,.33,elevation));
  color=mix(color,vec3(.57,.276,.317),away*belt*.72);
  color=mix(color,upper,away*smoothstep(.095,.48,elevation)*.72);
  float facing=clamp(alignment,0.,1.);
  // Paler and narrower in the blue of the day, or its rim would turn mauve.
  float halo=pow(facing,mix(24.,14.,dusk));
  float aureole=pow(facing,142.);
  float skyMask=smoothstep(.0,.115,elevation);
  vec3 warmth=mix(vec3(1.,.95,.86),vec3(1.,.386,.105),dusk);
  color=mix(color,warmth,halo*clear*skyMask*(.64-.24*high));
  color+=vec3(.92,.73,.47)*aureole*clear*skyMask*(.58+.46*pow(facing,1150.));
  color+=vec3(.23,.27,.39)*aureole*night*(1.-grey);

  // Thin cirrus above the lower banks. Fade at grazing angles and when
  // crossing the layer instead of mirroring the pattern overhead.
  float gap=11000.-origin.y;
  vec2 p=origin.xz+ray.xz*max(0.,gap)/max(.045,elevation);
  vec2 uv=mat2(.96,-.28,.28,.96)*p/vec2(132000.,74700.);
  float curl=texture2D(ice,uv*.42).r;
  float filaments=texture2D(ice,uv+vec2(.004,.016)*curl).r;
  float coverage=filaments*smoothstep(.046,.22,elevation)*smoothstep(0.,2300.,gap);
  // By day only some fields of the sky carry a veil. The evening keeps it all.
  float patches=smoothstep(.24,.5,curl);
  coverage*=mix(1.25*patches,1.,dusk);
  vec3 veil=mix(vec3(.94,.963,.999),vec3(1.,.53,.28),dusk);
  color=mix(color,veil,coverage*clear*(.39-.26*halo));
  // Fades into the haze of the ground, as a pale strip below the clouds.
  float veiled=0.;
  if(front.w>0. && elevation<.6){
    vec3 wall=mix(vec3(.128,.166,.215),vec3(.15,.115,.155),dusk);
    wall=mix(wall,vec3(.007,.01,.017),night);
    veiled=frontWall(ray)*(1.-weather.z);
    color=mix(color,wall,veiled*.9*smoothstep(.0,.06,elevation));
  }
  // Heavier than steady rain overhead, the flat clouds alone are too pale.
  color*=1.-.34*sombre*smoothstep(.02,.34,elevation);
  // Sheet lightning. Close by it spreads over the closed sky, from afar it
  // stays a small glow in the wall of the front.
  if(flash.w>0.){
    float range=length(flash.xyz);
    float focus=mix(3.,75.,smoothstep(1500.,24000.,range));
    float lobe=exp(focus*(dot(ray,flash.xyz/range)-1.));
    float strength=flash.w*lobe*max(veiled,grey)/(1.+range*range/2.2e8);
    color+=vec3(.6,.71,1.)*strength*.3*smoothstep(.0,.2,elevation);
  }
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
  // Display colours from here on, as in the haze of the ground.
  if(ray.y<0. && tall*country>0.){
    vec3 fogColor=gl_FragColor.rgb;
    float eye=origin.y, slope=-ray.y;
    // Beyond the tiles. Keep this block alike in sky.glsl and aerial.glsl.
    // Seen from high up, hazy land continues to a narrow bright horizon.
    float reach=tall*exp(-eye/max(.0005,slope)/110000.);
    vec3 beyond=mix(fogColor,vec3(.35,.47,.43),reach);
    // End beyond.
    // Faint patches of fields and woods, fixed to the ground.
    float metres=eye/max(.0005,slope);
    vec2 place=(origin.xz+vec2(23.,4.)*front.z+ray.xz*metres)/vec2(260000.,330000.);
    float patchwork=textureLod(ice,place.yx,1.).r-.2;
    beyond*=1.-vec3(.5,.34,.3)*patchwork*reach*smoothstep(33500.,45000.,metres);
    gl_FragColor.rgb=mix(fogColor,beyond,country);
  }
}
