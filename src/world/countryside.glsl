#ifdef GROUND_LITE
// M3 · WebXR slim ground shader (compile-time switch via #define GROUND_LITE).
// Reduces texture fetches per pixel from 20-26 to 3-11 by skipping fine detail
// beyond ~560 m, collapsing redundant noise octaves into detailMap + one
// natureMap lookup, skipping rock strata in lowlands, and gating gardens,
// night lights, and wetness to their active masks.
// Both branches use the same positions and light mask on urban ground.
#include <map_fragment>
vec2 km = vMapUv * vec2(800.,1024.);
vec2 localKm = (vMapUv - rasterOrigin) * vec2(800.,1024.);
vec4 grain = texture2D(detailMap,mat2(.8,.6,-.6,.8)*km*.25) - .5;
vec3 worldDelta = vViewPosition * mat3(viewMatrix);
float rangeXZ = length(worldDelta.xz);
float rangeM = length(worldDelta);
float fade = 1.-smoothstep(6000.,10300.,rangeXZ);
float altitude = terrainProfile.x;
float slope = max(0.,1. - terrainProfile.z);
vec3 face = normalize(terrainProfile.yzw);
float steepness = max(slope,1.-face.y);
vec3 under = diffuseColor.rgb;
float kmPixel = length(fwidth(km));

// Field coordinates match fieldPlots.ts and the full shader across 6-10.3 km.
vec2 fieldM = km*1000.;
fieldM.x += 28.*sin(fieldM.y*.0021);
fieldM.y += 22.*sin(fieldM.x*.0027);
fieldM = mat2(.96,-.28,.28,.96)*fieldM;
vec3 crop = texture2D(cropMap,fieldM/5120.).rgb;

float upland = smoothstep(770.,1320.,altitude+steepness*1000.);
vec3 grassFar = mix(vec3(.067,.153,.042),vec3(.31,.36,.115),clamp(.5+grain.a*1.15+grain.r*.65,0.,1.))*(1.+grain.b*.18);
vec3 grass = grassFar;
vec3 heath = grassFar*vec3(.82,.92,1.14);

vec2 patchUV = (localKm + grain.ab*.011) / rasterWidth + .5;
vec3 detail = vec3(0.);
float region = 0., road = 0., town = 0., depth = 0., forest = 0., stand = 0., canopyShade = 0.;
float amber = 0.;
vec2 avenueLight = vec2(0.);

float distantFarm = smoothstep(.017,.072,under.g-under.b)*(1.-smoothstep(.14,.28,under.b));
vec3 backdrop = mix(under,under*(.55+crop*1.91),distantFarm*.76);
backdrop = mix(backdrop*(1.+grain.b*.08),heath,upland*.91);

