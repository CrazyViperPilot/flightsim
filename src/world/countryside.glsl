#include <map_fragment>
// World-fixed coordinates in kilometres, positive north. Keep UV gradients
// independent of the frame where the local raster moves to the next cell.
vec2 km = vMapUv * vec2(800.,1024.);
vec2 localKm = (vMapUv - rasterOrigin) * vec2(800.,1024.);
vec4 grain = texture2D(detailMap,mat2(.8,.6,-.6,.8)*km*.25) - .5;
vec2 patchUV = (localKm + grain.ab*.009) / rasterWidth + .5;
vec4 patchData = texture2D(rasterMap,patchUV);
#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
// Keep the coarse ground triangles just behind the pavement even on long
// approaches. Apply this bias within reserved transport grounds (#00d200).
float airfield = 1.-smoothstep(.025,.16,length(patchData.rgb-vec3(0.,210./255.,0.)));
gl_FragDepth += .00026 * airfield;
#endif
// Fade by horizontal range from the viewer, independent of tile changes.
vec3 worldDelta = vViewPosition * mat3(viewMatrix);
float fade = 1.-smoothstep(6000.,10300.,length(worldDelta.xz));
float region = fade * patchData.a;
float altitude = terrainProfile.x;
float slope = max(0.,1. - terrainProfile.y);
vec3 under = diffuseColor.rgb;

// Each district has a different rotation and strip width in the crop tile.
// Warp at a second, larger scale so the plot edges follow the countryside.
vec2 warp = texture2D(detailMap,km*.041).ra - .5;
vec2 farmUV = mat2(.96,-.28,.28,.96)*(km + warp*.078)/5.12;
vec3 crop = texture2D(cropMap,farmUV).rgb;
vec3 detail = texture2D(natureMap,km/1.024).rgb - .5;
vec3 macro = texture2D(natureMap,mat2(.8,-.6,.6,.8)*km*.194).rgb - .5;
float vigour = clamp(.48 + 1.8*macro.g + grain.a*.56,0.,1.);
vec3 grass = mix(vec3(.107,.217,.037),vec3(.317,.405,.091),vigour);
grass *= 1. + detail.g*.91 + grain.b*.12;
crop *= 1. + detail.g*.62 + grain.b*.09 + macro.g*.32;
float road = min(min(patchData.r,patchData.g),patchData.b);
float town = max(0.,min(patchData.r,patchData.g)-road);
float forest = max(0., patchData.r-patchData.g);
float meadow = max(0.,patchData.g-patchData.r);
float deciduous = smoothstep(.66,.93,forest);
vec3 leaves = mix(vec3(.021,.086,.049),vec3(.067,.157,.042),deciduous);
leaves *= max(.19,1.+detail.r*1.67 + macro.r*1.03 + grain.a*.65);
vec3 surface = mix(crop,grass,smoothstep(.04,.8,meadow));
surface = mix(surface,leaves,smoothstep(.08,.52,forest+detail.r*.18));
// Smaller streets between the garden rows. The cell edges match regionalCover.
vec2 plan=(km-vec2(400.,512.))*vec2(1000.,-1000.);
plan.y-=31.*sin(plan.x*.0054);
plan.x-=29.*sin(plan.y*.0061);
vec2 plot=abs(fract(plan/vec2(250.,125.)+.5)-.5)*vec2(250.,125.);
float lane=1.-smoothstep(3.,6.,min(plot.x,plot.y));
vec3 gardens=mix(grass*.81,vec3(.31,.245,.19),smoothstep(-.23,.22,macro.r+grain.g*.35));
vec2 garden=abs(fract(plan/vec2(50.,125.)+vec2(.5,0.))-.5)*vec2(50.,125.);
float hedge=1.-smoothstep(.7,1.9,min(garden.x,garden.y));
float path=(1.-smoothstep(1.,2.,abs(garden.x-10.)))*(1.-smoothstep(15.,38.,plot.y));
gardens*=1.+grain.r*.34+detail.g*.6;
gardens=mix(gardens,vec3(.041,.096,.027),hedge*.79*smoothstep(-.23,.08,macro.g+detail.r*.16));
gardens=mix(gardens,vec3(.36,.3,.22),path);
vec3 village=mix(gardens,vec3(.169,.166,.151),lane);
surface=mix(surface,mix(village,vec3(.29,.25,.19)*(1.+grain.g),smoothstep(2450.,4400.,length(worldDelta.xz))),smoothstep(.06,.84,town));
// BKG industrial land. Keep the loading yards free of residential gardens.
float industry = 1.-smoothstep(.02,.13,length(patchData.rgb-vec3(125.,106.,0.)/255.));
vec3 paving = mix(vec3(.21,.205,.182),vec3(.118,.13,.14),lane);
surface = mix(surface,paving*(1.+detail.g*.32+grain.a*.22),industry);
// Riparian scrub, reeds and pockets of pale gravel break up the tree line.
float bank = smoothstep(.60,.83,patchData.r) * (1.-smoothstep(.035,.12,abs(patchData.g-.18)));
float reeds = smoothstep(-.09,.08,macro.g+detail.g*.32+grain.a*.37);
vec3 shore = mix(vec3(.39,.332,.204),grass*.75,reeds)*(1.+detail.r*.52);
surface = mix(surface,shore,bank*smoothstep(-.12,.1,macro.r+.5*grain.a));
surface = mix(surface,vec3(.184,.18,.168),smoothstep(.04,.77,road));
vec2 treeUV = ((vMapUv-.5)*vec2(800000.,-1024000.)-treeCentre)/8000.+.5;
float canopyShade = texture2D(shadowTile,treeUV).r;

