// Outdoor consumer substation: two-bay gantry with its equipment, and the oil transformer (coordinates follow the tank's long axis, X).
import { Geo, TONE as C, paint, finish, shared, canvasTexture, rng, shade } from './electrical-util.js';

const signs = [-1, 1];
const phases = [-1, 0, 1];
const up = [0, 1, 0];
const bx = (g, x, y, z, w, h, d, col, skip = '') => g.box(x,y,z,w,h,d,col,{skip});
const bladeMetal = 0x8f877b;
const steel = 0x8a9193; // weathered galvanising of the gantry: darker than the sky behind it (road view of April 2026)
const bucketRed = 0x8a3a30, rackRed = 0x895149;
const lowMetal = new Set([steel, C.galv, C.galvDark, C.steelGrey, C.enclosure, C.txGrey, C.txDark]);

// The distant mesh has neither the wear texture nor the shadow pockets of rolled sections.
class DistantGeo extends Geo {
  vert(x, y, z, nx, ny, nz, hex, u, v) {
    if (lowMetal.has(hex)) hex = shade(hex, ny < -.45 ? .82 : ny > .45 ? .95 : .91);
    return super.vert(x, y, z, nx, ny, nz, hex, u, v);
  }
}
function insulator(g, base, dir, h, radius, sheds, sides, col, plain = false) {
  const polymer = col === 0x939695, core = polymer ? .034 : .05;
  const pitch = h / sheds, profile = [[core, 0]];
  for (let i = 0; i < sheds; i++) {
    const y = i * pitch;
    profile.push([radius * (i % 2 ? .085/.105 : 1), y + (polymer ? .004 : .006)], [core, y + pitch * (plain ? 1 : polymer ? .66 : .85)]);
    if (!plain) profile.push([core, (i + 1) * pitch]);
  }
  g.lathe(base,dir,profile,sides,col);
}
function danger(g,x,y,z,width,rotation=0) {
  const plate = new Geo(), h = width * .96;
  bx(plate,0,0,0,width,h,.012,C.dangerYellow,'Z');
  const p = (a,b)=>[a*width,b*h,-.010];
  const left=p(-.20,-.04), right=p(.20,.075), heel=p(-.035,-.03), tip=p(.035,.03);
  plate.tri(p(.09,.37),tip,left,C.dangerRed);
  plate.quad(left,tip,right,heel,C.dangerRed);
  plate.tri(heel,right,p(-.10,-.37),C.dangerRed);
  g.add(plate,x,y,z,rotation);
}
function radiator(g,cx,side,low,lite=false) {
  const z = side*.825;
  if (low) {
    bx(g,cx,1.43,z,.57,1.25,.42,shade(C.txDark,.76),'y');
    // Broad highlights describe the folds beyond the range at which gaps resolve.
    for(let i=-1;i<=2;i++){
      const x=cx+(i-.5)*.144, face=z+side*.212;
      const a=[x-.025,.82,face], b=[x+.025,.82,face], c=[x+.025,2.04,face], d=[x-.025,2.04,face];
      g.quad(...(side>0?[a,b,c,d]:[b,a,d,c]),shade(C.txGrey,.78));
    }
    return;
  }
  const fins=lite?3:4;
  for (let i=-fins;i<=fins;i++) {
    const x = cx + i*.288/fins;
    // Pressed sheet tapers at the seam on both edges.
    const section = [[0,-.21],[-.012,-.181],[-.012,.181],[0,.21],[.012,.181],[.012,-.181]];
    const ring = h=>section.map(([dx,dz])=>[x+dx,h,z+dz]);
    const lo=ring(.815), hi=ring(2.06);
    for(let j=0;j<6;j++){ const k=(j+1)%6; g.quad(lo[j],lo[k],hi[k],hi[j],shade(C.txGrey,j===2||j===5?1.03:.97)); }
    for(let j=1;j<5;j++){ g.tri(hi[0],hi[j],hi[j+1],C.txGrey); g.tri(lo[0],lo[j+1],lo[j],C.txDark); }
  }
  for (const y of [.826,2.046]) {
    g.tube([cx-.32,y,z],[cx+.32,y,z],.045,8,C.txGrey,{caps:'ab'});
    g.tube([cx,y,side*.522],[cx,y,z],.048,8,C.txDark);
    g.tube([cx,y,side*.535],[cx,y,side*.565],.078,8,C.txGrey);
  }
}
function dial(g,x,y,z,r,side){
  const end=dist=>[x+side*dist,y,z];
  g.tube(end(-.01),end(.032),r,12,C.silver,{caps:'b'});
  g.tube(end(.032),end(.037),r*.81,12,0x475052,{caps:'b'});
  g.tube(end(.039),[x+side*.039,y+.039,z+.021],.004,4,0xded5be);
}
function tank(low,lite=false) {
  const g=low?new DistantGeo():new Geo();
  if(low) bx(g,0,.175,0,3.2,.35,2.4,C.plinth,'y');
  else g.bevelBox(0,.175,0,3.2,.35,2.4,.036,C.plinth,{skipBottom:true});
  for (const z of [-.37,.37]) {
    if(low) bx(g,0,.494,z,1.78,.29,.1,C.steelGrey,'y');
    else {
      g.steel([-.92,.591,z],[.92,.591,z],'C',.105,.085,.01,C.txDark);
      for(const x of [-.69,.69]){
        g.tube([x,.45,z-.07],[x,.45,z+.07],.103,8,C.steelGrey,{caps:'ab'});
        g.tube([x,.45,z+.051],[x,.45,z+.073],.117,8,C.txDark,{caps:'b'});
      }
    }
  }
  bx(g,0,1.412,0,1.9,1.55,1.05,C.txGrey);
  bx(g,0,2.216,0,2.02,.066,1.17,C.txGrey);
  for(const s of signs) for(const x of [-.5,.5]) radiator(g,x,s,low,lite);
  for(const i of phases) {
    const x=i*.45, dir=[i*.055,.998,-.035];
    if(low){
      g.lathe([x,2.248,-.31],dir,[[.05,0],[.105,.012],[.05,.215],[.085,.225],[.05,.425],[.094,.437],[.027,.62],[0,.62]],5,C.porcelain);
    } else {
      g.tube([x,2.244,-.31],[x,2.286,-.31],.118,10,C.txDark,{caps:'b'});
      insulator(g,[x,2.282,-.31],dir,.506,.105,7,7,C.porcelain,lite);
      const a=[x+i*.028,2.785,-.328];
      g.tube(a,[a[0],2.826,a[2]],.054,8,C.silver,{caps:'b'});
      g.tube([a[0],2.82,a[2]],[a[0],2.872,a[2]],.021,6,C.copper,{caps:'b'});
    }
  }
  const cy=2.89,cz=.32;
  for(const x of [-.56,.56]) {
    bx(g,x,2.48,cz,.076,.48,.11,C.txDark,'yY');
    if(!low) g.steel([x,2.26,.06],[x,2.69,cz],'L',.045,.045,.007,C.txDark);
  }
  g.lathe([-.85,cy,cz],[1,0,0],[[0,0],[.16,.021],[.21,.071],[.21,1.629],[.16,1.679],[0,1.7]],low?8:18,C.txGrey);
  bx(g,1.094,1.53,.08,.30,.68,.61,C.txDark,'x');
  bx(g,-1.059,1.41,.025,.236,.54,.45,C.txGrey,'X');
  if(low) return g;

  for(const s of signs) {
    for(const z of [-.45,-.23,.25,.45]) g.steel([s*.952,.714,z],[s*.952,2.145,z],'L',.048,.059,.008,C.txDark);
    for(let i=0;i<10 && !lite;i++){
      const x=(i-4.5)*.203;
      g.tube([x,2.248,s*.551],[x,2.268,s*.551],.023,6,i%7===2?C.rust:C.steelGrey,{caps:'b'});
    }
    if(!lite) for(const z of [-.36,0,.36]) g.tube([s*.977,2.248,z],[s*.977,2.269,z],.022,6,C.steelGrey,{caps:'b'});
    if(!lite) for(const x of [-.79,.79]) {
      const z=s*.42;
      g.path([[x-.055,2.244,z],[x-.044,2.323,z],[x,2.346,z],[x+.044,2.323,z],[x+.055,2.244,z]],.017,5,C.txDark);
    }
    g.path([[s*.951,.84,s*.47],[s*.991,.80,s*.47],[s*1.05,.36,s*.47],[s*1.27,.357,s*.47]],.015,4,C.copper);
  }
  for(const x of [-.78,.78])g.tube([x-.009,cy,cz],[x+.009,cy,cz],.216,16,C.txDark);
  dial(g,.847,cy,cz,.084,1);
  g.path([[.03,2.25,-.035],[.03,2.37,-.035],[.37,2.67,.29],[.37,2.70,.32]],.028,8,C.txDark);
  bx(g,.22,2.53,.132,.14,.102,.112,C.steelGrey);
  for(const t of [.44,.69]) {
    const p=[.03+.34*t,2.37+.30*t,-.035+.325*t];
    g.tube(p,p.map((v,i)=>v+[.011,.010,.011][i]),.051,8,C.silver);
  }
  g.path([[-.74,2.73,.32],[-.74,2.59,.32],[-1.09,2.53,.32],[-1.09,1.68,.32]],.018,6,C.txDark);
  g.lathe([-1.09,1.43,.32],up,[[0,0],[.049,0],[.049,.045],[.043,.049],[.043,.198],[.056,.201],[.056,.241],[.018,.255]],10,0,{hexes:[C.black,C.black,C.silver,0x767e9a,C.silver,C.black,C.txDark]});
  bx(g,1.248,1.53,.08,.022,.63,.565,C.txGrey,'x');
  bx(g,1.089,1.176,.08,.306,.038,.624,C.steelGrey,'Y');
  for(const i of [-1.5,-.5,.5,1.5]) {
    const z=.08+i*.112, exitX=1.29+i*.053;
    g.tube([1.136,1.111,z],[1.136,1.16,z],.051,6,C.silver);
    g.path([[1.136,1.12,z],[1.136,.92+i*.029,z],[1.19+i*.022,.75,z+i*.008],[exitX,.55,z+i*.018],[exitX,.346,z+i*.021]],.031,6,C.rubber);
    g.tube([exitX,.348,z+i*.021],[exitX,.395,z+i*.021],.052,8,C.steelGrey,{caps:'b'});
  }
  bx(g,-1.188,1.414,.025,.028,.5,.414,C.txDark,'X');
  bx(g,-1.209,1.41,-.126,.032,.087,.015,C.black,'X');
  for(const z of [-.12,.14]){
    dial(g,-.959,1.959,z,.077,-1);
    g.path([[-.989,1.91,z],[-.991,1.78,z],[-1.033,1.73,z],[-1.033,1.677,z]],.011,5,C.txDark);
  }
  bx(g,.01,1.84,-.534,.273,.187,.016,C.silver,'Z');
  danger(g,-1.208,1.43,.048,.25,Math.PI/2);
  g.lathe([.76,2.249,-.08],up,[[.085,0],[.065,.038],[.062,.091],[.098,.095],[.095,.111],[0,.137]],10,C.txDark);
  g.tube([-.955,.79,-.327],[-1.21,.79,-.327],.044,8,C.steelGrey,{caps:'b'});
  g.tube([-1.13,.79,-.327],[-1.13,.908,-.327],.018,6,C.txDark);
  if(!lite) {
    const wheel=Array.from({length:11},(_,i)=>[-1.13+.064*Math.cos(i*Math.PI/5),.909,-.327+.064*Math.sin(i*Math.PI/5)]);
    g.path(wheel,.009,4,C.steelGrey);
    g.tube([-1.00,.79,-.327],[-1.019,.79,-.327],.050,6,C.rust);
    g.tube(wheel[0],wheel[5],.008,4,C.txDark);
  }
  for(const x of [-.709,.306]){
    g.tri([x-.011,2.183,-.530],[x+.009,2.183,-.530],[x+.004,2.112,-.530],0x979e9d);
  }
  g.tri([-.955,.789,-.348],[-.955,.70,-.331],[-.955,.79,-.314],0x848b87);
  g.tone((x,y)=>.91+.09*Math.min(y/1.5,1));
  return g;
}
export function transformer(ctx,detail,options={}) {
  return finish(ctx,'transformer',{paint:{geo:tank(detail==='low'),material:paint(ctx,detail)}},{w:3.2,l:2.4,h:3.1});
}

