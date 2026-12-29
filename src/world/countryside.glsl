#include <map_fragment>
// World-fixed coordinates in kilometres, positive north. Keep UV gradients
// independent of the frame where the local raster moves to the next cell.
vec2 km = vMapUv * vec2(800.,1024.);
vec2 localKm = (vMapUv - rasterOrigin) * vec2(800.,1024.);
vec4 grain = texture2D(detailMap,mat2(.8,.6,-.6,.8)*km*.25) - .5;
vec2 patchUV = (localKm + grain.ab*.011) / rasterWidth + .5;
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
// Separate fine structure from the larger groups of trees and crops.
vec3 fleck=texture2D(natureMap,mat2(.6,.8,-.8,.6)*km*5.7).rgb-.5;
float vigour = clamp(.48 + 1.8*macro.g + grain.a*.56,0.,1.);
vec3 grass = mix(vec3(.082,.18,.046),vec3(.259,.335,.106),vigour);
grass *= 1. + detail.g*.94 + grain.b*.17 + fleck.g*.86;
crop=mix(crop,vec3(dot(crop,vec3(.26,.65,.09))),.21)*vec3(.84,.9,.98);
crop *= 1. + detail.g*.71 + grain.b*.13 + macro.g*.42+fleck.g*.56;

float road = min(min(patchData.r,patchData.g),patchData.b);
float town = max(0.,min(patchData.r,patchData.g)-road);
float forest = max(0., patchData.r-patchData.g);
float meadow = max(0.,patchData.g-patchData.r);
float deciduous = smoothstep(.66,.93,forest);
vec3 leaves = mix(vec3(.017,.062,.032),vec3(.057,.12,.028),deciduous);
vec2 crownUV=km/1.024;
float crownShade=texture2D(natureMap,crownUV-vec2(.007,-.005)).r;
leaves*=clamp(1.05+(.5-crownShade)*1.39+fleck.r*1.27,.34,1.75);
leaves *= max(.19,1.+detail.r*1.67 + macro.r*1.03 + grain.a*.65);
// Reduce cultivation on steep hillsides. Disturb the vegetation boundary
// separately so stream banks and road alignments stay in place.
float pasture=max(smoothstep(.04,.8,meadow),smoothstep(.012,.065,slope));
vec3 surface = mix(crop,grass,pasture);
vec4 fringe=texture2D(rasterMap,patchUV+(detail.rg+.4*macro.rg)*.074/rasterWidth);
float thicket=max(fringe.r-fringe.g,0.)*smoothstep(.02,.19,detail.r+.55*macro.g);
forest=max(forest,thicket);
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
// Two projections at different scales. Include elevation in the second
// projection to avoid stretching along near-vertical walls.
vec2 rockUV=mat2(.8,.6,-.6,.8)*km;
vec3 ridge=texture2D(rockMap,rockUV*.51).rgb-.5;
vec3 chip=texture2D(rockMap,km*1.72+vec2(.00039,-.0017)*altitude).rgb-.5;
float grainRock=ridge.r*.86+chip.r*.51+grain.a*.29+fleck.g*.27;
vec3 stone=mix(vec3(.052,.058,.068),vec3(.39,.357,.319),smoothstep(-.4,.46,grainRock));
vec3 lightAxis=normalize(vec3(-.6,.65,-.5));
#if NUM_DIR_LIGHTS > 0
  lightAxis=directionalLights[0].direction*mat3(viewMatrix);
#endif
float relief=clamp(dot(face,lightAxis)-lightAxis.y,-.6,.38);
vec2 lighting=mat2(.8,.6,-.6,.8)*vec2(lightAxis.x,-lightAxis.z);
float facet=dot(ridge.gb+chip.gb*.54,-lighting);
stone*=clamp(.94+.77*relief+facet+.13*grain.b,.3,1.62);
float snow = smoothstep(1980.,2420.,altitude - steepness*1350. + grainRock*680.);
vec3 rock = mix(stone,vec3(.86,.91,.98)*(1.+facet*.45),snow);
diffuseColor.rgb = mix(diffuseColor.rgb,rock,alpine);
diffuseColor.rgb *= 1.+.41*relief*smoothstep(.006,.1,steepness);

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