diffuseColor.rgb = mix(under*(1.+grain.b*.08),surface,region);

// Alpine grass above the treeline, exposed strata on steep slopes and
// lingering snow on ledges. Surface derivatives retain crags in a smooth DEM.
vec3 face = normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))) * mat3(viewMatrix);
float steepness = max(slope, (1.-abs(face.y))*.84);
float upland = smoothstep(770.,1320.,altitude+steepness*1000.);
float heath = upland*(1.-smoothstep(.05,.46,town+road+forest));
diffuseColor.rgb = mix(diffuseColor.rgb,grass*vec3(.82,.92,1.14),heath*.91);
float alpine = smoothstep(1520.,2050.,altitude + steepness*2570. + macro.g*268.);
float seam = altitude*.18 + km.x*22. - km.y*9. + macro.r*8. + detail.r*3.;
float grainRock = grain.a*.89+detail.r*.52+macro.r*.53;
float ledge = .5+.5*cos(seam);
vec3 stone = mix(vec3(.085,.091,.102),vec3(.36,.34,.306),clamp(.52+grainRock,0.,1.));
stone *= .82+.21*ledge+.16*grain.b;
float snow = smoothstep(2080.,2480.,altitude - steepness*1660. + grainRock*530.+ledge*88.);
vec3 rock = mix(stone,vec3(.86,.91,.98)*(1.+detail.g*.22),snow);
diffuseColor.rgb = mix(diffuseColor.rgb,rock,alpine);

// Soft shallows surround the darker centre. Draw the water in the terrain
// material so rivers follow the valley without coplanar surfaces or gaps.
float depth = max(0.,patchData.b-road);
float sea = smoothstep(.018,.056,under.b-under.g) * (1.-smoothstep(.03,.11,under.r));
float water = mix(sea,smoothstep(.18,.48,depth),region);
float deep = mix(.87,smoothstep(.52,.98,depth+grain.a*.22),region);
float waveVariation = macro.b;
// Clusters of warm points in mapped settlements outside the detailed centres.
// Sample at fixed map coordinates to avoid lights swimming as the aircraft moves.
vec2 lots=km*22.;
vec2 lightUV=(floor(lots)+.5)/512.;
float occupied=texture2D(detailMap,lightUV).b;
vec2 spot=abs(fract(lots)-.5);
float glow=exp(-length(spot)*9.);
float blur=smoothstep(.15,.82,length(fwidth(lots)));
float buildings=smoothstep(.63,.98,town)*region*(1.-water);
totalEmissiveRadiance+=nightLevel*buildings*vec3(1.,.53,.21)*mix(glow*step(.55,occupied),.032,blur);
float sheen=1.-abs(dot(normalize(vViewPosition),mat3(viewMatrix)*vec3(0.,1.,0.)));
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.64+vec3(.16,.21,.23)*pow(sheen,3.),wetness*road*region);
