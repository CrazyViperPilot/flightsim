#include <logdepthbuf_pars_fragment>
varying vec3 direction;
uniform vec3 origin, horizon, zenith, sun, weather;
uniform sampler2D ice;

void main(){
  #include <logdepthbuf_fragment>
  vec3 ray=normalize(direction);
  float dusk=weather.x, night=weather.y;
  float high=smoothstep(850.,9700.,origin.y);
  float grey=weather.z*(1.-smoothstep(2050.,3900.,origin.y));
  float clear=(1.-night)*(1.-grey);
  float elevation=max(0.,ray.y);
  vec3 upper=mix(zenith,vec3(.034,.12,.27),weather.z*(1.-grey)*clear);
  upper*=1.-high*.58*clear;
  // Meet the fog colour at the horizon. At altitude the dense band of
  // aerosols occupies a progressively narrower angular range.
  float scatter=1.-exp(-elevation*(3.25+3.3*high));
  vec3 color=mix(horizon,upper,scatter);
  // The sunset side retains its amber glow. Facing away from the sun,
  // blend through pink into the cooler upper sky, meeting fog at zero.
  float alignment=dot(ray,sun);
  float away=(1.-smoothstep(-.68,.64,alignment))*dusk*clear;
  float belt=smoothstep(.0,.09,elevation)*(1.-smoothstep(.095,.33,elevation));
  color=mix(color,vec3(.57,.276,.317),away*belt*.72);
  color=mix(color,upper,away*smoothstep(.095,.48,elevation)*.72);
  float facing=clamp(alignment,0.,1.);
  float halo=pow(facing,14.);
  float aureole=pow(facing,142.);
  float skyMask=smoothstep(.0,.115,elevation);
  vec3 warmth=mix(vec3(1.,.89,.71),vec3(1.,.386,.105),dusk);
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
  vec3 veil=mix(vec3(.94,.963,.999),vec3(1.,.53,.28),dusk);
  color=mix(color,veil,coverage*clear*(.39-.26*halo));
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}
