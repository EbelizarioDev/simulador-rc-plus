// The one order of the bits that say what an aircraft has lost. The page and the tests read it too.
export const LOST_PARTS = ['leftTip','rightTip','leftWing','rightWing','leftStabilizer','rightStabilizer',
  'mainLeft','mainRight','nose','tail','leftPropeller','rightPropeller'];
const bits = (...parts) => parts.reduce((mask,part)=>mask | 1<<LOST_PARTS.indexOf(part),0);

// Each aircraft of the registry in metres, forward and up from its centre of gravity. The wing is a row of
// spheres at each chord station `x`, rising `rise` per metre of span; the hull runs `from` nose `to` stern.
// This file has to run without the page's data: tests/app/room-aircraft.test.ts holds it to the drawn models.
export const AIRCRAFT_SHAPES = {
  'ranger-v2-1220': {span:1.22},
  'pa18-super-cub-1700': {span:1.7, wing:{x:[-.04],y:.13,rise:0,radius:.095}, hull:{from:.21,to:-.72,radius:.08},
    tail:{x:-.67,y:0,span:.457,radius:.08}, fin:{x:-.7,y:.16,radius:.07}},
  'pa18-super-cub-v2-1700': {span:1.7, wing:{x:[-.045],y:.106,rise:.036,radius:.095}, hull:{from:.26,to:-.73,radius:.08},
    tail:{x:-.645,y:.055,span:.536,radius:.09}, fin:{x:-.7,y:.17,radius:.085}},
  'extra-300-2000': {span:2, wing:{x:[0,-.2],y:0,rise:0,radius:.115}, hull:{from:.47,to:-1.1,radius:.1},
    tail:{x:-1.03,y:.039,span:.74,radius:.11}, fin:{x:-1.15,y:.17,radius:.12}},
  'j3-1300': {span:1.3, wing:{x:[-.038],y:.101,rise:0,radius:.075}, hull:{from:.17,to:-.53,radius:.07},
    tail:{x:-.51,y:.03,span:.355,radius:.07}, fin:{x:-.52,y:.12,radius:.06}},
  't28-1400': {span:1.4, wing:{x:[-.05],y:-.044,rise:.133,radius:.09}, hull:{from:.33,to:-.68,radius:.09},
    tail:{x:-.68,y:0,span:.49,radius:.08}, fin:{x:-.66,y:.15,radius:.09}},
  'f16-64': {span:.74, wing:{x:[.018,-.07,-.158],y:.005,rise:0,radius:.058}, hull:{from:.52,to:-.403,radius:.065},
    tail:{x:-.386,y:-.007,span:.43,radius:.067}, fin:{x:-.395,y:.159,radius:.112}},
  'ranger-850': {span:.85, wing:{x:[-.033],y:.057,rise:.005,radius:.058}, hull:{from:.12,to:-.4,radius:.055},
    tail:{x:-.355,y:0,span:.322,radius:.05}, fin:{x:-.39,y:.07,radius:.055}},
  'ranger-1800': {span:1.8, wing:{x:[-.055],y:.128,rise:.026,radius:.1}, hull:{from:.27,to:-.7,radius:.09},
    tail:{x:-.715,y:.04,span:.68,radius:.09}, fin:{x:-.77,y:.17,radius:.1}},
  'p51d-1450': {span:1.45, wing:{x:[.0,-.12],y:-.071,rise:.0875,radius:.09}, hull:{from:.33,to:-.70,radius:.085},
    tail:{x:-.655,y:.04,span:.505,radius:.08}, fin:{x:-.71,y:.13,radius:.09}},
  'p51d-800': {span:.8, wing:{x:[.004,-.063],y:-.039,rise:.0875,radius:.05}, hull:{from:.186,to:-.386,radius:.048},
    tail:{x:-.361,y:.022,span:.279,radius:.045}, fin:{x:-.392,y:.072,radius:.05}},
  'twin-otter-1450': {span:1.45, wing:{x:[.012,-.07],y:.035,rise:.0436,radius:.062}, hull:{from:.32,to:-.54,radius:.062},
    tail:{x:-.548,y:.061,span:.518,radius:.063}, fin:{x:-.6,y:.16,radius:.07}}
};
export const DEFAULT_AIRCRAFT = 'ranger-v2-1220';
// An aircraft sheds a tip past this share of the half span, as TIP_BREAK_FRACTION in src/core/damage.ts.
const TIP = .8;

