#include <color_fragment>
// Metres from the bow and centreline. Sample both sides separately, with
// the propeller wash moving aft relative to the ship at its route speed.
float back=(1.-vUv.x)*178.;
float offset=(vUv.y-.5)*88.;
float side=abs(offset);
float travel=flowTime*wakeSpeed;
vec4 eddy=texture2D(waveMap,vec2(offset,back-travel)*vec2(.019,.011))-.5;
vec4 spray=texture2D(waveMap,vec2(back-travel*.79,offset)*vec2(.026,.046))-.5;
float aa=min(3.,fwidth(side)+fwidth(back)*.2);
float froth=clamp(.65+.85*eddy.b+.95*spray.b+.48*eddy.a,.03,1.);
float bow=side-(4.+.216*back+2.6*eddy.r+1.35*spray.b);
float arm=1.-smoothstep(.42,2.4+.015*back+aa,abs(bow));
float inner=1.-smoothstep(.0,1.9+aa,abs(bow+5.+eddy.b*5.));
float behind=max(0.,back-88.);
float jet=abs(side-2.-behind*.042-eddy.g*4.);
float prop=(1.-smoothstep(1.,4.7+aa+.093*behind,jet))*smoothstep(86.,94.,back);
float churn=(.96*arm+.38*inner+prop)*froth;
float taper=smoothstep(.5,11.,back)*(1.-smoothstep(98.,177.,back));
// Trim the outer arms at bends and islands using the same water mask as the terrain.
vec3 mask=texture2D(rasterMap,wakeUV).rgb;
float wet=smoothstep(.22,.6,mask.b-min(mask.r,mask.g));
diffuseColor.a*=wet*min(1.,churn)*taper*(1.-smoothstep(39.,44.,side));
diffuseColor.rgb*=mix(vec3(1.),vec3(.07,.105,.17),nightLevel);