if (fade > .001) {
  vec4 patchData = texture2D(rasterMap,patchUV);
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    float airfield = 1.-smoothstep(.025,.16,length(patchData.rgb-vec3(0.,210./255.,0.)));
    gl_FragDepth += .00026 * airfield;
  #endif
  region = fade * patchData.a;
  road = min(min(patchData.r,patchData.g),patchData.b);
  town = max(0.,min(patchData.r,patchData.g)-road);
  depth = max(0.,patchData.b-road);
  float meadow = max(0.,patchData.g-patchData.r);

  detail = texture2D(natureMap,km/1.024).rgb - .5;
  float nearDetail = 1.-smoothstep(260.,560.,rangeM);
  vec3 soil = vec3(0.);
  if (nearDetail > .001) {
    soil = (texture2D(natureMap,fieldM/62.).rgb - .5) * nearDetail;
  }

  // Farmland and pasture using single natureMap octave + close-range soil grain.
  float vigour = clamp(.5+grain.a*1.15+grain.r*.65+detail.g*.45,0.,1.);
  grass = mix(vec3(.067,.153,.042),vec3(.31,.36,.115),vigour);
  float mown = smoothstep(.03,.24,grain.a*.7-detail.g*.55);
  grass = mix(grass,vec3(.285,.33,.111),mown*.54);
  float drying = smoothstep(.08,.32,detail.g*.95+grain.a*.45);
  grass *= 1.+detail.g*.78+grain.b*.16+soil.g*.85+soil.r*.25;
  grass += vec3(.085,.033,.005)*drying;

  vec3 fieldCol = mix(crop,vec3(dot(crop,vec3(.26,.65,.09))),.12)*vec3(.93,.92,.89);
  amber = smoothstep(-.05,.08,fieldCol.r-fieldCol.g);
  fieldCol *= mix(vec3(.86,1.,.89),vec3(1.17,1.01,.84),amber);
  fieldCol *= 1.+detail.g*.74+grain.a*.36+grain.b*.14+soil.g*.88;
  fieldCol += vec3(.115,.05,.012)*drying;

  // Forest margin and canopy using one mip-filtered rasterMap lookup.
  vec2 woodUV = patchUV + (detail.rg*.063+grain.ra*.07)/rasterWidth;
  vec2 grove = textureLod(rasterMap,woodUV,1.5).rg;
  float density = max(0.,grove.r-grove.g);
  float edgeH = altitude + grain.a*175. + detail.r*fade*137.;
  float timber = (1.-smoothstep(1360.,1760.,edgeH))*
                 (1.-smoothstep(.116,.321,steepness+detail.r*.066));
  forest = smoothstep(.04,.55,density+detail.r*.3)*smoothstep(.0,.13,density)*timber;
  stand = region*forest*(1.-smoothstep(.05,.46,town+road));
  float pasture = max(smoothstep(.04,.8,meadow),smoothstep(.012,.065,slope));
  float verge = smoothstep(.02,.31,density);
  vec3 surface = mix(fieldCol,grass,max(pasture,verge));
  surface = mix(surface,grass*vec3(.82,.92,1.14),upland*.91);

  if (forest > .001) {
    float deciduous = smoothstep(.66,.93,grove.r);
    vec3 leaves = mix(vec3(.014,.047,.029),vec3(.042,.095,.023),deciduous);
    leaves *= mix(vec3(.82,.83,.94),vec3(1.23,1.14,.86),smoothstep(-.21,.2,grain.a*.85));
    leaves *= max(.22,1.+detail.r*1.85+grain.a*.85+detail.b*.35);
    surface = mix(surface,leaves,forest);
  }

  // Towns, gardens and residential streets only inside settlements.
  if (town > .06) {
    vec3 townFar = vec3(.29,.25,.19)*(1.+grain.g);
    vec3 townCol = townFar;
    vec2 plan = (km-vec2(400.,512.))*vec2(1000.,-1000.);
    avenueLight.x = urbanStrength(plan);
    if (rangeXZ < 4400. || avenueLight.x > 0.) {
      plan.y -= 31.*sin(plan.x*.0054);
      plan.x -= 29.*sin(plan.y*.0061);
    }
    if (rangeXZ < 4400. && avenueLight.x < 1.) {
      vec2 street = abs(fract(plan/vec2(250.,125.)+.5)-.5)*vec2(250.,125.);
      float kerb = min(street.x,street.y);
      float lane = 1.-smoothstep(3.35,4.1,kerb);
      vec2 garden = abs(fract(plan/vec2(50.,125.)+vec2(.5,0.))-.5)*vec2(50.,125.);
      float hedge = 1.-smoothstep(.72,1.52,min(garden.x,garden.y)+.4*detail.g);
      vec2 lotP = fract(floor(plan/vec2(50.,62.5))*vec2(.1031,.1030));
      lotP += dot(lotP,lotP.yx+33.33);
      float yardSeed = fract((lotP.x+lotP.y)*lotP.x);
      vec3 lawn = mix(vec3(.065,.141,.032),vec3(.236,.265,.091),yardSeed);
      lawn *= 1.+grain.r*.28+detail.g*.58+soil.g*.76;
      vec3 gardens = mix(lawn,vec3(.028,.069,.018),hedge*.89*smoothstep(.15,.55,yardSeed));
      float pavement = (1.-smoothstep(5.58,5.97,kerb))*smoothstep(3.4,3.8,kerb);
      gardens = mix(gardens,vec3(.24,.236,.214)*(1.+soil.g*.82),pavement);
      float gutter = smoothstep(2.84,3.38,kerb);
      vec3 tar = vec3(.086,.092,.099)*(1.+.45*soil.g-.37*gutter);
      vec3 village = mix(gardens,tar,lane);
      townCol = mix(village,townFar,smoothstep(2450.,4400.,rangeXZ));
    }
    if (avenueLight.x > 0.) {
      vec3 city = urbanGround(plan,kmPixel*1000.,rangeM,grain.b*.22+detail.g*.53,nightLevel,avenueLight.y);
      townCol = mix(townCol,city,avenueLight.x);
    }
    surface = mix(surface,townCol,smoothstep(.06,.84,town));
  }

  float industry = 1.-smoothstep(.02,.13,length(patchData.rgb-vec3(125.,106.,0.)/255.));
  if (industry > .001) {
    surface = mix(surface,vec3(.19,.188,.172)*(1.+detail.g*.32+grain.a*.22),industry);
  }
  float bank = smoothstep(.60,.83,patchData.r)*(1.-smoothstep(.035,.12,abs(patchData.g-.18)));
  if (bank > .001) {
    float reeds = smoothstep(-.09,.08,grain.a*.7+detail.g*.32);
    vec3 shore = mix(vec3(.39,.332,.204),grass*.75,reeds)*(1.+detail.r*.52);
    surface = mix(surface,shore,bank*smoothstep(-.12,.1,grain.a*.85));
  }
  surface = mix(surface,vec3(.156,.154,.147)*(1.+.69*soil.g+.25*detail.g),smoothstep(.04,.77,road));

  vec2 treeUV = ((vMapUv-.5)*vec2(800000.,-1024000.)-treeCentre)/8000.+.5;
  if (abs(treeUV.x-.5) < .498 && abs(treeUV.y-.5) < .498) {
    canopyShade = texture2D(shadowTile,treeUV).r;
  }
  diffuseColor.rgb = mix(backdrop,surface,region);
} else {
  diffuseColor.rgb = backdrop;
}

