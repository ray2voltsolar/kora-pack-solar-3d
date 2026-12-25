import {Bag, FINISH as F, dusty, finishItem} from './vehicles-mats.js';
import {cars, mix, steps, profile, surface} from './vehicles-cars-shape.js';
import {fitWheels, dressEnds} from './vehicles-cars-fittings.js';

const black=[.017,.021,.024],chrome=[.49,.53,.54],seal=[.009,.013,.016];
export function buildCar(ctx,{item='saloon',detail='high',color}={}) {
  const s=cars[item], high=detail!=='low', suv=item==='suv', sal=item==='saloon', T=ctx.THREE;
  const paint=new Bag(T), trim=new Bag(T), glass=new Bag(T), base=color||s.color;
  const dustyPaint=dusty(base,{amount:sal?.045:.095,top:.45});
  function body(x,y,z){
    const t=(y-s.sill)/(belt(z)-s.sill);
    const side=Math.max(0,Math.min(1,(Math.abs(x)/W-.78)/.16));
    const shade=1-side*(.09*Math.exp(-((t-.22)**2)/.027)+.045*Math.exp(-((t-.72)**2)/.016))-.08*Math.max(0,1-t)**2;
    return dustyPaint(x,y,z).map(v=>v*shade);
  }
  const L=s.length/2,W=s.width/2, first=-L+(sal?.43:suv?.32:.355),last=L-.32, cab=s.cabin;
  const belt=z=>profile(s.shoulder,z);
  const arch=s.tyre+(suv?.052:.034);
  // The bare pressing without its creases. Flank shading follows this one: four
  // rows of vertices cannot carry the creases where they bend round an arch.
  const soft=(z,y)=>{
    const t=(y-s.sill)/(belt(z)-s.sill);
    const end=Math.max(0,1-Math.min(z-first,last-z)/.48);
    const hip=Math.exp(-Math.min(...s.wheels.map(a=>(z-a)**2))/.22);
    return W-.012-.096*(1-t)**3-.048*t**8-.016*end**2+.012*hip;
  };
  const width=(z,y)=>{
    const t=(y-s.sill)/(belt(z)-s.sill);
    const lower=.25+.13*(z-first)/(last-first);
    return soft(z,y)-.024*Math.exp(-((t-lower-.115)**2)/.014)
      +.014*Math.exp(-Math.abs(t-lower)/.084)
      +.017*Math.exp(-Math.abs(t-.81)/.098);
  };
  const flank=(side,z,y,off=0)=>[side*(width(z,y)+off),y,z];
  const endPoint=(rear,u,y,off=0)=>{
    const dir=rear?1:-1, z=rear?last:first, t=(y-s.sill)/(belt(z)-s.sill);
    // Parameterise a half bumper by travel along the plan outline. A shallow
    // bow across the face meets a quarter ellipse tangent to the wing.
    const v=Math.abs(u), split=rear?.61:.54;
    const q=Math.min(v/split,1), a=Math.max(0,(v-split)/(1-split))*Math.PI/2;
    const w=width(z,y), radius=rear?.25:suv?.25:.35;
    const x=(w-radius)*q+radius*Math.sin(a);
    const depth=rear?L-last:L+first, crown=.064;
    const reach=(depth-crown)*Math.cos(a)+crown*(1-q*q);
    const tuck=(sal?.040:.015)*Math.max(0,1-t/.11)**2;
    const roll=tuck*Math.cos(a)+.065*(t-.49)**2*4*(1-Math.sin(a))**2;
    const pocket=rear?.016*Math.exp(-((v/.237)**6+((t-.55)/.10)**6)):0;
    const yp=mix(s.sill,belt(z+dir*reach),t);
    return [Math.sign(u)*(x+(off-tuck)*Math.sin(a)*Math.cos(a)),yp,z+dir*(reach-roll-pocket+off*Math.cos(a))];
  };
  const range=(lo,hi,n)=>steps(n).map(t=>mix(lo,hi,t));
  const skinRows=high?[0,.085,.36,.81,1]:[0,.53,1];
  const sideRows=high?[0,.36,.81,1]:skinRows;
  const count=high?14:3;
  const ends=[first,last].map((z,k)=>skinRows.map(t=>steps(count).map(u=>
    endPoint(Boolean(k),u,mix(s.sill,belt(z),t)))));
  if(high)for(const rows of ends)rows[1][count]=rows[0][count].map((v,k)=>mix(v,rows[2][count][k],skinRows[1]/sideRows[1]));
  // Barycentric attachment to the actual triangles, including the far LOD.
  function fascia(rear,u,y,off=0){
    const v=Math.min(1,Math.abs(u)),i=Math.min(count-1,Math.floor(v*count));
    const side=u<0?-1:1,h=belt(rear?last:first)-s.sill,t=(y-s.sill)/h;
    let j=1;
    while(j<skinRows.length-1 && skinRows[j]<t)j++;
    const ft=(t-skinRows[j-1])/(skinRows[j]-skinRows[j-1]),fu=v*count-i;
    const grid=ends[Number(rear)],a=grid[j-1][i],b=grid[j-1][i+1],c=grid[j][i],d=grid[j][i+1];
    let p;
    if(rear){
      p=a.map((x,k)=>ft+fu<=1?x+(b[k]-x)*fu+(c[k]-x)*ft:
        d[k]+(c[k]-d[k])*(1-fu)+(b[k]-d[k])*(1-ft));
    }else{
      const mid=ft>fu?c:b;
      p=a.map((x,k)=>x+(mid[k]-x)*Math.abs(ft-fu)+(d[k]-x)*Math.min(ft,fu));
    }
    const split=rear?.61:.54,angle=Math.max(0,(v-split)/(1-split))*Math.PI/2;
    p[0]=side*(p[0]+off*Math.sin(angle));p[2]+=(rear?1:-1)*off*Math.cos(angle);
    return p;
  }
  function rowY(z,floor,t){
    const top=belt(z), rise=(floor-s.sill)/(top-s.sill);
    if(t===0 || t===1)return mix(floor,top,t);
    // Keep swage elevations aligned around the arch. Compress the lower
    // intervals progressively where the wheel opening consumes the flank.
    const f=t+rise*(1-t)**3;
    return mix(s.sill,top,Math.max(f,rise+(1-rise)*t*.66));
  }
  let cursor=first;
  const stations=[{z:first,y:s.sill}];
  for(const axle of s.wheels){
    const start=axle-arch;
    for(const z of range(cursor,start-.013,high && start-cursor>.16?4:1).slice(1))stations.push({z,y:s.sill});
    const n=high?26:5;
    for(let i=0;i<=n;i++){
      const a=Math.PI*i/n;
      stations.push({z:axle-arch*Math.cos(a),y:s.tyre+arch*Math.sin(a),well:axle});
    }
    cursor=axle+arch+.013; stations.push({z:cursor,y:s.sill});
  }
  for(const z of range(cursor,last,high && last-cursor>.16?4:1).slice(1))stations.push({z,y:s.sill});
  const insideWheel=W-.025-s.tread-.012;
  const deckJoints=new Map();
  const jointKey=p=>p.map(v=>Math.round(v*1e5)).join(",");
  for(const side of [-1,1]){
    const skin=sideRows.map(t=>stations.map(({z,y})=>flank(side,z,rowY(z,y,t))));
    function bodyPatch(rows,reverse){
      const edge=rows.at(-1),start=paint.p.length/3+(rows.length-1)*edge.length;
      surface(paint,rows,body,0,reverse);
      edge.forEach((p,i)=>deckJoints.set(jointKey(p),3*(start+i)));
    }
    const skinStart=paint.n.length;
    bodyPatch(skin,side<0);
    // Normals come from the pressing itself: differences along the sheared rows
    // beside the wheel openings would show as dents.
    skin.flat().forEach(([,y,z],i)=>{
      const e=.016,dy=(soft(z,Math.min(y+e,belt(z)))-soft(z,y-e))/(Math.min(y+e,belt(z))-y+e);
      const dz=(soft(Math.min(z+e,last),y)-soft(Math.max(z-e,first),y))/(Math.min(z+e,last)-Math.max(z-e,first));
      const len=Math.hypot(1,dy,dz);
      paint.n[skinStart+3*i]=side/len;paint.n[skinStart+3*i+1]=-dy/len;paint.n[skinStart+3*i+2]=-dz/len;
    });
    for(const rear of [false,true]){
      const rows=ends[Number(rear)].map((row,j)=>row.map(([x,y,z],i)=>{
        // The last meridian meets the same pressed flank as the wing.
        if(high && i===count && j===1){
          const a=skin[0][rear?stations.length-1:0],b=skin[1][rear?stations.length-1:0];
          return a.map((v,k)=>mix(v,b[k],skinRows[1]/sideRows[1]));
        }
        return [side*x,y,z];
      }));
      bodyPatch(rows,rear!==(side<0));
    }
    if(suv){
      for(const [a,b] of [[first,s.wheels[0]-arch],[s.wheels[0]+arch,s.wheels[1]-arch],[s.wheels[1]+arch,last]]){
        surface(trim,[.001,.13].map(d=>range(a,b,high?2:1).map(z=>flank(side,z,s.sill+d,.007))),black,F.plastic,side<0);
      }
    }
    for(const axle of s.wheels){
      const arc=stations.filter(p=>p.well===axle);
      const rings=[[-s.tread-.042,0],[suv?.016:.002,0],[suv?.016:.004,suv?.034:.012]];
      const lip=(high?rings:[rings[0],rings[1]]).map(([off,d])=>arc.map(p=>{
        const z=p.z+d*(p.z-axle)/arch,y=p.y+d*(p.y-s.tyre)/arch;
        return flank(side,z,y,off);
      }));
      for(const p of lip[0])p[0]=side*insideWheel;
      // The inner wall shares its upper edge with the arch liner. Its foot
      // lands on the floor pan. Short end walls seal the vertical arch feet.
      const inner=lip[0],base=trim.p.length/3;
      const foot=p=>[p[0],s.sill,p[2]];
      for(const p of [foot(inner[0]),...inner,foot(inner.at(-1))]){
        trim.p.push(...p);trim.c.push(...black);trim.n.push(side,0,0);trim.u.push(.0625,.5);
      }
      for(let i=1;i<=inner.length;i++)trim.i.push(base,base+i+(side<0?1:0),base+i+(side<0?0:1));
      for(const idx of [0,arc.length-1]){
        const [x,y,z]=lip[1][idx], xi=side*insideWheel;
        surface(trim,[[[xi,s.sill,z],[x,s.sill,z]],[[xi,y,z],[x,y,z]]],black,F.plastic,(idx===0)===(side>0));
      }
      surface(trim,lip.slice(0,2),black,F.rubber,side<0);
      if(high)surface(suv?trim:paint,lip.slice(1),suv?black:body,0,side<0);
    }
  }
  // Locate fittings on the actual triangulated flank, including over the arches.
  function mounted(side,z,y,offset=0){
    let j=1;
    while(j<stations.length-1 && stations[j].z<z)j++;
    const a=stations[j-1],b=stations[j],f=Math.max(0,Math.min(1,(z-a.z)/(b.z-a.z)));
    const sample=(p,t)=>rowY(p.z,p.y,t);
    let n=1;while(n<sideRows.length-1 && mix(sample(a,sideRows[n]),sample(b,sideRows[n]),f)<y)n++;
    const lo=sideRows[n-1],hi=sideRows[n],diag=mix(sample(a,lo),sample(b,hi),f);
    const x=(p,v)=>width(p.z,sample(p,v));
    let w=mix(x(a,lo),x(b,hi),f);
    if(y>diag)w+=(y-diag)*(x(a,hi)-x(a,lo))/(sample(a,hi)-sample(a,lo));
    else w+=(y-diag)*(x(b,hi)-x(b,lo))/(sample(b,hi)-sample(b,lo));
    return [side*(w+offset),y,z];
  }
  function deck(z,u){
    const d=z<0?(z-first)/(cab[0][0]-first):(last-z)/(last-cab[5][0]);
    const factor=Math.min(1,Math.max(0,1-d))**2, rear=z>0,dir=rear?1:-1;
    const edge=endPoint(rear,u,belt(rear?last:first));
    const edgeZ=edge[2];
    const swage=(z<0?.016:.007)*Math.exp(-((Math.abs(u)-.69)**2)/.012)*Math.sin(Math.min(1,Math.max(0,d))*Math.PI);
    const crown=mix(rear?s.crown[1]:s.crown[0],.067,Math.min(1,d));
    const anchor=rear?last:first;
    const roll=Math.sin(Math.min(1,Math.max(0,d)/.14)*Math.PI/2);
    return [u*width(z,belt(z))+factor*(edge[0]-u*width(anchor,belt(anchor))),
      belt(z)+factor*(edge[1]-belt(anchor))+(1-u**6)*crown*roll+swage,z+factor*(edgeZ-anchor)+(rear && !sal?.18*(1-u**4)*(1-factor):0)];
  }
  const deckStart=paint.p.length, deckIndex=paint.i.length;
  // Stitch two sampled curves without introducing T-junctions into either edge.
  function ribbon(bag,left,right,col,reverse=false){
    const start=bag.p.length/3;
    for(const p of [...left,...right]){
      bag.p.push(...p);bag.c.push(...col(...p));bag.n.push(0,1,0);bag.u.push(.0625,.5);
    }
    let i=0,j=0;
    while(i+1<left.length || j+1<right.length){
      const a=start+i,b=start+left.length+j;
      const advance=j+1===right.length || (i+1<left.length && left[i+1][2]<=right[j+1][2]);
      const c=advance?start+(++i):start+left.length+(++j);
      if(reverse)bag.i.push(a,b,c);else bag.i.push(a,c,b);
    }
  }
  const wingAt=(side,z)=>mounted(side,z,beltAt(z),0);
  function beltAt(z){
    let i=1;while(i<stations.length-1 && stations[i].z<z)i++;
    const a=stations[i-1].z,b=stations[i].z;
    return mix(belt(a),belt(b),(z-a)/(b-a));
  }
  function wingEdge(side,a,b){
    return [wingAt(side,a),...stations.filter(p=>p.z>a+1e-7 && p.z<b-1e-7).map(p=>flank(side,p.z,belt(p.z))),wingAt(side,b)];
  }
  
  for(const rear of [false,true]){
    const anchor=rear?last:first, stop=cab[rear?5:0][0];
    const ts=high?[0,.035,.10,.26,.57,.80,1]:[0,1];
    const us=range(-1,1,high?8:4);
    us.unshift(-1.05);us.push(1.05);
    const rows=ts.map(t=>us.map((u,i)=>{
      const v=Math.max(-1,Math.min(1,u)),edge=i===0 || i===us.length-1;
      const side=Math.sign(u);
      const startU=(i/(us.length-1)*2-1)*(1-1/count);
      const f=foot(v,rear);
      const end=edge?wingAt(side,foot(side,rear)[2]):f;
      // Leave a narrow strip for the triangulated wing along the deck edge.
      if(edge){end[0]=mix(f[0],end[0],.62);end[1]=mix(f[1],end[1],.62);}
      const z=mix(anchor,stop,t),local=mix(startU,end[0]/width(stop,belt(stop)),t);
      const p=deck(z,local),finish=deck(stop,end[0]/width(stop,belt(stop)));
      return p.map((x,k)=>x+t*(end[k]-finish[k]));
    }));
    // The fascia and windscreen each dictate the sampling of their shared edge.
    const front=steps(count*2-2).map(t=>endPoint(rear,mix(-1+1/count,1-1/count,t),belt(anchor)));
    const stops=[-1,-.952,...range(-.952,.952,high?12:4).slice(1,-1),.952,1];
    const back=[rows.at(-1)[0],...stops.map(u=>foot(u,rear)),rows.at(-1).at(-1)];
    const inner=rows.slice(1,-1);
    
    // Each transverse strip is triangulated in increasing lateral order.
    const stack=[front,...inner,back];

    for(let r=1;r<stack.length;r++){
      const A=stack[r-1],B=stack[r],baseIndex=paint.p.length/3;
      let i=0,j=0;
      for(const p of [...A,...B]){
        paint.p.push(...p);paint.c.push(...body(...p));paint.n.push(0,0,0);paint.u.push(.0625,.5);
      }
      while(i<A.length-1 || j<B.length-1){
        const a=baseIndex+i,b=baseIndex+A.length+j;
        const advance=j===B.length-1 || (i<A.length-1 && (i+1)/(A.length-1)<(j+1)/(B.length-1));
        const c=advance?baseIndex+(++i):baseIndex+A.length+(++j);
        paint.i.push(a,rear?c:b,rear?b:c);
      }
    }
    for(const side of [-1,1]){
      const e=stack.map(row=>side<0?row[0]:row.at(-1));
      const z=foot(side,rear)[2];
      const outer=wingEdge(side,Math.min(anchor,z),Math.max(anchor,z));
      if(rear)e.reverse();
      ribbon(paint,e,outer,body,side<0);
    }
  }
  // Area-weighted normals across the triangulated deck strips.
  const accumulated=new Map();
  for(let i=0;i<paint.i.length;i+=3){
    const [a,b,c]=paint.i.slice(i,i+3).map(k=>3*k);
    if(a<deckStart)continue;
    const v=k=>new T.Vector3().fromArray(paint.p,k);
    const n=v(b).sub(v(a)).cross(v(c).sub(v(a)));
    for(const k of [a,b,c]){
      const key=jointKey(paint.p.slice(k,k+3));
      if(!accumulated.has(key))accumulated.set(key,new T.Vector3());
      accumulated.get(key).add(n);
    }
  }
  for(let i=deckStart;i<paint.p.length;i+=3)accumulated.get(jointKey(paint.p.slice(i,i+3))).normalize().toArray(paint.n,i);
  const deckIndexEnd=paint.i.length;
  function deckHeight(x,z){
    let top=-Infinity;
    for(let i=deckIndex;i<deckIndexEnd;i+=3){
      const a=paint.i[i]*3,b=paint.i[i+1]*3,c=paint.i[i+2]*3,p=paint.p;
      const dx=x-p[a],dz=z-p[a+2],bx=p[b]-p[a],bz=p[b+2]-p[a+2],cx=p[c]-p[a],cz=p[c+2]-p[a+2];
      const det=bx*cz-bz*cx;
      if(Math.abs(det)<1e-10)continue;
      const u=(dx*cz-dz*cx)/det,v=(bx*dz-bz*dx)/det;
      if(u>=-1e-5 && v>=-1e-5 && u+v<=1.00001)top=Math.max(top,p[a+1]+u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1]));
    }
    return top;
  }
  const bodySkin=paint.p.length;
  // Blend the top tangent into the rolled leading edge on both skin patches.
  for(let i=deckStart;i<paint.p.length;i+=3){
    const k=deckJoints.get(jointKey(paint.p.slice(i,i+3)));
    if(k===undefined || !high)continue;
    const v=[0,1,2].map(j=>paint.n[k+j]+paint.n[i+j]),len=Math.hypot(...v);
    if(len>0)for(let j=0;j<3;j++)paint.n[i+j]=paint.n[k+j]=v[j]/len;
  }
  if(high){
    // One normal per shared body point: no step at the centreline or the corners.
    const shared=new Map();
    for(let i=0;i<bodySkin;i+=3){
      const key=jointKey(paint.p.slice(i,i+3));
      if(!shared.has(key))shared.set(key,[]);
      shared.get(key).push(i);
    }
    for(const list of shared.values()){
      const v=[0,1,2].map(j=>list.reduce((sum,i)=>sum+paint.n[i+j],0)),len=Math.hypot(...v);
      if(len>.75*list.length)for(const i of list)for(let j=0;j<3;j++)paint.n[i+j]=v[j]/len;
    }
  }
  // Overlap the sill flange and the inner wheel wall at every longitudinal
  // station. The dark floor pan continues into both bumper overhangs.
  const bellyZ=[first,...s.wheels.flatMap(z=>[z-arch,z,z+arch]),last];
  surface(trim,bellyZ.map(z=>[-1,1].map(side=>[side*width(z,s.sill),s.sill,z])),black,F.plastic,true);
  for(const rear of [false,true]){
    const z=rear?last:first,us=range(-1,1,2*count),base=trim.p.length/3;
    for(const p of [[0,s.sill,z],...us.map(u=>endPoint(rear,u,s.sill))]){
      trim.p.push(...p);trim.n.push(0,-1,0);trim.c.push(...black);trim.u.push(.0625,.5);
    }
    for(let i=1;i<us.length;i++)trim.i.push(base,base+i+(rear?1:0),base+i+(rear?0:1));
  }
  const roof=cab.slice(1,-1), roofYs=roof.map(([z,y])=>[z,y]), roofWs=roof.map(([z,,w])=>[z,w]);
  function canopy(u,z){
    return [profile(roofWs,z)*u,profile(roofYs,z)-.044*u*u-.023*u**8,z];
  }
  const roofStops=high?steps(7):[0,.028,s.pillar,s.pillar+.05,...(suv?[.79,.804,.93]:[.889]),1];
  surface(paint,roofStops.map(t=>range(-1,1,high?4:2).map(u=>{
    const p=canopy(u,mix(roof[0][0],roof[3][0],t));
    if(Math.abs(u)===1){p[0]+=.003*u;p[1]-=.004;}
    return p;
  })),body);
  function foot(u,rear){
    const c=cab[rear?5:0],z=c[0]+(s.belt[rear?1:0]-c[0])*u*u, x=c[2]*u;
    const p=deck(z,x/width(z,belt(z)));
    return [x,p[1]-.0015,rear?z+.18*(!sal)*(1-u*u):z];
  }
  function screen(rear,u,t){
    const bottom=foot(u,rear), top=canopy(u,cab[rear?4:1][0]);
    return bottom.map((v,i)=>mix(v,top[i],t)+(i===2?(rear?1:-1)*.045*(1-u*u)*Math.sin(Math.PI*t):0));
  }
  function glazing(x,y,z){
    const t=Math.max(0,(y-belt(z))/(s.height-belt(z)));
    const head=Math.exp(-((Math.abs(x)-.34)**2/.008+(y-belt(z)-.17)**2/.003));
    const band=Math.exp(-((z+.85*(y-1)-.42)**2)/.14);
    const light=.031+.076*t+.025*band-.011*(z<0?head:0);
    return [light*.89,light*1.035,light*(1.07+.11*t)];
  }
  for(const rear of [false,true]){
    const patch=(us,ts,bag,col,finish=0)=>surface(bag,ts.map(t=>us.map(u=>screen(rear,u,t))),col,finish,rear);
    const us=range(-.952,.952,high?12:4);
    const scuttle=rear?.047:.06/Math.hypot(...screen(false,0,1).map((v,i)=>v-foot(0,false)[i]));
    patch(us,range(scuttle,.95,high?3:1),glass,glazing);
    patch(us,[0,scuttle],trim,seal);
    if(high && !rear)for(const u of range(-.80,.80,9)){
      surface(trim,[.28,.55].map(t=>[u,u+.082].map(v=>{
        const p=screen(false,v,t*scuttle);p[1]+=.001;p[2]-=.001;return p;
      })),[.033,.039,.041],F.plastic);
    }patch(us,[.95,1],paint,body);
    for(const side of [-1,1]){
      const edge=[.952*side,side].sort((a,b)=>a-b);
      patch(edge,range(0,1,high?5:1),paint,body);
    }
  }
  function window(side,u,t,off=0){
    const low=foot(side,false), back=foot(side,true),bz=mix(low[2],back[2],u);
    const bottom=[mix(low[0],back[0],u)+side*.017*Math.sin(Math.PI*u),
      mix(low[1],back[1],u)+belt(bz)-mix(belt(low[2]),belt(back[2]),u),bz];
    let j=1;
    while(j<roofStops.length-1 && roofStops[j]<u)j++;
    const a=roofStops[j-1],b=roofStops[j];
    const ends=[a,b].map(v=>canopy(side,mix(cab[1][0],cab[4][0],v)));
    const top=ends[0].map((x,k)=>mix(x,ends[1][k],(u-a)/(b-a)));
    // A swept quarter light tapers into the sail panel.
    if(t>0 && t<1)t-=Math.exp(-((u-.92)**2)/.007)*.98*t**4*(1-t);
    return [mix(bottom[0],top[0],t)+side*(.021*Math.sin(Math.PI*t)*Math.sin(Math.PI*u)+off),
      mix(bottom[1],top[1],t),mix(bz,top[2],t)];
  }
  for (const side of [-1,1]){
    const patch=(a,b,c,d,bag,col,finish=0,n=high?5:1,m=high?3:1)=>surface(bag,range(c,d,m).map(t=>range(a,b,n).map(u=>window(side,u,t))),col,finish,side<0);
    const end=suv?.93:.889;
    const bands=[[0,.028,paint,body],[.028,s.pillar,glass,glazing],[s.pillar,s.pillar+.05,trim,seal]];
    const quarter=suv?.79:.795;
    if(suv || (sal && high)){
      bands.push([s.pillar+.05,quarter,glass,glazing],[quarter,quarter+.014,trim,seal],[quarter+.014,end,glass,glazing]);
    }else bands.push([s.pillar+.05,end,glass,glazing]);
    bands.push([end,1,paint,body]);
    for(const [a,b,bag,col] of bands){
      const n=high && bag===glass?3:1;
      if(high)patch(a,b,0,.032,trim,sal?chrome:seal,sal?F.chrome:F.rubber,n,1);
      patch(a,b,high?.032:0,high?.925:1,bag,col,0,n,high?2:1);
      if(high && sal)patch(a,b,.925,.942,trim,chrome,F.chrome,n,1);
      if(high)patch(a,b,sal?.942:.925,1,paint,body,0,n,1);
    }
    // The painted shoulder rolls up to meet the foot of the side glass.
    const lower=bands.flatMap(([a,b,bag],i)=>range(a,b,high && bag===glass?3:1).slice(i?1:0)).map(u=>window(side,u,0));
    const outer=wingEdge(side,lower[0][2],lower.at(-1)[2]);
    ribbon(paint,lower,outer,body,side<0);

  }
  // The shared glass material omits shadow casting. The dark cabin lining
  // closes the cabin silhouette for the two oblique sun directions as well.
  if(high){
    for(const side of [-1,1])surface(trim,[0,1].map(t=>steps(4).map(u=>{
      const p=window(side,u,t,-.009);p[1]-=.008;return p;
    })),black,F.fabric,side<0);
    for(const rear of [false,true])surface(trim,[0,1].map(t=>range(-1,1,4).map(u=>{
      const p=screen(rear,u,t);p[0]*=.99;p[1]-=.008;p[2]+=rear?-.006:.006;return p;
    })),black,F.fabric,rear);
  }
  const parts={s,item,T,paint,trim,glass,high,body,base,flank:mounted,endPoint:fascia,deckHeight,foot,belt,first,last,range,window,screen,deck,canopy,arch,width};
  fitWheels(parts);dressEnds(parts);sideDetails(parts);
  const bags=[paint,trim,glass];
  let minZ=Infinity,maxZ=-Infinity,maxY=0;
  for(const bag of bags)for(let i=1;i<bag.p.length;i+=3){
    maxY=Math.max(maxY,bag.p[i]);minZ=Math.min(minZ,bag.p[i+1]);maxZ=Math.max(maxZ,bag.p[i+1]);
  }
  for(const bag of bags)for(let i=1;i<bag.p.length;i+=3){
    const y=bag.p[i],z=bag.p[i+1];
    if(bag===paint && Math.abs(bag.p[i-1])<1e-7){bag.n[i-1]=0;const n=Math.hypot(bag.n[i],bag.n[i+1])||1;bag.n[i]/=n;bag.n[i+1]/=n;}
    if(y>1.24)bag.p[i]=1.24+(y-1.24)*(s.height-1.24)/(maxY-1.24);
    if(z<first)bag.p[i+1]=first+(z-first)*(-L-first)/(minZ-first);
    if(z>last)bag.p[i+1]=last+(z-last)*(L-last)/(maxZ-last);
  }
  return finishItem(ctx,item,{paint,trim,glass},{w:s.span,l:s.length,h:s.height},detail);
}