// Tessellate the entire tile before insetting each chip. This keeps joints narrow
// and gives an area-weighted albedo for the distant, untextured gravel surface.
function gravelTile(ctx) {
  return shared(ctx,'yard-stones',()=>{
    const n=51, random=rng(903), gap=[129,126,119], facets=[];
    const jitter=Array.from({length:n*n},()=>[(random()-.5)*.72,(random()-.5)*.72]);
    const corner=(x,y)=>{
      const [dx,dy]=jitter[(y%n)*n+x%n];
      return [x+dx,y+dy];
    };
    const linear=c=>((c/255+.055)/1.055)**2.4;
    const mean=gap.map(linear);
    function face(points,color){
      let twiceArea=0;
      for(let j=0;j<points.length;j++){
        const [x,y]=points[j], [u,v]=points[(j+1)%points.length];
        twiceArea+=x*v-y*u;
      }
      const weight=Math.abs(twiceArea)/(2*n*n);
      color.forEach((v,i)=>mean[i]+=weight*(linear(v)-linear(gap[i])));
      facets.push({points,color:'rgb('+color.join(',')+')'});
    }
    for(let y=0;y<n;y++) for(let x=0;x<n;x++){
      const corners=[corner(x,y),corner(x+1,y),corner(x+1,y+1),corner(x,y+1)];
      const cx=corners.reduce((sum,p)=>sum+p[0],0)/4, cy=corners.reduce((sum,p)=>sum+p[1],0)/4;
      const rim=corners.map(([u,v])=>[cx+.966*(u-cx),cy+.966*(v-cy)]);
      if(random()<.5) rim.push(rim.shift());
      const tone=Math.round(120+60*(random()+random())/2), buff=random()<.11;
      const color=[tone,Math.max(109,tone-(buff?7:4)),Math.max(103,tone-(buff?20:11))];
      face([rim[0],rim[1],rim[2]],color);
      face([rim[0],rim[2],rim[3]],color.map((v,i)=>Math.min([180,175,165][i],v+4)));
    }
    const avg=mean.map(v=>Math.round(255*(1.055*v**(1/2.4)-.055)));
    return {n,facets,gap,average:(avg[0]<<16)|(avg[1]<<8)|avg[2]};
  });
}
function gravelMaterial(ctx) {
  return shared(ctx,'yard-ballast',()=>{
    const {n,facets,gap}=gravelTile(ctx);
    const map=canvasTexture(ctx,(c,s)=>{
      c.fillStyle='rgb('+gap.join(',')+')'; c.fillRect(0,0,s,s);
      c.scale(s/n,s/n);
      for(const {points,color} of facets){
        const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
        const copies=vs=>Math.min(...vs)<0?[0,n]:Math.max(...vs)>n?[0,-n]:[0];
        c.fillStyle=color;
        for(const dx of copies(xs)) for(const dy of copies(ys)){
          c.beginPath(); c.moveTo(points[0][0]+dx,points[0][1]+dy);
          for(let j=1;j<points.length;j++) c.lineTo(points[j][0]+dx,points[j][1]+dy);
          c.fill();
        }
      }
    });
    return new ctx.THREE.MeshStandardMaterial({map,bumpMap:map,bumpScale:.003,roughness:1,vertexColors:true});
  });
}
function fenceMaterial(ctx,low) {
  return shared(ctx,'yard-weave-'+low,()=>{
    const map=canvasTexture(ctx,(c,s)=>{
      // Lighting along one side of each wire keeps the silver weave readable up close.
      const step=s/8;
      for(const slope of signs) for(let i=-8;i<=16;i++){
        for(const [off,weight,tint] of [[0,.087,'#78817f'],[-.017,.038,'#d2d5ce']]){
          c.strokeStyle=tint; c.lineWidth=weight*step; c.beginPath();
          c.moveTo(i*step+off*step,0); c.lineTo(i*step+slope*s+off*step,s); c.stroke();
        }
      }
    },{size:256});
    const props={map,transparent:true,depthWrite:false,side:ctx.THREE.DoubleSide,opacity:.83};
    return low?new ctx.THREE.MeshStandardMaterial(props):new ctx.THREE.MeshStandardMaterial({...props,roughness:.87});
  });
}