vec3 lightAxis = normalize(vec3(-.6,.65,-.5));
#if NUM_DIR_LIGHTS > 0
  lightAxis = directionalLights[0].direction*mat3(viewMatrix);
#endif
float relief = clamp(dot(face,lightAxis)-lightAxis.y,-.6,.38);
float edgeHeight = altitude + grain.a*175. + detail.r*fade*137.;
float exposed = edgeHeight + steepness*2490. + grain.a*122. - stand*525.;
float alpine = smoothstep(1470.,1960.,exposed);
float rubble = smoothstep(1330.,1820.,exposed)*(1.-alpine);
if (rubble > .001) {
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.183,.16,.122)*(1.+grain.r),rubble*.63);
}
if (alpine > .001) {
  vec2 rockUV = mat2(.8,.6,-.6,.8)*km;
  vec3 ridge = texture2D(rockMap,rockUV*.51).rgb - .5;
  float grainRock = ridge.r*1.05 + grain.a*.38;
  vec3 stone = mix(vec3(.045,.054,.066),vec3(.41,.389,.348),smoothstep(-.4,.48,grainRock));
  vec2 lighting = mat2(.8,.6,-.6,.8)*vec2(lightAxis.x,-lightAxis.z);
  float facet = dot(ridge.gb,-lighting)*1.15;
  stone *= clamp(.97+.69*relief+facet+.13*grain.b,.33,1.65);
  float drift = terrainExposure.y*184. - face.z*142. - steepness*1780.;
  float snow = smoothstep(2030.,2340.,altitude+drift-grainRock*544.+detail.b*fade*155.-120.);
  vec3 ice = mix(vec3(.42,.55,.72),vec3(.87,.916,.98),smoothstep(-.62,.12,relief));
  diffuseColor.rgb = mix(diffuseColor.rgb,mix(stone,ice*(1.+facet*.27+grainRock*.12),snow),alpine);
}
diffuseColor.rgb *= 1.+.41*relief*smoothstep(.006,.1,steepness);

float sea = smoothstep(.018,.056,under.b-under.g)*(1.-smoothstep(.03,.11,under.r));
float water = mix(sea,smoothstep(.18,.48,depth),region);
float sunSlope = lightAxis.y/max(.01,length(lightAxis.xz));
float shadeSlope = smoothstep(sunSlope-.056,sunSlope+.082,terrainExposure.x);
float shadowRange = 1.-smoothstep(9300.,16700.,rangeXZ);
float direct = (1.-max(wetness,overcast)*.84)*(1.-smoothstep(.49,1.,nightLevel));
float openness = terrainExposure.y*shadowRange;
diffuseColor.rgb *= 1.-openness*vec3(.33,.278,.154);
float lee = (1.-smoothstep(-.19,.28,dot(face,lightAxis)))*smoothstep(.003,.084,steepness);
float sheltered = max(lee*.66,shadeSlope)*direct*shadowRange;
diffuseColor.rgb *= mix(vec3(1.),vec3(.38,.57,.84),sheltered);
float ridgeLight = max(0.,-openness)*max(0.,dot(face,lightAxis))*(1.-shadeSlope);
diffuseColor.rgb *= 1.+vec3(.54,.28,.11)*ridgeLight*direct;
if (direct > .001 && region > .001) {
  float againstLight = max(0.,dot(-worldDelta/max(1.,rangeM),lightAxis));
  float openLand = region*(1.-smoothstep(.04,.44,forest+town+road+water))*(1.-alpine);
  float a2 = againstLight*againstLight;
  diffuseColor.rgb += (a2*a2)*direct*openLand*(1.-shadeSlope)*vec3(.171,.119,.039)*(.63+.53*amber);
}
float buildings = smoothstep(.63,.98,town)*region*(1.-water);
if (nightLevel > .01 && buildings > .001) {
  vec2 lots = km*22.;
  vec2 cellP = fract(floor(lots)*vec2(.1031,.1030));
  cellP += dot(cellP,cellP.yx+33.33);
  float occupied = fract((cellP.x+cellP.y)*cellP.x);
  vec2 spot = abs(fract(lots)-.5);
  float glow = exp(-length(spot)*9.);
  float blur = smoothstep(.15,.82,kmPixel*22.);
  float remoteLight = mix(glow*step(.55,occupied),.032,blur);
  remoteLight = mix(remoteLight,avenueLight.y,avenueLight.x);
  totalEmissiveRadiance += nightLevel*nightLevel*buildings*vec3(1.,.53,.21)*remoteLight;
}
if (wetness > .001 && road > .001 && region > .001) {
  float sheen = 1.-abs(dot(normalize(vViewPosition),mat3(viewMatrix)*vec3(0.,1.,0.)));
  diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*.64+vec3(.16,.21,.23)*(sheen*sheen*sheen),wetness*road*region);
}
#else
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
float slope = max(0.,1. - terrainProfile.z);
vec3 under = diffuseColor.rgb;

