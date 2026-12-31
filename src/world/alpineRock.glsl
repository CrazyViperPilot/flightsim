#include <color_fragment>
// Three planar projections keep the same scale on ledges and vertical faces.
vec3 n=normalize(cliffNormal);
vec3 w=n*n;
w*=w;
w/=dot(w,vec3(1.));
vec3 p=cliffPoint;
p.y+=p.x*.22+p.z*.11;
vec3 coarse=texture2D(strataMap,p.xy/115.).rgb-.5;
p.y+=coarse.r*2.7;
vec3 wall=texture2D(strataMap,p.xy/vec2(52.,26.)).rgb*w.z
         +texture2D(strataMap,p.zy/vec2(52.,26.)).rgb*w.x
         +texture2D(strataMap,p.xz/42.).rgb*w.y-.5;
vec3 grit=texture2D(strataMap,(p.xy+vec2(.73,-.84)*p.z)/9.).rgb-.5;
float joint=wall.r+.46*coarse.r+.33*grit.r;
float shade=clamp(1.04+joint*1.44+.69*wall.b+.65*grit.b,.25,1.97);
// Cracks follow dipping seams, filtered away at long range.
float seam=p.y*.18+wall.r*.21;
float gap=abs(fract(seam)-.5);
float fracture=(1.-smoothstep(.01,.063,gap))*(1.-smoothstep(.03,.25,fwidth(seam)));
vec3 rock=diffuseColor.rgb*shade*(1.-.49*fracture);
rock=mix(vec3(.024,.03,.038),rock,smoothstep(-.59,-.18,joint));
if(summit){
  float cover=n.y+.66*joint+.16*n.z+.00027*cliffPoint.y;
  float snow=smoothstep(.465,.72,cover);
  rock=mix(rock,vec3(.8,.873,.958)*(.95+wall.b*.17+grit.r*.095),snow);
}else{
  float wet=smoothstep(.12,.95,channel+joint*.42);
  float moss=smoothstep(.33,.74,n.y*.88+coarse.r*.97+wall.r*.48+grit.r*.36);
  rock=mix(rock,vec3(.052,.093,.027)*shade,moss);
  rock*=mix(vec3(1.),vec3(.23,.32,.37),wet);
}
diffuseColor.rgb=rock;