// ---- pad, fence, buckets: optional, all off by default because the real yard is a traced gravel area with a solid road-side wall ----
const PAD_LIFT = .06;                                  // top of the optional gravel inside its kerb
function pad(g,surface,low,average,{x0,x1,l}){
  const w=x1-x0, cx=(x0+x1)/2, hx=w/2-.15, hz=l/2-.15;
  for(const s of signs){
    bx(g,cx,.06,s*(l/2-.075),w,.12,.15,C.concrete,'y');
    bx(g,cx+s*(w/2-.075),.06,0,.15,.12,l-.3,C.concrete,'yzZ');
  }
  const nx=low?1:Math.round(w/2),nz=low?1:5;
  for(let i=0;i<nx;i++) for(let j=0;j<nz;j++) {
    const points=[[i,j+1],[i+1,j+1],[i+1,j],[i,j]].map(([u,v])=>[cx-hx+2*hx*u/nx,PAD_LIFT,-hz+2*hz*v/nz]);
    surface.quad(...points,low?average:0xffffff,points.map(([x,,z])=>[x/1.5,z/1.5]));
  }
  surface.tone((x,y)=>y===PAD_LIFT ? .985+(low?0:.015*Math.sin(x*.93)) : 1);
  for(const z of [-1.84,1.84]){
    const n=low?1:Math.round((w-1.2)/1.24);
    for(let i=0;i<n;i++) bx(g,cx+(w-1.2)*((i+.5)/n-.5),.08,z,(w-1.2)/n-.015,.048,.38,shade(C.concrete,.99+.025*Math.sin(i*2)),low?'yxX':'y');
  }
  if(!low) for(const s of signs)for(const e of signs){
    const x=cx+s*(w/2-1.08), z=e*(l/2-1.05);
    bx(g,x,.087,z,.46,.056,.46,C.steelGrey,'y');
    bx(g,x,.119,z,.404,.014,.404,C.plinth,'y');
    bx(g,x,.13,z,.094,.015,.024,C.steelGrey,'y');
  }
}
// Fence heights are above the kerbed gravel; the caller lifts them when the pad is present.
function perimeter(g,mesh,low,{x0,x1,l}) {
  const X0=x0+.19, X1=x1-.19, fz=l/2-.19, gx=(x0+x1)/2, count=len=>Math.max(1,Math.round(len/2.3));
  const sides=[[[X0,-fz],[gx-1.52,-fz]],[[gx+1.52,-fz],[X1,-fz]],[[X1,-fz],[X1,fz]],[[X1,fz],[X0,fz]],[[X0,fz],[X0,-fz]]];
  const out=(x,z)=>[x===X1?1:x===X0?-1:0, z===fz?1:z===-fz?-1:0];
  const posts=new Set();
  function panel(a,b,bottom,top) {
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    mesh.quad([a[0],bottom,a[1]],[b[0],bottom,b[1]],[b[0],top,b[1]],[a[0],top,a[1]],0xffffff,
      [[0,0],[len/.4,0],[len/.4,(top-bottom)/.4],[0,(top-bottom)/.4]]);
  }
  for(const [a,b] of sides) {
    const n=count(Math.hypot(b[0]-a[0],b[1]-a[1]));
    const at=(t,h)=>[a[0]+(b[0]-a[0])*t,h,a[1]+(b[1]-a[1])*t];
    panel(a,b,.085,2.04);
    for(const h of low?[2.045]:[.095,2.045])g.tube(at(0,h),at(1,h),.021,low?3:6,C.galv);
    if(!low) {
      for(const t of [0,1]) g.tube(at(t,1.74),at(t===0?.7/n:1-.7/n,.11),.023,5,C.galvDark);
      for(let i=1;i<=3;i++) {
        const side=[0,1].map(k=>a[k]===b[k]?Math.sign(a[k]-(k?0:gx)):0);
        const tip=t=>{
          const p=at(t,2.06+i*.082), e=t?b:a, o=Math.abs(e[1])===fz&&(e[0]===X0||e[0]===X1)?out(...e):side;
          return [p[0]+o[0]*i*.041,p[1],p[2]+o[1]*i*.041];
        };
        g.tube(tip(0),tip(1),.006,3,C.galvDark);
      }
    }
    for(let i=0;i<=n;i++){
      const [x,,z]=i===n?[b[0],0,b[1]]:at(i/n,0), key=x.toFixed(2)+','+z.toFixed(2);
      if(posts.has(key))continue;
      posts.add(key);
      if(low)g.tube([x,0,z],[x,2.32,z],.034,3,C.galv);
      else{
        const [ox,oz]=out(x,z);
        g.steel([x,.007,z],[x,2.06,z],'L',.057,.057,.006,C.galv);
        g.steel([x,2.055,z],[x+ox*.125,2.312,z+oz*.125],'flat',0,.043,.012,C.galv);
        bx(g,x,.045,z,.144,.09,.146,C.plinth,'y');
      }
    }
  }
  const z=-fz;
  for(const s of signs) {
    const a=gx+.022*s,b=gx+1.481*s;
    for(const x of [a,b])bx(g,x,1.07,z,.048,1.98,.055,C.galv,low?'yY':'y');
    for(const h of [.106,2.038])bx(g,(a+b)/2,h,z,1.46,.046,.055,C.galv,low?'xX':'');
    panel([a,z],[b,z],.124,2.015);
    if(!low){
      g.steel([b,.13,z+.027],[a,2.01,z+.027],'flat',.035,.038,.014,C.galvDark);
      for(const h of [.35,1.80]) g.tube([gx+1.50*s,h,z],[gx+1.50*s,h+.091,z],.029,8,C.steelGrey,{caps:'ab'});
    }
  }
  if(low){ const p=(x,y)=>[gx+x,y,z-.02]; g.quad(p(.675,1.41),p(.485,1.41),p(.485,1.59),p(.675,1.59),C.dangerYellow); return; }
  bx(g,gx,1.09,z-.046,.24,.042,.031,C.steelGrey);
  g.tube([gx+.057,.035,z-.039],[gx+.057,.40,z-.039],.011,6,C.steelGrey);
  bx(g,gx+.58,1.50,z,.25,.031,.068,C.galv);
  danger(g,gx+.58,1.50,z-.039,.19);
}
function bucketStand(g,low,cx,z){
  const legs=[-.735,.735].map(d=>cx+d), at=i=>cx-.4995+i*.333;
  if(low){
    const strip=(a,b,y0,y1,inset,color)=>{
      const q=[[a,y0,z],[b,y0,z],[b+inset,y1,z],[a-inset,y1,z]];
      g.quad(...q,color); g.quad(...q.reverse(),color);
    };
    for(const x of legs) strip(x-.025,x+.025,0,1.09,0,rackRed);
    strip(cx-.765,cx+.765,1.07,1.12,0,rackRed);
    for(let i=0;i<4;i++){ strip(at(i)-.072,at(i)+.072,.694,.939,.045,bucketRed); strip(at(i)-.01,at(i)+.01,.939,1.08,0,C.steelGrey); }
    return;
  }
  for(const x of legs){
    bx(g,x,.04,z,.20,.08,.20,C.plinth,'y');
    g.steel([x,.08,z],[x,1.12,z],'L',.04,.04,.006,rackRed);
  }
  bx(g,cx,1.091,z,1.51,.045,.046,rackRed);
  for(let i=0;i<4;i++){
    const x=at(i);
    g.lathe([x,.692,z],up,[[.04,0],[.096,.051],[.119,.22],[.12,.237],[.109,.237],[.098,.176]],12,bucketRed,
      {hexes:[rackRed,bucketRed,rackRed,0x734039,0x502d28]});
    g.tube([x,.865,z],[x,.868,z],.099,10,0x4a322b,{caps:'b'});
    g.path(Array.from({length:7},(_,j)=>[x+.117*Math.cos(j*Math.PI/6),.922+.169*Math.sin(j*Math.PI/6),z]),.007,4,C.steelGrey);
  }
}