// Each district has a different rotation and strip width in the crop tile.
// Warp at a second, larger scale so the plot edges follow the countryside.
vec2 warp = texture2D(detailMap,km*.041).ra - .5;
// Two reversible bends match the hedgerow placement in fieldPlots.ts.
vec2 fieldM=km*1000.;
fieldM.x+=28.*sin(fieldM.y*.0021);
fieldM.y+=22.*sin(fieldM.x*.0027);
fieldM=mat2(.96,-.28,.28,.96)*fieldM;
vec2 farmUV = fieldM/5120.;
vec3 crop = texture2D(cropMap,farmUV).rgb;
vec3 detail = texture2D(natureMap,km/1.024).rgb - .5;
vec3 macro = texture2D(natureMap,mat2(.8,-.6,.6,.8)*km*.194).rgb - .5;
// Separate fine structure from the larger groups of trees and crops.
vec3 fleck=texture2D(natureMap,mat2(.6,.8,-.8,.6)*km*5.7).rgb-.5;
// Crop rows follow each parcel's planting angle. Filter against the
// projected size of a pixel before the tracks can flicker at grazing angles.
vec2 parcel=textureLod(plotMap,farmUV,0.).rg;
float angle=parcel.r*2.7-1.35;
float seed=mod(floor(parcel.g*255.+.5),128.)/127.;
vec2 axis=vec2(cos(angle),sin(angle));
vec2 dx=dFdx(fieldM),dy=dFdy(fieldM);
float footprint=length(vec2(dot(dx,axis),dot(dy,axis)));
float pixel=max(length(dx),length(dy));
float row=dot(fieldM,axis)+seed*52.;
float track=abs(abs(fract(row/24.)-.5)*24.-.96);
float blurM=clamp(footprint*.57,.035,1.9);
float ruts=(1.-smoothstep(.18-blurM,.23+blurM,track))*min(1.,.32/blurM);
float closeField=1.-smoothstep(1.9,6.8,pixel);
float furrow=sin(row*7.85)*(1.-smoothstep(.16,.42,footprint));
float swath=cos(row*.785)*(1.-smoothstep(1.1,4.,footprint));
vec3 soil=texture2D(natureMap,fieldM/62.).rgb-.5;
float vigour=clamp(.5+1.62*macro.g+grain.a*.57+.38*warp.r,0.,1.);
vec3 grass=mix(vec3(.067,.153,.042),vec3(.31,.36,.115),vigour);
float mown=smoothstep(.03,.24,macro.g-.63*detail.g+warp.r*.4);
float cut=sin(row*.57+detail.g*1.3)*(1.-smoothstep(1.,5.,footprint));
grass=mix(grass,vec3(.285,.33,.111),mown*.54);
grass*=1.+detail.g*.77+grain.b*.15+fleck.g*.86+soil.g*.89+mown*closeField*.115*cut;
crop=mix(crop,vec3(dot(crop,vec3(.26,.65,.09))),.12)*vec3(.93,.92,.89);
float amber=smoothstep(-.05,.08,crop.r-crop.g);
crop*=mix(vec3(.86,1.,.89),vec3(1.17,1.01,.84),amber);
crop*=1.+detail.g*.54+grain.b*.11+macro.g*.43+fleck.g*.55+soil.g*.91;
crop*=1.+closeField*(.16*furrow+.085*swath+.24*(seed-.5)-(.29+.23*seed)*ruts);
// Pick a stage of cultivation per parcel. The varying moisture and strips
// follow the existing planting axis, keeping tracks aligned as the tile moves.
float baled=step(113.5/127.,seed);
float harvest=smoothstep(.35,.68,amber)*smoothstep(.59,.8,seed);
float fallow=1.-smoothstep(.035,.13,seed);
float season=clamp(.54+macro.g+detail.g*.6+grain.a*.37,.0,1.);
float straw=cos(.49*row+detail.r*.73*(1.-baled));
float windrow=smoothstep(.71,.99,straw)*(1.-smoothstep(1.7,5.2,footprint));
vec3 stubble=mix(vec3(.29,.176,.068),vec3(.69,.518,.238),season);
stubble*=1.+grain.b*.08+soil.g*.75+.21*windrow*(1.-baled)-.23*ruts;
vec3 earth=mix(vec3(.073,.043,.028),vec3(.28,.158,.092),season);
earth*=1.+soil.g*.85+detail.g*.56+.24*furrow+.13*swath;
float plotFade=1.-smoothstep(3.,11.,pixel);
crop=mix(crop,stubble,harvest*plotFade*.79);
crop=mix(crop,earth,fallow*plotFade*.81);
// Read variations across the furrows and down the runs at different
// scales. The plot direction comes from the same lookup as the tramlines.
float alongRun=dot(fieldM,vec2(-axis.y,axis.x));
vec2 runUV=vec2(row,alongRun)/vec2(64.,381.);
vec2 runDx=vec2(dot(dx,axis),dot(dx,vec2(-axis.y,axis.x)))/vec2(64.,381.);
vec2 runDy=vec2(dot(dy,axis),dot(dy,vec2(-axis.y,axis.x)))/vec2(64.,381.);
vec2 fibres=textureGrad(natureMap,runUV,runDx,runDy).rg-.5;
float drying=smoothstep(.08,.32,detail.g*.8+fleck.g*.64+grain.a*.37+fibres.g*.4);
float stacks=1.-smoothstep(.085,.29,abs(sin(row*.245+.62*detail.g)));
float lay=cos(row*.49+detail.g*.81)*(1.-smoothstep(1.,4.5,footprint));
float wheelShadow=cos(row*7.85+.9)*(1.-smoothstep(.14,.34,footprint));
float strength=plotFade*(1.-.7*fallow);
crop*=1.+strength*(.77*fibres.g+.28*fibres.r+.093*wheelShadow+.085*lay);
crop+=vec3(.139,.061,.014)*drying*strength;
crop*=1.+harvest*closeField*(.24*windrow-.26*stacks)*(1.-baled);
// Low strips of standing grain and the shaded side of each furrow. Read
// the fine fibres in planting coordinates, independent of the pilot's roll.
if(gardenActive>.5 && pixel<2.8){
  vec2 scale=vec2(2.7,6.3);
  vec3 heads=textureGrad(natureMap,runUV*scale,runDx*scale,runDy*scale).rgb-.5;
  float nearCrop=1.-smoothstep(.38,2.8,pixel);
  float sheaves=sin(row*7.85+heads.b*.78+fibres.g*.52);
  float crossLight=1.;
  #if NUM_DIR_LIGHTS > 0
    vec3 light=directionalLights[0].direction*mat3(viewMatrix);
    crossLight=dot(vec2(.96*light.x-.28*light.z,-.28*light.x-.96*light.z),axis);
  #endif
  float furrowLight=crossLight*sheaves*(1.-smoothstep(.14,.46,footprint));
  // Preserve short, broken stubble at grazing angles without continuing
  // the fine rows past the pixel footprint.
  float bits=textureGrad(detailMap,runUV*vec2(1.7,3.8),runDx*vec2(1.7,3.8),runDy*vec2(1.7,3.8)).b-.5;
  float stalks=.42*heads.r+.76*heads.g+.55*heads.b+.8*bits;
  crop*=1.-.37*baled*nearCrop*smoothstep(.04,.31,heads.g+.49*bits-.13*sheaves);
  crop*=1.+nearCrop*(stalks+.29*furrowLight-.21*abs(heads.b))*(1.-.6*fallow);
  grass*=1.+nearCrop*(.42*heads.r+.68*heads.g+.32*heads.b);
  // Patches of flower heads along the unmown margins.
  float bloom=smoothstep(.18,.4,heads.b+heads.r*.63)*smoothstep(.04,.21,fleck.g+soil.r*.5);
  grass+=vec3(.39,.23,.047)*nearCrop*bloom*(1.-mown);
}
float swale=smoothstep(.045,.23,detail.g*.56+macro.g*.79+fleck.g*.24);
grass*=1.+plotFade*(.32*soil.r+.37*fleck.g+.14*lay*mown-.22*swale);
grass+=plotFade*vec3(.095,.037,.006)*drying;
float road = min(min(patchData.r,patchData.g),patchData.b);
float town = max(0.,min(patchData.r,patchData.g)-road);
// Two scales of the same map. Bend only the woodland lookup, leaving
// roads, buildings and water on the original raster. Mip levels 2 and 3
// span 50 and 100 m and line up after every 4 km shift of the terrain.
vec2 woodUV=patchUV+(detail.rg*.063+macro.rg*.089)/rasterWidth;
// Filter by the ground footprint, not by the bends of the margin.
vec2 fringe=textureGrad(rasterMap,woodUV,dFdx(localKm)/rasterWidth,dFdy(localKm)/rasterWidth).rg;
vec2 grove=textureLod(rasterMap,woodUV,2.4).rg;
float meadow = max(0.,patchData.g-patchData.r);
float deciduous = smoothstep(.66,.93,mix(fringe.r,grove.r,.42));
vec3 leaves=mix(vec3(.014,.047,.029),vec3(.042,.095,.023),deciduous);
leaves*=mix(vec3(.82,.83,.94),vec3(1.23,1.14,.86),smoothstep(-.21,.2,macro.g+grain.a*.46));
vec2 crownUV=km/1.024;
float crownShade=texture2D(natureMap,crownUV-vec2(.007,-.005)).r;
leaves*=clamp(1.05+(.5-crownShade)*1.39+fleck.r*1.27,.34,1.75);
leaves *= max(.19,1.+detail.r*1.67 + macro.r*1.03 + grain.a*.65);
// A single canopy mask keeps the forest floor and exposed rock in
// agreement. Break up the margins without opening gaps inside dense stands.
vec3 face=normalize(terrainProfile.yzw);
float steepness=max(slope,1.-face.y);
float upland=smoothstep(770.,1320.,altitude+steepness*1000.);
float edgeHeight=altitude+macro.g*175.+detail.r*137.+fleck.b*57.;
// treeScale grades .53 and 1.08 correspond to 1 - normal.y of .116 and .321.
float timber=(1.-smoothstep(1360.,1760.,edgeHeight))*
             (1.-smoothstep(.116,.321,steepness+detail.r*.066));