function sideDetails({s,item,T,paint,trim,high,body,flank,belt,first,last,range,window,screen,deck,canopy,arch,endPoint,deckHeight,foot:screenFoot}){
  const suv=item==='suv',sal=item==='saloon';
  function oval(bag,center,radii,col,finish=0,seg=8,rings=4){
    bag.add(new T.SphereGeometry(1,seg,rings).scale(...radii).translate(...center),{color:col,finish});
  }
  for(const side of [-1,1]){
    const root=window(side,.06,.105), tip=s.span/2, y=root[1]+.045,z=root[2]+.043;
    const foot=Math.abs(root[0])-.004;
    const sections=[[foot,.28,.020],[tip-.149,.48,.012],[tip-.105,1,0],[tip-.027,.91,0],[tip,.59,.005]];
    const segments=high?12:5;
    const outline=steps(segments).map(t=>{
      const a=2*Math.PI*t-Math.PI*.75, rounded=v=>Math.sign(v)*Math.abs(v)**.76;
      return [.060*rounded(Math.cos(a)),.052*rounded(Math.sin(a))];
    });
    const point=([x,k,d],[dy,dz])=>[side*x,y+k*dy+d,z+k*dz];
    const shell=high?sections:[[foot,.69,.012],[tip,.74,.005]];
    for(let j=0;j<segments;j++){
      const [dy,dz]=outline[j],glint=dz>.034,bag=glint||dy<-.028?trim:paint;
      const begin=bag.p.length;
      surface(bag,shell.map(sec=>outline.slice(j,j+2).map(q=>point(sec,q))),
        glint?[.16,.19,.20]:bag===trim?black:body,glint?F.chrome:0,side>0);
      for(let k=0;k<shell.length;k++)for(let v=0;v<2;v++){
        const [dy,dz]=outline[j+v],nx=k===shell.length-1?.54:0;
        new T.Vector3(side*nx,dy/.06,dz/.052).normalize().toArray(bag.n,begin+3*(2*k+v));
      }
    }
    const cap=shell.at(-1),idx=paint.p.length/3;
    for(const q of [[0,0],...outline.slice(0,-1)]){
      const pt=point(cap,q);paint.p.push(...pt);paint.c.push(...body(...pt));
      new T.Vector3(side,q[0]*10,q[1]*10).normalize().toArray(paint.n,paint.n.length);paint.u.push(.0625,.5);
    }
    for(let j=0;j<segments;j++){
      const a=idx+1+j,b=idx+1+(j+1)%segments;paint.i.push(idx,side>0?a:b,side>0?b:a);
    }
    if(suv){
      const front=s.cabin[1][0]+.14,back=s.cabin[4][0]-.12;
      const beam=(u)=>canopy(side*.90,mix(front,back,u));
      const rows=steps(high?8:3).map(u=>{
        const [x,y,z]=beam(u), rise=.029+.005*Math.sin(Math.PI*u);
        return [[-.017,0],[-.015,.013],[.015,.013],[.017,0]].map(([dx,h])=>[x+dx,y+rise+h,z]);
      });
      surface(trim,rows,chrome,F.alloy);
      if(high)for(const u of [.025,.34,.66,.975]){
        const [x,y,z]=beam(u);
        trim.add(new T.BoxGeometry(.032,.051,.064).translate(x,y+.005,z),{color:black,finish:F.plastic});
      }
    }
    if(!high)continue;
    if(sal){
      for(const u of [.028,.886])surface(trim,range(.030,.94,4).map(t=>[u,u+.005].map(v=>window(side,v,t,.0025))),chrome,F.chrome,side<0);
    }
    // Fuel door, bumper parting lines and the lower door hem.
    const value=sal?.16:suv?.08:.02, seam=[value,value,value];
    const stroke=(path,col=seam)=>{
      const rows=path.map(([z,y],i)=>{
        const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
        const dz=b[0]-a[0],dy=b[1]-a[1],m=.0035/(Math.hypot(dz,dy)||1);
        return [-1,1].map(k=>flank(side,z+k*m*dy,y-k*m*dz,.0062));
      });
      surface(trim,rows,col,F.plastic,side<0);
    };
    if(side===1){
      const z=Math.min(last-.105,s.wheels[1]+.47),cy=belt(z)-.095;
      stroke(range(0,2*Math.PI,16).map(t=>[z+.084*Math.sign(Math.cos(t))*Math.abs(Math.cos(t))**.61,
        cy+.055*Math.sign(Math.sin(t))*Math.abs(Math.sin(t))**.61]));
    }
    stroke(range(s.wheels[0]+arch+.023,s.wheels[1]-arch-.025,9).map(z=>[z,s.sill+.078]));
    for(const u of [.046,s.pillar+.022,.888]){
      const p=window(side,u,0), upper=belt(p[2]);
      if(u>.8){
        const axle=s.wheels[1],r=arch+(suv?.052:.025),top=s.tyre+r;
        const path=range(0,1,7).map(t=>[
          mix(p[2]-.026,axle,t)+.036*Math.sin(Math.PI*t),
          mix(upper,top,(1-(1-t)**2))]);
        for(const a of range(0,Math.PI/2,13).slice(1))path.push([axle-r*Math.sin(a),s.tyre+r*Math.cos(a)]);
        path.push([axle-r-.008,s.sill+.079]);
        stroke(path);
      }else{
        stroke(range(0,1,16).map(t=>[
          p[2]+(u<.2?.045:-.05)*t+.024*Math.sin(t*Math.PI*1.6)+(u<.2?.030:-.035)*Math.exp(-t*t/.009),
          mix(upper,s.sill+.079,t)]));
      }
    }
    for(const u of [s.pillar-.063,.846]){
      const p=window(side,u,0),y=belt(p[2])-.079,f=flank(side,p[2],y,.002);
      oval(trim,f,[.006,.019,.082],sal?[.27,.28,.28]:black,F.plastic,8,2);
      oval(paint,[f[0]+side*.010,y+.009,p[2]],[.016,.015,.079],body,0,7,2);
    }
    for(const rear of [false,true]){
      const anchor=rear?last:first, end=screenFoot(side*.96,rear),h=belt(anchor)-s.sill;
      const u=rear?.57:.58, edge=endPoint(rear,u*side,belt(anchor));
      const gapColor=sal?[.22,.23,.235]:suv?[.115,.116,.112]:[.052,.008,.011];
      const rows=range(0,1,20).map(t=>[-1,1].map(k=>{
        const dx=.0022*k, x=mix(end[0],edge[0],t)+side*(dx+.033*Math.sin(Math.PI*t));
        const z=mix(end[2],edge[2],t);
        const y=deckHeight(x,z);
        return [x,(Number.isFinite(y)?y:mix(end[1],edge[1],t))+.0045,z];
      }));
      surface(trim,rows,gapColor,F.rubber,rear===(side<0));
      const corner=rear?.092:.079;
      const level=rear?.806:sal?.958:.979;
      const arc=range(0,Math.PI/2,7).map(a=>[u-corner*(1-Math.cos(a)),1-(1-level)*Math.sin(a)]);
      const face=[...arc,...range(u-corner,0,10).slice(1).map(v=>[v,level])];
      surface(trim,face.map(([v,t],i)=>[-1,1].map(k=>{
        const f=Math.min(1,i/6),p=endPoint(rear,side*(v+k*.0025*(1-f)),s.sill+h*t-k*.0021*f,.003);
        return p;
      })),gapColor,F.rubber,rear===(side<0));
    }

  }
  if(!sal){
    const z=s.cabin[4][0],us=range(-1,1,high?12:2);
    const lip=(u,t,down)=>{
      const p=canopy(u,z),depth=.12*(1-.68*Math.abs(u)**8);
      return [p[0]*(1-.017*t),p[1]-.008*t-.009*t*t-down,p[2]+depth*t];
    };
    surface(paint,(high?[0,.76,1]:[0,1]).map(t=>us.map(u=>lip(u,t,0))),body);
    surface(paint,[.024,0].map(d=>us.map(u=>lip(u,1,d))),body,0,true);
    surface(trim,[0,1].map(t=>us.map(u=>lip(u,t,.024))),black,F.plastic,true);
    if(high)for(const side of [-1,1])surface(paint,[0,1].map(t=>[.024,0].map(d=>lip(side,t,d))),body,0,side>0);
  }
  if(high){
    const p=screen(true,0,.087);
    oval(trim,[0,p[1]+.002,p[2]+.005],[.157,.010,.011],[.48,.012,.013],F.lamp,12,3);
    if(!sal){
      const z=s.cabin[4][0];

      surface(trim,[0,.013].map(d=>range(-.05,.65,9).map(u=>{
        const p=screen(true,u,.154+.085*u+d);p[2]+=.006;return p;
      })),black,F.rubber,true);
      if(!suv){
        const b=canopy(0,z-.15);
        trim.add(new T.ConeGeometry(.010,.080,8).rotateX(.82).translate(b[0],b[1]+.009,b[2]+.03),{color:black,finish:F.rubber});
      }
    }
  }
}
