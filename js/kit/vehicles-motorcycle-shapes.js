// Small indexed surfaces shared by the two commercial-yard vehicles.
import { FINISH } from './vehicles-mats.js';
export const tau = 2 * Math.PI;
export function shapes(T, bag) {
  const v = p => new T.Vector3(...p);
  function box(p, dimensions, color, finish = 0, rot = [0,0,0]) {
    const g = new T.BoxGeometry(...dimensions);
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)));
    bag.add(g.translate(...p), {color, finish});
  }
  function rod(a,b,r,color,finish = 0,n = 8,r2 = r,open = false) {
    const dir = v(b).sub(v(a)), g = new T.CylinderGeometry(r2,r,dir.length(),n,1,open);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
    bag.add(g.translate(...a.map((x,i)=>(x+b[i])/2)),{color,finish});
  }
  function pipe(points, r, color, finish, n = 5) {
    const path = new T.CatmullRomCurve3(points.map(v));
    bag.add(new T.TubeGeometry(path,points.length,r,n,false),{color,finish});
  }
  // Reverse winding for an outward-facing surface swept towards positive z.
  function loft(stations,color,finish = 0,n = 12,exponent = 1) {
    const power = a => Math.sign(a)*Math.abs(a)**exponent;
    const rows = stations.map(([z,y,w,h])=>Array.from({length:n+1},(_,i)=>{
      const a=tau*i/n;
      return [w*power(Math.cos(a)),y+h*power(Math.sin(a)),z];
    }));
    bag.grid(rows,{color,finish,flip:true});
    for (const k of [0,rows.length-1]) {
      const points = rows[k].slice(0,-1).flat(), ix=[];
      for(let i=1;i<n-1;i++) ix.push(...(k ? [0,i,i+1] : [0,i+1,i]));
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(ix);bag.add(g,{color,finish});
    }
  }
  // Axial profile of a wheel. Each band can have its own compound and finish.
  function wheel(z,y,profile,n) {
    for(let k=1;k<profile.length;k++) {
      const rows=profile.slice(k-1,k+1).map(([x,r])=>Array.from({length:n+1},(_,i)=>
        [x,y+r*Math.cos(tau*i/n),z+r*Math.sin(tau*i/n)]));
      const [, ,color,finish=FINISH.rubber]=profile[k];
      bag.grid(rows,{color,finish,flip:true});
    }
  }
  return {box,rod,pipe,loft,wheel};
}

// Rounded pressings built from transverse sections, with a continuous normal
// across the ring seam. Stations advance toward the rear face of the vehicle.
export function pressing(T,bag,origin,stations,n,power,color,finish,roll=0){
  const pos=[],ix=[],cs=Math.cos(roll),sn=Math.sin(roll);
  for(const [z,w,h] of stations){
    for(let i=0;i<n;i++){
      const a=tau*(i+.5)/n;
      const signed=v=>Math.sign(v)*Math.abs(v)**power;
      const x=w*signed(Math.cos(a)),y=h*signed(Math.sin(a));
      pos.push(origin[0]+cs*x-sn*y,origin[1]+sn*x+cs*y,origin[2]+z);
    }
  }
  for(let j=1;j<stations.length;j++)for(let i=0;i<n;i++){
    const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;
    ix.push(a,b,b+n,a,b+n,a+n);
  }
  for(const end of [0,stations.length-1]){
    const c=pos.length/3;
    pos.push(origin[0],origin[1],origin[2]+stations[end][0]);
    for(let i=0;i<n;i++){
      const a=end*n+i,b=end*n+(i+1)%n;
      ix.push(c,end?a:b,end?b:a);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);
  bag.add(g,{color,finish});
}