vec2 woods=mix(fringe,grove,.68);
float density=max(0.,woods.r-woods.g);
float forest=smoothstep(.04,.55,density+detail.r*.28+fleck.r*.14)
             *smoothstep(.0,.13,density)*timber;
float stand=region*forest*(1.-smoothstep(.05,.46,town+road));
float pasture=max(smoothstep(.04,.8,meadow),smoothstep(.012,.065,slope));
// A grassy verge separates the last crop rows from the shaded ground.
float verge=smoothstep(.02,.31,grove.r-grove.g);
vec3 heath=grass*vec3(.82,.92,1.14);
vec3 surface=mix(crop,grass,max(pasture,verge));
surface=mix(surface,heath,upland*.91);
surface=mix(surface,leaves,forest);
// The inverse of the position warp in regionalCover. A 50 x 62.5 m lot
// has one frontage and one rear hedge, with no hedge across its driveway.
vec2 mapM=(km-vec2(400.,512.))*vec2(1000.,-1000.);
vec2 plan=mapM;
plan.y-=31.*sin(plan.x*.0054);
plan.x-=29.*sin(plan.y*.0061);
vec2 street=abs(fract(plan/vec2(250.,125.)+.5)-.5)*vec2(250.,125.);
float kerb=min(street.x,street.y);
float lane=1.-smoothstep(3.35,4.1,kerb);
vec2 garden=abs(fract(plan/vec2(50.,125.)+vec2(.5,0.))-.5)*vec2(50.,125.);
float hedge=1.-smoothstep(.72,1.52,min(garden.x,garden.y)+.64*fleck.g);
vec2 lotId=floor(plan/vec2(50.,62.5));
float yardSeed=textureLod(detailMap,(lotId+.5)/512.,0.).b;
float mow=cos(plan.x*2.85+yardSeed*8.)*(1.-smoothstep(.35,1.8,pixel));
vec3 lawn=mix(vec3(.065,.141,.032),vec3(.236,.265,.091),yardSeed);
lawn*=1.+grain.r*.28+detail.g*.58+fleck.g*.63+soil.g*.76+.073*mow;
float beds=(1.-smoothstep(5.,6.,garden.y))*smoothstep(6.,7.,garden.x)*step(.64,yardSeed);
vec3 rows=mix(vec3(.11,.062,.032),lawn*.71,smoothstep(-.4,.4,mow*5.));
vec3 gardens=mix(lawn,rows,beds*closeField);
gardens=mix(gardens,vec3(.028,.069,.018),hedge*.89*smoothstep(.15,.55,yardSeed));
float nearYard=gardenActive*(1.-smoothstep(530.,900.,length(worldDelta)));
vec2 stamps=vec2(0.);
if(nearYard>0.){
  stamps=textureLod(gardenMap,(mapM-treeCentre)/gardenSpan+.5,0.).rg*nearYard;
}
gardens=mix(gardens,vec3(.325,.288,.237)*(1.+soil.g),stamps.g);
float pavement=(1.-smoothstep(5.58,5.97,kerb))*smoothstep(3.4,3.8,kerb);
float joints=cos((street.x<street.y?plan.y:plan.x)*5.24)*(1.-smoothstep(.15,.55,pixel));
gardens=mix(gardens,vec3(.24,.236,.214)*(1.+soil.g*.82+.105*joints),pavement);
float gutter=smoothstep(2.84,3.38,kerb);
vec3 tar=vec3(.086,.092,.099)*(1.+.45*soil.g+.24*fleck.g-.37*gutter);
vec3 village=mix(gardens,tar,lane);
vec3 homes=mix(village,vec3(.29,.25,.19)*(1.+grain.g),smoothstep(2450.,4400.,length(worldDelta.xz)));
vec2 avenueLight=vec2(0.);
if(town>.06 && region>.001){
  avenueLight.x=urbanStrength(mapM);
  if(avenueLight.x>0.){
    vec3 city=urbanGround(plan,pixel,length(worldDelta),grain.b*.22+detail.g*.53+fleck.g*.64,nightLevel,avenueLight.y);
    homes=mix(homes,city,avenueLight.x);
  }
}
surface=mix(surface,homes,smoothstep(.06,.84,town));
// BKG industrial land. Keep the loading yards free of residential gardens.
float industry = 1.-smoothstep(.02,.13,length(patchData.rgb-vec3(125.,106.,0.)/255.));
vec3 paving = mix(vec3(.21,.205,.182),vec3(.118,.13,.14),lane);
surface = mix(surface,paving*(1.+detail.g*.32+grain.a*.22),industry);
// Riparian scrub, reeds and pockets of pale gravel break up the tree line.
float bank = smoothstep(.60,.83,patchData.r) * (1.-smoothstep(.035,.12,abs(patchData.g-.18)));
float reeds = smoothstep(-.09,.08,macro.g+detail.g*.32+grain.a*.37);
vec3 shore = mix(vec3(.39,.332,.204),grass*.75,reeds)*(1.+detail.r*.52);
surface = mix(surface,shore,bank*smoothstep(-.12,.1,macro.r+.5*grain.a));
surface = mix(surface,vec3(.156,.154,.147)*(1.+.69*soil.g+.35*fleck.g),smoothstep(.04,.77,road));
vec2 treeUV = ((vMapUv-.5)*vec2(800000.,-1024000.)-treeCentre)/8000.+.5;
float canopyShade = texture2D(shadowTile,treeUV).r;
canopyShade=max(canopyShade,stamps.r*(1.-industry));

