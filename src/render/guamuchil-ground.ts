import { pitch } from './guamuchil-layout';

// Both pieces of the level ground use this material. Paint the lines directly
// in world metres so no transparent decal or coplanar overlay can fight the turf.
export const sportsGround = /* glsl */ `
  vec2 land = fieldPosition.zx;
  vec2 p = land - vec2(${pitch.z}.,${pitch.x}.);
  vec2 dist = abs(p);
  vec2 halfSize = vec2(${pitch.width/2}.,${pitch.length/2}.);
  vec2 footprint = fwidth(p);
  float aa = clamp(.6*max(footprint.x,footprint.y),.009,1.6);
  float worn = texture2D(terrain, (land + vec2(2.1,1.8)*local)/5.4).r;
  float damp = .42*broad+.34*local+.24*worn;
  float rough = smoothstep(.33,.69,damp);
  vec3 dust = mix(vec3(.262,.146,.078),vec3(.595,.383,.202),.24+.57*local+.19*worn);
  vec3 herbs = mix(vec3(.082,.116,.041),vec3(.326,.314,.086),.17+.61*damp);
  // The north and east sides open onto irrigated fields. A change of direction
  // in the furrows keeps the large-scale pattern legible through turns.
  vec2 farm = mat2(.89,-.456,.456,.89)*land;
  vec2 lot = floor(farm/vec2(89.,171.));
  float crop = texture2D(terrain,(lot+.5)/18.).g;
  float row = mix(farm.x,farm.y,step(.52,crop));
  float furrow = .5+.5*cos(row*6.7)*(1.-smoothstep(.1,1.6,fwidth(row)));
  float lineLot = min(abs(mod(farm.x,89.)-44.5),abs(mod(farm.y,171.)-85.5));
  vec3 crops = mix(vec3(.189,.188,.065),vec3(.039,.133,.033),smoothstep(.26,.65,crop));
  crops *= .77+.23*furrow+.41*broad;
  crops = mix(crops,dust,.69*(1.-smoothstep(1.1,2.6,lineLot)));
  float outskirts = smoothstep(125.,204.,max(p.y,p.x*.83)-36.*broad);
  vec3 earth = mix(dust,herbs,smoothstep(.39,.62,damp));
  earth = mix(earth,crops,outskirts);
  // The dirt diamond next door and the two worn green courts behind the school.
  vec2 base = p - vec2(62.,-15.);
  float diamond = max(max(-base.x,-base.y),length(base)-99.);
  vec2 plate = abs(base-vec2(15.))-vec2(15.);
  float play = max(plate.x,plate.y);
  vec3 sand = mix(dust,vec3(.43,.287,.168),.24);
  sand *= 1.-.14*smoothstep(-1.2,2.1,play)*(1.-smoothstep(3.8,6.5,play));
  sand += .12*(1.-smoothstep(.05,.12+aa,min(abs(base.x),abs(base.y))));
  earth = mix(earth,sand,1.-smoothstep(-.4,.7,diamond+local-.4));
  vec2 court = abs(p-vec2(-184.,77.));
  float pad = max(court.x-17.,court.y-18.);
  vec2 boxCourt = abs(vec2(court.x-8.,court.y))-vec2(7.,13.);
  float lineCourt = min(abs(max(boxCourt.x,boxCourt.y)),min(court.y,abs(length(boxCourt+vec2(7.,13.))-1.8)));
  vec3 cement = mix(vec3(.32,.21,.154),vec3(.105,.202,.142),1.-step(.0,max(boxCourt.x,boxCourt.y)));
  earth = mix(earth,cement+vec3(.3)*(1.-smoothstep(.04,.1+aa,lineCourt)),1.-smoothstep(-.2,.3,pad));
  // A dusty running oval with a worn inside edge, not an RC runway.
  float bend = max(0.,dist.y-${pitch.straight/2}.);
  float track = length(vec2(dist.x,bend))-${pitch.radius}.;
  float lane = abs(track);
  float compact = 1.-smoothstep(${pitch.trackWidth/2-.7},${pitch.trackWidth/2+.45},lane + .65*(worn-.5));
  float rut = 1.-smoothstep(.09,.48+aa,abs(abs(track+.9)-.79+.22*(local-.5)));
  earth = mix(earth,mix(dust,vec3(.64,.466,.284),.55)*(.96-.066*rut),compact);
  float rectangle = max(dist.x-halfSize.x,dist.y-halfSize.y);
  float goalMouth = length(vec2(dist.x,.92*(halfSize.y-dist.y)));
  float bare = 1.-smoothstep(2.,10.,goalMouth+local*2.);
  // Faded, chalked touchlines on dusty turf. Filter in metres per fragment
  // to avoid sparkling as a fast aircraft passes across the markings.
  float wear = max(bare,.4*(1.-smoothstep(0.,9.,length(p))));
  float grassCover = smoothstep(.51,.683,damp-.29*wear+.056*smoothstep(22.,32.,dist.x));
  vec3 turf = mix(dust,herbs,grassCover*.90);
  turf *= .91+.08*rough+.08*broad+.07*wear;
  float depth = halfSize.y-dist.y;
  float box18 = abs(max(dist.x-18.,depth-15.));
  float box6 = abs(max(dist.x-8.3,depth-5.));
  float fromSpot = length(vec2(dist.x,depth-10.));
  float edgeDistance = min(abs(rectangle),min(dist.y, abs(length(p)-${pitch.circle})));
  edgeDistance = min(edgeDistance,min(box18,box6));
  edgeDistance = min(edgeDistance,min(fromSpot-.14,length(p)-.18));
  edgeDistance = min(edgeDistance,max(15.-depth,abs(fromSpot-8.5)));
  edgeDistance = min(edgeDistance,abs(length(dist-halfSize)-1.0));
  edgeDistance = max(rectangle,edgeDistance);
  float chalk = max(0.,smoothstep(-.093-aa,-.093+aa,edgeDistance)
    -smoothstep(.093-aa,.093+aa,edgeDistance));
  chalk = max(chalk,1.-smoothstep(.1,.23+aa,min(fromSpot,length(p))));
  turf = mix(turf,vec3(.92,.862,.707),chalk*(.38+.53*worn+.07*fine.g));
  earth = mix(earth,turf,1.-smoothstep(.75,5.8,rectangle+.88*local+2.*worn));
  // Camino a la Presa, the angled road past the sports grounds. Keep the
  // asphalt and its verge on the same level contact plane as the pitch.
  float road = (land.y+96.-.46*p.x)*.90849;
  float roadEdge = abs(road);
  float centreLine = (1.-smoothstep(.055,.09+aa,abs(road))) *
    (1.-smoothstep(.12,1.1,aa))*step(3.6,mod(land.x+.46*land.y,10.));
  float shoulder = (1.-smoothstep(.045,.13+aa,abs(roadEdge-5.2)))*(1.-smoothstep(.13,.79,aa));
  float footpath = 1.-smoothstep(6.85,8.6,roadEdge+.26*worn);
  earth = mix(earth,dust*1.13,footpath);
  vec3 pavement = vec3(.129,.133,.139)*(.84+.24*local+.23*abs(road)*.12);
  pavement += vec3(.56,.43,.19)*centreLine+vec3(.43)*shoulder;
  earth = mix(earth,pavement,1.-smoothstep(5.62,5.85+aa,roadEdge));
  float driveway = max(abs(land.x+46.)-4.85,abs(land.y+65.)-47.);
  float apron = max(abs(land.x+44.)-9.,abs(land.y+32.)-8.);
  earth = mix(earth,dust,1.-smoothstep(-.45,.34,min(driveway,apron)+worn*.77));
  diffuseColor.rgb = earth*(.84+.26*local+.09*broad+.36*(fine.g-.5))*(.39+.61*blade);
`;