// ---- gantry and bay equipment ----
// Proportions measured from the road view of April 2026 (_work/notes/newer-buildings.md, section 6), scaled so the top is 7 m:
// bays about 6.0 m each, width about 4.65 m, second level 3.2 m below the top, both side beams running 1.5 m past the line end.
// -Z is the road side, -X the end where the line arrives. Origin: ground level, middle of the six columns.
export const SWITCHYARD_DEFAULTS = {bays:2,bayLength:6,width:4.65,height:7,fence:false,pad:false,buckets:false,transformer:true};
/** What no picture of the site confirms. Also written to userData.assumed of the paint geometry. */
export const SWITCHYARD_ASSUMED = {transformer:'main transformer: type, size and position assumed, not identified in any view'};
const OVERHANG=1.5, COL=.15, FLANGE=.125, BEAM=.125, BEAM_B=.065;
const stripGreen=0x4a8760;
const phaseColour=i=>[0x2c6590,0xcb963c,0xa53c37][i+1]; // blue on the road side, yellow, red
const pairX=FLANGE/2+BEAM_B/2;

function foot(g,x,z,low){
  bx(g,x,.045,z,.5,.15,.5,C.concrete,'y');
  if(low)return;
  bx(g,x,.133,z,.298,.029,.30,C.galvDark,'y');
  for(const i of signs)for(const k of signs)
    g.tube([x+i*.109,.146,z+k*.111],[x+i*.109,.174,z+k*.111],.021,4,C.steelGrey,{caps:'b'});
}
function gantrySteel(g,low,{xs,hw,H,y2}) {
  const n=xs.length-1, x0=xs[0], xn=xs[n], side=hw+COL/2+BEAM_B/2;
  // Channel beams: `back` (+1/-1) is the side of the web, bearing on the column.
  const alongX=(a,b,y,z,back)=>low?g.steel([a,y,z],[b,y,z],'flat',0,BEAM_B,BEAM,steel)
    :g.steel([back>0?a:b,y,z],[back>0?b:a,y,z],'C',BEAM,BEAM_B,.007,steel);
  const alongZ=(x,y,back,d=BEAM,e=hw+COL/2-.002)=>g.steel([x,y,back<0?-e:e],[x,y,back<0?e:-e],'C',d,BEAM_B,.007,steel);
  const pair=(x,y,d)=>low?g.steel([x,y,-hw],[x,y,hw],'flat',0,.215,d,steel):signs.forEach(s=>alongZ(x+s*pairX,y,-s,d));
  xs.forEach((x,i)=>{
    for(const s of signs){
      const z=s*hw, top=H-BEAM;
      foot(g,x,z,low);
      if(low) g.steel([x,.12,z],[x,top,z],'flat',0,FLANGE,COL,steel);
      else {
        g.steel([x,.147,z],[x,top-.012,z],'I',COL,FLANGE,.009,steel);
        bx(g,x,top-.006,z,.17,.012,.19,C.galvDark);
        for(const dx of signs) for(const y of [y2-.035,y2+.035]) g.tube([x+dx*.045,y,s*(side-.026)],[x+dx*.045,y,s*(side-.012)],.014,4,C.steelGrey,{caps:'b'});
      }
      // Painted earthing flat on the road face, on every road-side column but the last.
      if(s<0 && i<n) {
        const zf=-hw-COL/2-.005, runs=low?[[.12,top]]:[[.14,y2-BEAM/2],[y2+BEAM/2,top-.02]];
        for(const [a,b] of runs) bx(g,x,(a+b)/2,zf-(low?.008:0),.052,b-a,.012+(low?.016:0),stripGreen,'ZyY');
      }
    }
    // Cross members, bolted to the column flanges: pairs carry equipment, the inner top beam is single.
    if(i===0||i===n) pair(x,H-BEAM-.057,.11);
    else if(low) pair(x,H-BEAM-.057,.11);
    else alongZ(x+pairX,H-BEAM-.057,-1,.11);
    pair(x,y2,BEAM);
    if(i>0&&i<n) bx(g,x-.09,y2+BEAM/2+.006,0,.055,.012,hw*2-.36,stripGreen,'y');
  });
  for(const s of signs) {
    alongX(x0-OVERHANG,xn+.13,y2,s*side,-s);
    alongX(x0-.13,xn+.13,H-BEAM/2,s*hw,-s);
    // Raking strut under the overhanging beam, on a clamp plate at the column.
    const z=s*(hw+COL/2+.032), a=[x0-.03,y2-1.16,z], b=[x0-.95,y2-BEAM/2+.01,z];
    if(low) g.steel(a,b,'flat',0,.05,.06,steel,{caps:false});
    else {
      g.steel(a,b,'L',.06,.06,.007,steel);
      bx(g,x0-.05,y2-1.17,s*(hw+COL/2+.006),.34,.075,.012,C.galvDark);
      bx(g,x0-.93,y2-BEAM/2-.006,s*(hw+COL/2+.032),.2,.012,.07,C.galvDark);
    }
  }
  for(const dx of [-.13,.13]) {
    const x=x0-OVERHANG+.17+dx, y=y2+BEAM/2+.04;
    if(low) { if(dx<0) g.steel([x+.13,y,-side],[x+.13,y,side],'flat',0,.26,.075,steel); }
    else g.steel([x,y,-side-.03],[x,y,side+.03],'C',.08,.05,.006,steel);
  }
}
function sag(g,a,b,drop,low,col=C.conductor,r=.009,lite=false){
  const n=low?(lite?1:2):6, pts=[];
  for(let i=0;i<=n;i++){
    const t=i/n;
    pts.push(a.map((v,j)=>v+(b[j]-v)*t-(j===1?4*drop*t*(1-t):0)));
  }
  g.path(pts,low?r*1.25:r,low||lite?3:4,col);
}
/** Porcelain post with a metal cap; `band` paints the cap and a collar in the phase colour. Returns the height of its terminal. */
function post(g,low,[x,y,z],h,r,sheds,{dir=up,band=0,sides=6}={}){
  const end=k=>[x+dir[0]*k,y+dir[1]*k,z+dir[2]*k];
  if(low){ g.tube([x,y,z],end(h+.04),r*.78,4,shade(C.porcelain,1.12),{caps:'b'}); return y+h+.05; }
  insulator(g,[x,y,z],dir,h,r,sheds,sides,C.porcelain,true);
  g.tube(end(h-.006),end(h+.045),r*.55,sides,band||C.silver,{caps:'b'});
  return y+h+.05;
}
/** Oil-filled measuring unit: porcelain body under a grey drum with a wider lid. Returns the drum's terminal height. */
function measuringUnit(g,low,x,y,z,{h=.36,r=.13,drum=.35,sheds=5}={}){
  if(low){
    g.tube([x,y,z],[x,y+.08+h,z],r*.8,4,shade(C.porcelain,1.12));
    g.tube([x,y+.08+h,z],[x,y+.08+h+drum,z],r*1.18,6,C.txGrey,{caps:'b'});
    return y+.08+h+drum*.62;
  }
  bx(g,x,y+.04,z,.29,.08,.27,C.galvDark,'y');
  insulator(g,[x,y+.078,z],up,h,r,sheds,8,C.porcelain,true);
  const b=y+.076+h, R=r*1.15;
  g.lathe([x,b,z],up,[[.04,0],[R,0],[R,drum-.045],[R+.032,drum-.045],[R+.032,drum],[.05,drum+.022],[0,drum+.022]],12,0,
    {hexes:[C.txDark,C.txGrey,C.txDark,C.steelGrey,C.txGrey,C.txGrey]});
  for(const s of signs) bx(g,x+s*(R+.02),b+drum*.62,z,.075,.03,.06,C.silver);
  return b+drum*.62;
}
function isolator(g,low,x,{hw,y2,phase,lite}) {
  const base=y2+BEAM/2, yp=base+.075; let top=0;
  for(const i of phases){
    const z=i*phase, col=phaseColour(i);
    bx(g,x,base+.0375,z,1.14,.075,.10,C.galvDark,low?'y':'');
    for(const s of signs) top=post(g,low,[x+s*.47,yp,z],.50,.098,lite?5:6,{band:col});
    bx(g,x,top+.012,z,1.02,.036,.042,bladeMetal);
    if(low) continue;
    for(const s of signs) {
      bx(g,x+s*.47,top+.008,z,.10,.055,.075,C.silver);
      if(!lite) g.path([[x+s*.36,top+.026,z],[x+s*.29,top+.15,z],[x+s*.21,top+.20,z]],.008,4,C.silver);
    }
    g.tube([x+.24,yp+.05,z],[x+.24,top,z],.016,6,C.galvDark);
    g.tube([x+.24,yp-.02,z],[x+.24,yp+.06,z],.034,8,C.steelGrey,{caps:'b'});
  }
  if(low) return top;
  // Gang shaft and down-rod to the handle on the yard-side column.
  const zc=hw-COL/2-.06;
  g.tube([x+.24,yp+.03,-phase],[x+.24,yp+.03,zc],.022,7,C.galv,{caps:'ab'});
  g.tube([x+.24,yp+.03,zc-.02],[x+.24,1.18,zc-.02],.016,6,C.galv);
  for(const y of [y2-.75,1.75]) bx(g,x+.15,y,zc-.005,.22,.03,.05,C.galvDark);
  bx(g,x+.19,1.05,zc-.02,.20,.32,.15,C.steelGrey);
  g.path([[x+.27,1.06,zc-.09],[x+.27,1.06,zc-.15],[x+.27,.80,zc-.15]],.012,5,C.black);
  return top;
}
/** Outdoor breaker: pale steel cabinet on a stool, two rows of splayed porcelain bushings. Returns the terminals of both rows. */
function breaker(g,low,x,top,sheds) {
  const w=1.06,l=1.36,h=1.26,y=top-h/2, half=top-h, ends={a:[],b:[]};
  for(const sx of signs) {
    bx(g,x+sx*.36,.045,0,.26,.15,1.5,C.concrete,'y');
    for(const sz of signs) {
      if(low) bx(g,x+sx*.36,(half+.12)/2,sz*.56,.07,half-.12,.07,C.galvDark,'yY');
      else {
        g.steel([x+sx*.36,.12,sz*.56],[x+sx*.36,half+.01,sz*.56],'L',.07,.07,.007,C.galv);
        bx(g,x+sx*.36,.128,sz*.56,.15,.016,.15,C.galvDark,'y');
      }
    }
    if(!low) g.steel([x+sx*.36,.3,-.53],[x+sx*.36,half-.1,.53],'flat',0,.04,.008,C.galv);
  }
  bx(g,x,y,0,w,h,l,C.enclosure);
  bx(g,x,top+.012,0,w+.05,.03,l+.05,C.txGrey,low?'y':'');
  for(const s of signs) for(const i of phases) {
    const dir=[s*.17,.98,i*.07], len=Math.hypot(...dir), d=dir.map(v=>v/len), p=[x+s*.25,top+.026,i*.42];
    if(!low) g.tube(p,p.map((v,k)=>v+d[k]*.035),.125,10,C.txDark,{caps:'b'});
    post(g,low,p,.80,.108,sheds,{dir:d,sides:7});
    const tip=p.map((v,k)=>v+d[k]*.86);
    if(!low) g.tube(p.map((v,k)=>v+d[k]*.84),tip,.02,6,C.copper,{caps:'b'});
    ends[s<0?'a':'b'].push(tip);
  }
  if(low) return ends;
  // Road-side door: fold lines, handle, viewing window, louvre, warning plate.
  const z=-l/2, f=(px,py,pw,ph,pd,col)=>bx(g,x+px,y+py,z-pd/2,pw,ph,pd,col,'Z');
  f(0,0,w-.07,h-.08,.010,C.galvDark); f(0,0,w-.095,h-.105,.022,C.enclosure);
  f(-.33,-.02,.03,.14,.05,C.black); f(.10,.39,.26,.17,.028,C.steelGrey); f(.10,.39,.21,.12,.032,0x3b464a);
  for(let i=0;i<5;i++) f(.05,-.50+i*.045,.36,.014,.030,C.galvDark);
  danger(g,x+.10,y+.10,z-.030,.20);
  for(const s of signs) bx(g,x,y+s*(h/2-.05),l/2+.006,w-.08,.02,.012,C.galvDark,'z');
  g.path([[x+.30,half+.02,.30],[x+.30,half-.25,.32],[x+.30,.02,.36]],.032,7,C.rubber);
  g.path([[x+.18,half+.02,.30],[x+.18,half-.25,.32],[x+.18,.02,.36]],.024,7,C.rubber);
  return ends;
}
/** Three current transformers on a low steel stool, used when no transformer stands in the last bay. */
function transformerStool(g,low,x,top) {
  for(const s of signs) {
    foot(g,x,s*.62,low);
    if(low) bx(g,x,(top+.12)/2,s*.62,.11,top-.12,.11,C.galv,'yY');
    else g.steel([x,.147,s*.62],[x,top-.08,s*.62],'I',.11,.10,.007,C.galv);
  }
  bx(g,x,top-.04,0,.42,.08,1.62,C.galv);
  bx(g,x-.215,top-.04,0,.012,.05,1.62,stripGreen,'X');
  return phases.map(i=>[x,measuringUnit(g,low,x,top,i*.54,{h:.38,r:.105,drum:.27}),i*.54]);
}
function equipment(g,low,L) {
  const {xs,H,y2,phase,lite,transformer:withTransformer}=L, n=xs.length-1, x0=xs[0], xn=xs[n], base=y2+BEAM/2;
  const first=isolator(g,low,x0,L); isolator(g,low,xn,L);
  const xc=x0-OVERHANG+.17, xm=n>1?xs[n-1]:null, xb=xm===null?x0+1.75:xm+1.6, xt=xb+2.45;
  const {a,b}=breaker(g,low,xb,y2-1.0,lite?6:8);
  const cts=withTransformer?null:transformerStool(g,low,xb+2.05,y2-.95);
  const wire=(p,q,drop,col,r)=>sag(g,p,q,drop,low,col,r,lite);
  for(const i of phases) {
    const z=i*phase, col=phaseColour(i), k=i+1;
    // Line end: suspension string, arrester on the overhanging beams, isolator.
    const ys=H-BEAM-.112;
    if(low) g.tube([x0,ys-.62,z],[x0,ys+.02,z],.078,4,shade(C.porcelain,1.12),{caps:'a'});
    else {
      bx(g,x0,ys+.005,z,.24,.014,.09,C.galvDark);
      g.tube([x0,ys-.09,z],[x0,ys,z],.02,6,C.galvDark);
      insulator(g,[x0,ys-.61,z],up,.53,.098,6,6,C.porcelain,true);
      g.tube([x0,ys-.68,z],[x0,ys-.60,z],.032,7,C.silver,{caps:'a'});
    }
    const ya=base+.08;
    if(low) { g.tube([xc,ya,z],[xc,ya+.66,z],.125,5,shade(C.porcelain,1.12)); g.tube([xc,ya+.66,z],[xc,ya+.80,z],.19,6,C.txGrey,{caps:'b'}); }
    else {
      bx(g,xc,ya+.05,z,.34,.10,.30,C.txGrey,'y');
      insulator(g,[xc,ya+.098,z],up,.54,.155,6,8,C.porcelain,true);
      g.lathe([xc,ya+.636,z],up,[[.04,0],[.165,0],[.165,.075],[.215,.075],[.215,.115],[.05,.14],[.03,.14],[.03,.215],[0,.215]],12,0,
        {hexes:[C.txDark,C.txGrey,C.txDark,C.steelGrey,C.txGrey,C.silver,C.silver,C.silver]});
    }
    const ar=[xc,ya+.84,z];
    wire([x0,ys-.66,z],ar,.10); wire(ar,[x0-.47,first+.02,z],.05);
    // Coloured busbars to the measuring units on the inner frame, then covered cables through the breaker.
    let from=[x0+.47,first+.02,z];
    if(xm!==null) {
      const y=measuringUnit(g,low,xm,base+.01,z);
      for(let q=1;q<n-1;q++) post(g,low,[xs[q],base,z],y-base-.07,.085,5);
      g.tube(from,[xm-.17,y,z],low?.024:.019,low?3:7,col);
      from=[xm+.17,y,z];
    }
    wire(from,a[k],.16,col,.016);
    const inner=[xn-.47,first+.02,z], out=b[k];
    if(withTransformer) { wire(out,[xt-.328,2.86,i*.478],.17,col,.016); wire(out,inner,.12,col,.016); }
    else { const [cx,cy,cz]=cts[k]; wire(out,[cx-.14,cy,cz],.12,col,.016); wire([cx+.14,cy,cz],inner,.10,col,.016); }
    // Far end: upright posts on the top beam with thin droppers to the isolator.
    const yt=post(g,low,[xn,H-BEAM-.002,z],.33,.072,5,{sides:6});
    const drop=[[xn,yt-.01,z],[xn+.17,yt+.02,z],[xn+.24,yt-.22,z],[xn+.30,H-1.3,z],[xn+.47,first+.02,z]];
    g.path(low?[drop[0],drop[2],drop[4]]:drop,low?.010:.008,low?3:5,C.conductor);
  }
  if(withTransformer) g.add(tank(low,lite),xt,0,0,Math.PI/2);
}
/**
 * Two-bay gantry with its equipment. Options (SWITCHYARD_DEFAULTS): bays, bayLength (5.6 m or more with the transformer), width,
 * height (top of the steel above local ground, 6 or more), transformer (assumed, see SWITCHYARD_ASSUMED), pad, fence, buckets.
 * Without pad and fence only footings touch the ground, so the yard surface and wall can follow the traced outline.
 */