// Retain structure beyond the detailed vector map instead of fading to
// a single colour per 250 m cell. Exclude the blue waterways and settlements.
float distantFarm=smoothstep(.017,.072,under.g-under.b)*(1.-smoothstep(.14,.28,under.b));
vec3 backdrop=mix(under,under*(.55+crop*1.91),distantFarm*.76);
backdrop=mix(backdrop*(1.+grain.b*.08),heath,upland*.91);
diffuseColor.rgb=mix(backdrop,surface,region);

vec3 lightAxis=normalize(vec3(-.6,.65,-.5));
#if NUM_DIR_LIGHTS > 0
  lightAxis=directionalLights[0].direction*mat3(viewMatrix);
#endif
float exposed=edgeHeight+steepness*2490.+grain.a*122.-stand*525.;
float alpine=smoothstep(1470.,1960.,exposed);
float rubble=smoothstep(1330.,1820.,exposed+fleck.g*170.)*(1.-alpine);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.183,.16,.122)*(1.+grain.r+fleck.g),rubble*.63);
{
  vec2 rockUV=mat2(.8,.6,-.6,.8)*km;
  vec3 ridge=texture2D(rockMap,rockUV*.51).rgb-.5;
  // Dipping beds break across gullies. Use metres of height to keep the
  // bedding aligned on opposite sides of a valley and across tile changes.
  vec2 beds=vec2(rockUV.x*1.94,altitude*.0048+rockUV.y*.94+ridge.r*.24);
  vec3 chip=texture2D(rockMap,beds).rgb-.5;
  float grainRock=ridge.r*.76+chip.r*.53+grain.a*.29+fleck.g*.27;
  vec3 stone=mix(vec3(.045,.054,.066),vec3(.41,.389,.348),smoothstep(-.4,.48,grainRock));
  vec3 facetNormal=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)))*mat3(viewMatrix);
  float relief=clamp(dot(mix(face,facetNormal,.2),lightAxis)-lightAxis.y,-.6,.38);
  vec2 lighting=mat2(.8,.6,-.6,.8)*vec2(lightAxis.x,-lightAxis.z);
  float facet=dot(ridge.gb,-lighting)-dot(chip.gb,vec2(lighting.x,lightAxis.y))*.68;
  stone*=clamp(.97+.69*relief+facet+.13*grain.b,.33,1.65);
  // The valley walls use metre-scale joints, with one projection for
  // each cliff orientation. Filter before branching at the tree line.
  vec3 wallM=vec3(km.x*1000.,altitude,km.y*1000.);
  wallM.y+=dot(wallM.xz,vec2(.13,.21))+ridge.r*13.;
  vec3 uvw=wallM/vec3(139.,61.,139.);
  vec3 wallDx=dFdx(uvw),wallDy=dFdy(uvw);
  float outcrop=smoothstep(.04,.31,steepness)*alpine*(1.-smoothstep(2200.,6800.,length(worldDelta)));
  if(rockDetail>.5 && outcrop>.0){
    vec3 profileX=textureGrad(rockMap,uvw.zy,wallDx.zy,wallDy.zy).rgb;
    vec3 profileZ=textureGrad(rockMap,uvw.xy,wallDx.xy,wallDy.xy).rgb;
    float across=face.x*face.x/max(.001,dot(face.xz,face.xz));
    vec3 cracks=mix(profileZ,profileX,across)-.5;
    float ridges=cracks.r*1.36+cracks.b*.51+cracks.g*.27;
    float fissure=smoothstep(.18,.4,-cracks.r-chip.r*.36);
    stone*=1.+outcrop*clamp(ridges,-.6,.72);
    stone=mix(stone,vec3(.019,.028,.039),fissure*.69*outcrop);
  }
  // North-facing hollows retain snow, wind-scoured rock breaks through.
  float drift=terrainExposure.y*184.-face.z*142.-steepness*1780.;
  float snow=smoothstep(2030.,2340.,altitude+drift-grainRock*544.+detail.b*155.-120.);
  vec3 ice=mix(vec3(.42,.55,.72),vec3(.87,.916,.98),smoothstep(-.62,.12,relief));
  vec3 rock=mix(stone,ice*(1.+facet*.27+grainRock*.12),snow);
  diffuseColor.rgb=mix(diffuseColor.rgb,rock,alpine);
  diffuseColor.rgb*=1.+.41*relief*smoothstep(.006,.1,steepness);
}

