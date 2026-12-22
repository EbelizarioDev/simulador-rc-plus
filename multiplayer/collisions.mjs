// Ranger in body axes, metres. A chain of spheres follows the span, hull and stabilizer.
const stations = [
  ...Array.from({length:11},(_,i)=>[-.02,(i-5)*.109,-.096,.073]),
  ...Array.from({length:8},(_,i)=>[.27-i*.11,0,0,.076]),
  [-.5,.12,0,.075],[-.5,-.12,0,.075],[-.5,0,-.09,.068]
];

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
  if (near(A,B,C,D,1.35) === undefined) return;
  const other=stations.map(s=>[point(C,s),point(D,s),s[3]]);
  let earliest=Infinity;
  for (const s of stations) {
    const p=point(A,s), q=point(B,s);
    for (const [u,v,r] of other) {
      const t=near(p,q,u,v,r+s[3]);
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