export function switchyard(ctx,detail,options={}) {
  const o={...SWITCHYARD_DEFAULTS};
  for(const k in o) if(options[k]!==undefined) o[k]=options[k];
  const bays=Math.max(1,Math.round(o.bays)), hw=o.width/2, H=o.height;
  const L={xs:Array.from({length:bays+1},(_,i)=>(i-bays/2)*o.bayLength),hw,H,y2:H*(3.8/7),phase:o.width/4,transformer:o.transformer,lite:o.fence};
  const low=detail==='low', make=()=>low?new DistantGeo():new Geo(), g=make(), gravel=low?g:new Geo(), mesh=new Geo(), lift=o.pad?PAD_LIFT:0;
  const yard={x0:L.xs[0]-OVERHANG-1.2,x1:L.xs[bays]+1.7,l:o.width+4.35};
  const body=make();
  gantrySteel(body,low,L);
  equipment(body,low,L);
  const fenced=new Geo();
  if(o.fence) perimeter(body,fenced,low,yard);
  if(o.buckets) bucketStand(body,low,(yard.x0+yard.x1)/2-2.9,-yard.l/2+.86);
  g.add(body,0,lift,0); mesh.add(fenced,0,lift,0);
  if(o.pad) pad(g,gravel,low,gravelTile(ctx).average,yard);
  const wide=o.pad||o.fence;
  const item=finish(ctx,'switchyard',{
    paint:{geo:g,material:paint(ctx,detail)},
    gravel:low||!o.pad?null:{geo:gravel,material:gravelMaterial(ctx),castShadow:false},
    mesh:o.fence?{geo:mesh,material:fenceMaterial(ctx,low),castShadow:false,receiveShadow:false}:null
  },{w:wide?yard.x1-yard.x0:L.xs[bays]-L.xs[0]+OVERHANG+.6,l:wide?yard.l:o.width+.5,h:H+.27+lift});
  if(o.transformer) item.parts[0].geometry.userData.assumed=[SWITCHYARD_ASSUMED.transformer];
  return item;
}