// Soft shallows surround the darker centre. Draw the water in the terrain
// material so rivers follow the valley without coplanar surfaces or gaps.
float depth = max(0.,patchData.b-road);
float sea = smoothstep(.018,.056,under.b-under.g) * (1.-smoothstep(.03,.11,under.r));
float water = mix(sea,smoothstep(.18,.48,depth),region);
// A ridge blocks the light once the local horizon rises above the sun.
// Keep the diffuse sky component and soften the terminator in twilight.
float sunSlope=lightAxis.y/max(.01,length(lightAxis.xz));
float shadeSlope=smoothstep(sunSlope-.056,sunSlope+.082,terrainExposure.x);
float shadowRange=1.-smoothstep(9300.,16700.,length(worldDelta.xz));
float direct=(1.-max(wetness,overcast)*.84)*(1.-smoothstep(.49,1.,nightLevel));
float openness=terrainExposure.y*shadowRange;
diffuseColor.rgb*=1.-openness*vec3(.33,.278,.154);
// Blue skylight illuminates the lee side while shallow sun catches crests.
float lee=(1.-smoothstep(-.19,.28,dot(face,lightAxis)))*smoothstep(.003,.084,steepness);
float sheltered=max(lee*.66,shadeSlope)*direct*shadowRange;
diffuseColor.rgb*=mix(vec3(1.),vec3(.38,.57,.84),sheltered);
float ridgeLight=max(0.,-openness)*max(0.,dot(face,lightAxis))*(1.-shadeSlope);
diffuseColor.rgb*=1.+vec3(.54,.28,.11)*ridgeLight*direct;
// Sunlit seed heads brighten when looking towards the low sun. The view
// vector and crop direction are independent of screen roll and tile origin.
float againstLight=max(0.,dot(-normalize(worldDelta),lightAxis));
float openLand=region*(1.-smoothstep(.04,.44,forest+town+road+water))*(1.-alpine);
float scatter=pow(againstLight,4.)*direct*openLand*(1.-shadeSlope);
diffuseColor.rgb+=scatter*vec3(.171,.119,.039)*(.63+.53*amber+fleck.g);
// Clusters of warm points in mapped settlements outside the detailed centres.
// Sample at fixed map coordinates to avoid lights swimming as the aircraft moves.
vec2 lots=km*22.;
vec2 lightUV=(floor(lots)+.5)/512.;
float occupied=texture2D(detailMap,lightUV).b;
vec2 spot=abs(fract(lots)-.5);
float glow=exp(-length(spot)*9.);
float blur=smoothstep(.15,.82,length(fwidth(lots)));
float buildings=smoothstep(.63,.98,town)*region*(1.-water);
// Project local pools of light onto the road and verge, preserving the
// lower-cost window glow for distant settlements and the headset.
vec2 lampCell=floor((plan-vec2(10.,0.))/vec2(50.,125.)+.5);
float side=1.-2.*mod(lampCell.x+lampCell.y,2.);
vec2 lampDelta=plan-(lampCell*vec2(50.,125.)+vec2(10.,side*3.17));
float pool=exp(-dot(lampDelta,lampDelta)*.0094)*.43;
float remoteLight=mix(glow*step(.55,occupied),.032,blur);
float lightingMix=mix(remoteLight,pool,nearYard*(1.-industry));
lightingMix=mix(lightingMix,avenueLight.y,avenueLight.x);
totalEmissiveRadiance+=nightLevel*nightLevel*buildings*vec3(1.,.53,.21)*lightingMix;
float sheen=1.-abs(dot(normalize(vViewPosition),mat3(viewMatrix)*vec3(0.,1.,0.)));
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.64+vec3(.16,.21,.23)*pow(sheen,3.),wetness*road*region);
#endif
