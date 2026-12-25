// Measurements in metres. Each cabin station stores z, glass/roof height and half-width.
export const cars = {
  saloon: {
    length:4.92, width:1.85, span:2.06, height:1.47, wheels:[-1.62,1.32], tyre:.335, tread:.235, sill:.20,
    color:[.80,.81,.82], shoulder:[[-2.46,.694],[-2.10,.804],[-1.62,.895],[-1.04,.923],[.45,.955],[1.55,1.005],[2.12,1.005],[2.46,.958]],
    cabin:[[-1.085,.985,.837],[-.30,1.405,.694],[.15,1.468,.667],[.54,1.456,.671],[.95,1.395,.661],[1.72,1.10,.80]],
    belt:[-1.00,1.79], pillar:.53, rim:.240, nose:.206, tail:.166, crown:[.055,.076]
  },
  suv: {
    length:4.52,width:1.83,span:2.10,height:1.74,wheels:[-1.42,1.28],tyre:.365,tread:.235,sill:.27,
    color:[.36,.355,.34], shoulder:[[-2.26,.978],[-1.90,1.023],[-1.43,1.075],[-.98,1.092],[.6,1.11],[1.7,1.145],[2.26,1.109]],
    cabin:[[-1.025,1.14,.826],[-.45,1.621,.728],[.05,1.668,.728],[.97,1.666,.725],[1.70,1.632,.716],[1.918,1.18,.805]],
    belt:[-.99,1.919],pillar:.43,rim:.252,nose:.149,tail:.098,crown:[.065,.05]
  },
  hatchback: {
    length:3.85,width:1.70,span:1.92,height:1.52,wheels:[-1.20,1.25],tyre:.295,tread:.175,sill:.181,
    color:[.105,.012,.016], shoulder:[[-1.925,.635],[-1.69,.76],[-1.2,.851],[-.74,.884],[.40,.921],[1.23,.983],[1.925,.952]],
    cabin:[[-.95,.936,.755],[-.32,1.43,.606],[.19,1.509,.605],[.66,1.511,.62],[1.255,1.472,.64],[1.582,1.052,.745]],
    belt:[-.91,1.581],pillar:.44,rim:.208,nose:.202,tail:.119,crown:[.058,.056]
  }
};

export const mix = (a,b,t) => a+(b-a)*t;
export const steps = n => Array.from({length:n+1},(_,i)=>i/n);
export function profile(points,z) {
  let i=1;
  while(i<points.length-1 && z>points[i][0]) i++;
  const [x,y]=points[i-1], [x1,y1]=points[i], a=points[Math.max(0,i-2)], b=points[Math.min(points.length-1,i+1)];
  const t=Math.min(1,Math.max(0,(z-x)/(x1-x))), d=x1-x;
  return mix(y,y1,t*t*(3-2*t))+t*(1-t)*d*((1-t)*(y1-a[1])/(x1-a[0])-t*(b[1]-y)/(b[0]-x));
}

// Write each patch directly to a shared Bag. Average the adjacent tangent directions
// at intermediate stations. Patch boundaries preserve the pressed-in character lines.
export function surface(bag, rows, color, finish=0, reverse=false) {
  const h=rows.length,w=rows[0].length,base=bag.p.length/3;
  for(let r=0;r<h;r++) for(let c=0;c<w;c++){
    const p=rows[r][c], a=rows[Math.max(0,r-1)][c],b=rows[Math.min(h-1,r+1)][c],
      d=rows[r][Math.max(0,c-1)],e=rows[r][Math.min(w-1,c+1)];
    const u=b[0]-a[0],v=b[1]-a[1],s=b[2]-a[2],i=e[0]-d[0],j=e[1]-d[1],k=e[2]-d[2];
    const nx=v*k-s*j,ny=s*i-u*k,nz=u*j-v*i, scale=(reverse?-1:1)/(Math.hypot(nx,ny,nz)||1);
    bag.p.push(...p);bag.n.push(nx*scale,ny*scale,nz*scale);
    bag.c.push(...(typeof color==='function'?color(...p):color));bag.u.push((finish+.5)/8,.5);
    if(r && c){
      const l=base+r*w+c, tl=l-w-1;
      if(reverse)bag.i.push(tl,l,l-1,tl,l-w,l);
      else bag.i.push(tl,l-1,l,tl,l,l-w);
    }
  }
}