// The Ranger 1220's spheres in body axes. A chain of spheres follows the span, hull and stabilizer.
const ranger = [
  ...Array.from({length:11},(_,i)=>[-.02,(i-5)*.109,-.096,.073,'wing']),
  ...Array.from({length:8},(_,i)=>[.27-i*.11,0,0,.076]),
  [-.5,.12,0,.075,'tail'],[-.5,-.12,0,.075,'tail'],[-.5,0,-.09,.068]
];
// Neighbours in a row overlap by a quarter, as the Ranger's do. A row across is symmetrical about the hull.
function across(span,radius) {
  const edge=span/2-radius, n=Math.ceil(edge/(1.5*radius));
  return Array.from({length:2*n+1},(_,i)=>(i-n)*edge/n);
}
function chain({span,wing,hull,tail,fin}) {
  const n=Math.ceil((hull.from-hull.to)/(1.5*hull.radius));
  return [
    ...wing.x.flatMap(x=>across(span,wing.radius).map(y=>[x,y,-wing.y-Math.abs(y)*wing.rise,wing.radius,'wing'])),
    ...Array.from({length:n+1},(_,i)=>[hull.from+(hull.to-hull.from)*i/n,0,0,hull.radius]),
    ...across(tail.span,tail.radius).map(y=>[tail.x,y,-tail.y,tail.radius,'tail']),
    [fin.x,0,-fin.y,fin.radius]
  ];
}
function taken(y,panel,span) {
  if (!panel || !y) return 0;
  if (panel === 'tail') return bits(y<0 ? 'leftStabilizer' : 'rightStabilizer');
  const wing = y<0 ? 'leftWing' : 'rightWing';
  return Math.abs(y) > TIP*span/2 ? bits(wing,y<0 ? 'leftTip' : 'rightTip') : bits(wing);
}
const spheres = Object.fromEntries(Object.entries(AIRCRAFT_SHAPES).map(([id,shape])=>
  [id,(shape.wing ? chain(shape) : ranger).map(([x,y,z,radius,panel])=>({at:[x,y,z],radius,taken:taken(y,panel,shape.span)}))]));
// How far an aircraft reaches from its centre of gravity, with a small margin.
const reach = Object.fromEntries(Object.entries(spheres).map(([id,all])=>
  [id,.01+Math.max(...all.map(({at,radius})=>Math.hypot(...at)+radius))]));

// What is left of an aircraft to touch.
export function spheresOf(aircraft,lost=0) {
  return spheres[aircraft].filter(s=>!(s.taken & lost));
}

// Rotate a body station by the sampled NED attitude.
function point(p,[a,b,c]) {
  const [X,Y,Z,x,y,z,w] = p;
  const i=2*(y*c-z*b), j=2*(z*a-x*c), k=2*(x*b-y*a);
  return [X+a+w*i+y*k-z*j,Y+b+w*j+z*i-x*k,Z+c+w*k+x*j-y*i];
}
const between = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
function interval(row,start,end) {
  const from = row.previous || row.pose;
  const duration = row.seen-row.before;
  const at = t => duration ? between(from,row.pose,(t-row.before)/duration) : row.pose;
  return [at(start),at(end)];
}
function near(a,b,c,d,r) {
  const x=a[0]-c[0], y=a[1]-c[1], z=a[2]-c[2];
  const u=b[0]-d[0]-x, v=b[1]-d[1]-y, w=b[2]-d[2]-z;
  const t=Math.max(0,Math.min(1,-(x*u+y*v+z*w)/(u*u+v*v+w*w || 1)));
  return (x+t*u)**2+(y+t*v)**2+(z+t*w)**2 <= r*r ? t : undefined;
}

// Only test overlapping sample times. A reset, long dropout or placement never sweeps
// from the old spawn across the entire field.
export function collision(a,b) {
  if (!a.pose || !b.pose || a.pose[11] || b.pose[11] || a.hit || b.hit) return;
  const start=Math.max(a.before,b.before), end=Math.min(a.seen,b.seen);
  const sweep = start<=end && [a,b].every(p=>p.previous && p.previous[12]===p.pose[12] && p.seen-p.before<=1200);
  // With slow rendering we can still test simultaneous endpoints without sweeping a gap.
  if (!sweep && Math.abs(a.seen-b.seen)>80) return;
  const [A,B]=sweep ? interval(a,start,end) : [a.pose,a.pose];
  const [C,D]=sweep ? interval(b,start,end) : [b.pose,b.pose];
  const {aircraft:first=DEFAULT_AIRCRAFT}=a, {aircraft:second=DEFAULT_AIRCRAFT}=b;
  if (near(A,B,C,D,reach[first]+reach[second]) === undefined) return;
  const other=spheresOf(second,b.lost).map(s=>[point(C,s.at),point(D,s.at),s.radius]);
  let earliest=Infinity;
  for (const s of spheresOf(first,a.lost)) {
    const p=point(A,s.at), q=point(B,s.at);
    for (const [u,v,r] of other) {
      const t=near(p,q,u,v,r+s.radius);
      if (t !== undefined) earliest=Math.min(earliest,t);
    }
  }
  if (earliest === Infinity) return;
  return [[A,B],[C,D]].map(([from,to])=> {
    const pose=between(from,to,earliest);
    pose[11]=1;
    return pose;
  });
}
