// Gatehouse and painted concrete at the factory entrance. Dimensions in metres.
//
// securityroom { w: 4.1, l: 5.6, height: 4.4, fasciaBottom: 2.9, join: 'none' }
//   w      window front, -Z, towards the gate.   l  depth; the viewer's right side, -X, faces the road.
//   join   'rear' (+Z), 'left' (+X) or 'right' (-X): the side that stands against the boundary shed. Its wall,
//          openings and fascia are left out, and the neighbouring faces run flush to that end.
// kerb { ends: 'none' | 'left' | 'right' | 'both', variant: 0..2 }
//   ends   closes the profile where a run stops, viewer's side from the front: left is +X, right is -X.
import { Geo, cached, kitItem, lin, rng } from './gate-util.js';

const plaster = lin(0xf5f3ee), chalk = lin(0xf0efea), soil = lin(0x9c7a5c);
const zinc = lin(0xd3d6d8), fold = lin(0xeceded), recess = lin(0x999990);
const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
const tone = (c, k) => c.map(v => v * k);

// Sample a wrapped lattice. Precompute interpolation weights for each scan axis.
function noise(w,h,cols,rows,rand) {
  const grid=Float32Array.from({length:cols*rows},rand);
  function axis(n,count) {
    const a=new Uint16Array(n), b=new Uint16Array(n), t=new Float32Array(n);
    for(let i=0;i<n;i++){
      const p=i*count/n, k=Math.floor(p), f=p-k;
      a[i]=k; b[i]=(k+1)%count; t[i]=f*f*(3-2*f);
    }
    return {a,b,t};
  }
  const u=axis(w,cols),v=axis(h,rows);
  return (x,y)=>{
    const a=v.a[y]*cols,b=v.b[y]*cols;
    const lo=grid[a+u.a[x]]*(1-u.t[x])+grid[a+u.b[x]]*u.t[x];
    const hi=grid[b+u.a[x]]*(1-u.t[x])+grid[b+u.b[x]]*u.t[x];
    return lo+(hi-lo)*v.t[y];
  };
}

function weatherMap(T,w) {
  const h=w/2, canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  const pen=canvas.getContext('2d'), pixels=pen.createImageData(w,h);
  const rand=rng(4309), broad=noise(w,h,8,5,rand), mid=noise(w,h,32,20,rand);
  const fleck=noise(w,h,108,58,rand), runoff=noise(w,h,88,3,rand);
  const mask=new Float32Array(w*h);
  for(let y=0;y<h;y++){
    const v=y/h, band=.10*Math.exp(-((v-.39)**2)/.012)+.14*v**8;
    for(let x=0;x<w;x++){
      const end=Math.min(1,12*Math.min(x,w-1-x)/w);
      const field=.55*broad(x,y)+.27*mid(x,y)+.18*fleck(x,y)+band;
      mask[y*w+x]=Math.min(1,Math.max(0,(field-.65)*45))*end*end*(3-2*end);
    }
  }
  // A three-texel tent filter feathers the broken paint edge at either resolution.
  const row=(x,y)=>mask[y*w+((x+w-1)%w)]+2*mask[y*w+x]+mask[y*w+((x+1)%w)];
  for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++){
    const peel=(row(x,(y+h-1)%h)+2*row(x,y)+row(x,(y+1)%h))/16;
    const grain=fleck(x,y), streak=runoff(x,y);
    const white=246+4*(grain-.5)-9*Math.max(0,(streak-.69)/.31);
    const grey=207+17*(mid(x,y)-.5)+8*(grain-.5);
    pixels.data[i++]=white+(grey-white)*peel;
    pixels.data[i++]=white+(grey+1-white)*peel;
    pixels.data[i++]=white-2+(grey+3-(white-2))*peel;
    pixels.data[i++]=255;
  }
  pen.putImageData(pixels,0,0);
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace; map.anisotropy=4;
  return map;
}

function plasterMap(T, n) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const pen = canvas.getContext('2d'), rand = rng(248);
  // Interpolate periodic fields on a small working grid, then upscale the plaster.
  const small = document.createElement('canvas');
  const res = 96;
  small.width = small.height = res;
  const brush = small.getContext('2d');
  const pixels = brush.createImageData(res, res);
  const broad = noise(res,res,5,6,rand), mid = noise(res,res,18,15,rand);
  const rain = noise(res,res,48,3,rand);
  for (let y = 0, i = 0; y < res; y++) for (let x = 0; x < res; x++) {
    const v = Math.min(255,231 + 11*broad(x,y) + 7*mid(x,y) + 4*rain(x,y) + 6*rand());
    pixels.data[i++] = v; pixels.data[i++] = v; pixels.data[i++] = v; pixels.data[i++] = 255;
  }
  brush.putImageData(pixels, 0, 0);
  // Extend by a wrapped pixel on each side for seamless bilinear magnification.
  const bordered = document.createElement('canvas');
  bordered.width = bordered.height = res+2;
  const border = bordered.getContext('2d');
  for (const dx of [-res,0,res]) for (const dy of [-res,0,res])
    border.drawImage(small,1+dx,1+dy);
  pen.drawImage(bordered,-n/res,-n/res,n*(res+2)/res,n*(res+2)/res);

  // Short, tapering crazes end within the tile.
  pen.strokeStyle = 'rgba(135,135,135,.08)';
  for (let k = 0; k < 4; k++) {
    let x = (.15 + rand()*.65)*n, y = (.12 + rand()*.62)*n;
    const direction = rand() < .5 ? -1 : 1;
    for (let j = 0; j < 9; j++) {
      pen.beginPath(); pen.moveTo(x,y);
      x += direction*(rand()-.23)*n*.018; y += rand()*n*.013;
      pen.lineTo(x,y); pen.lineWidth = (.8-j*.06)*n/512; pen.stroke();
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  return map;
}

function meshes(ctx, high, split = false) {   // split: far away keep sheet and glass apart from the plaster
  const T = ctx.THREE, wall = new Geo();
  const metal = high || split ? new Geo() : wall, glass = high || split ? new Geo() : wall;
  const n = ctx.isPhone || ctx.textureQuality === 'low' ? 256 : 512;
  const materials = cached(ctx, high ? 'gate-masonry-'+n : 'gate-masonry-low', () => {
    if (!high) return [new T.MeshStandardMaterial({vertexColors:true})];
    const map = plasterMap(T,n);
    return [
      new T.MeshStandardMaterial({vertexColors:true, map, bumpMap:map, bumpScale:.009, roughness:.9}),
      new T.MeshStandardMaterial({vertexColors:true, roughness:.54, metalness:.08}),
      new T.MeshStandardMaterial({vertexColors:true, roughness:.15})
    ];
  });
  const parts = (split && !high ? [0,0,0].map(() => materials[0]) : materials).map((material,i) => ({
    name:['render','sheet','glass'][i], geo:[wall,metal,glass][i], material
  }));
  return {parts,wall,metal,glass,finish:(name,w,l,h) => kitItem(ctx,name,parts,{w,l,h})};
}

// For a joined 3 m bay use two complete horizontal repeats and one vertical
// repeat per 2 m. World alignment keeps tops, steps and reveals in register.
function surface(g, points, colors, bay = false) {
  const [a,b,,d] = points;
  const e = b.map((v,i)=>v-a[i]), f = d.map((v,i)=>v-a[i]);
  const normal = [e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]].map(Math.abs);
  const axis = normal.indexOf(Math.max(...normal));
  const uv = points.map(([x,y,z]) => axis === 0 ? [z/2,y/2] :
    [x/(bay ? 1.5 : 2), (axis === 1 ? -z : y)/2]);
  g.quad(...points,colors,{uv});
}

// Profile travels from the front foot, up and over the top to the rear foot.
function sweep(g,x0,x1,profile,colors,bay=true) {
  for (let i=1;i<profile.length;i++) {
    const [ay,az] = profile[i-1], [by,bz] = profile[i];
    surface(g,[[x1,ay,az],[x0,ay,az],[x0,by,bz],[x1,by,bz]],colors(i),bay);
  }
}
function bayBox(g,x0,x1,y0,y1,half,color,ends=false,bottom=color) {
  sweep(g,x0,x1,[[y0,-half],[y1,-half],[y1,half],[y0,half]],i =>
    i===1 ? [bottom,bottom,color,color] : i===3 ? [color,color,bottom,bottom] : color);
  if (ends) g.box([x0,y0,-half],[x1,y1,half],color,{bottom,skip:'-z+z-y+y',scale:2});
}
function wallsegment(ctx,{detail='high',ends=false,variant=0}={}) {
  const high=detail==='high', m=meshes(ctx,high), g=m.wall;
  const rand=rng(719+variant), strips=[{x:-1.5,shade:0,length:.2}];
  if(high) for(let i=0;i<8;i++){
    const x=-1.34+i*.375+.09*rand(), width=.025+.078*rand();
    const length=.12+.54*rand(), shade=.08+.07*rand();
    for(const k of [-1,0,1]) strips.push({x:x+k*width,shade:k===0?shade:0,length});
  }
  strips.push({x:1.5,shade:0,length:.2});
  const splash=x=>.26+.105*Math.sin((x+1.5)*Math.PI*2/3)*Math.cos(5*x+variant);
  const roadRows=({x,shade,length})=>[
    [0,mix(plaster,soil,.53)],[.08,mix(plaster,soil,.23)],[splash(x),plaster],
    ...(high?[[2.12-length,plaster]]:[]),[2.12,tone(plaster,1-shade)]
  ];
  for(let i=1;i<strips.length;i++){
    const A=strips[i],B=strips[i-1],a=roadRows(A),b=roadRows(B);
    for(let j=1;j<a.length;j++)
      surface(g,[[A.x,a[j-1][0],-.075],[B.x,b[j-1][0],-.075],[B.x,b[j][0],-.075],[A.x,a[j][0],-.075]],
        [a[j-1][1],b[j-1][1],b[j][1],a[j][1]],true);
  }
  const rear=(x0,x1,y0,y1,z,col,bottom=col)=>surface(g,[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]],[bottom,bottom,col,col],true);
  rear(-1.5,1.5,0,.25,.115,chalk,mix(chalk,soil,.45));
  rear(-.115,.115,.25,2.12,.115,chalk);
  for(const [x0,x1] of [[-1.5,-.115],[.115,1.5]]){
    rear(x0,x1,.25,2.12,.075,plaster);
    sweep(g,x0,x1,[[.25,.075],[.25,.115]],()=>chalk);
  }
  g.box([-.115,.25,.075],[.115,2.12,.115],chalk,{skip:'-y+y-z+z',scale:2});
  const coping=[[2.12,-.13],[2.186,-.13],[2.2,0],[2.186,.13],[2.12,.13]];
  sweep(g,-1.5,1.5,coping,()=>chalk);
  surface(g,[[-1.5,2.12,-.13],[1.5,2.12,-.13],[1.5,2.12,.13],[-1.5,2.12,.13]],recess,true);
  if(ends) for(const s of [-1,1]){
    const x=s*1.5;
    // Two sloping cap halves, with the vertical panel beneath.
    for(const [z0,z1,y0,y1,base] of [[-.13,0,2.186,2.2,2.12],[0,.13,2.2,2.186,2.12],[-.075,.075,2.12,2.12,.25],[-.075,.115,.25,.25,0]]){
      const p=[[x,base,z0],[x,base,z1],[x,y1,z1],[x,y0,z0]];
      surface(g,s===1?p.reverse():p,chalk);
    }
  }
  return m.finish('wallsegment',3,.26,2.2);
}

const limewash=lin(0xf6f6f6);

function weathered(ctx,high){
  const T=ctx.THREE, n=ctx.isPhone||ctx.textureQuality==='low'?256:512;
  return cached(ctx,'gate-weathered-'+n+'-'+high,()=>{
    const map=cached(ctx,'gate-weather-map-'+n,()=>weatherMap(T,n));
    const opts={map,vertexColors:true,name:'weathered'};
    return high ? new T.MeshStandardMaterial({...opts,roughness:.94}) : new T.MeshStandardMaterial(opts);
  });
}

// End face of a kerb at x = side/2. rows are [front point, rear point] pairs from the foot upwards,
// crown the points over the top from the front round to the rear, joining the last row.
function kerbEnd(g,side,rows,crown,colorAt,uvAt) {
  const face=points=>{
    const ids=points.map(([y,z])=>g.vert([side*.5,y,z],[side,0,0],uvAt(y,z),colorAt(y)));
    for(let i=2;i<ids.length;i++) g.i.push(ids[0],ids[side>0?i-1:i],ids[side>0?i:i-1]);
  };
  for(let i=1;i<rows.length;i++) face([rows[i-1][1],rows[i-1][0],rows[i][0],rows[i][1]]);
  const [front,rear]=rows[rows.length-1];
  face([rear,front,...crown]);
}

function kerb(ctx,{detail='high',variant=0,ends='none'}={}) {
  const dust=mix(chalk,soil,.76), both=ends===true||ends==='both';
  const left=both||ends==='left', right=both||ends==='right';
  const closed=[...(left?[1]:[]),...(right?[-1]:[])];
  if(detail!=='high'){
    const m=meshes(ctx,false);
    // Fan the lowest strip to keep the recessed mortar line at the foot. A closed end has no joint.
    const foot=left ? [[.5,0,-.075],[-.5,0,-.075]] : [[.5,0,-.075],[.497,0,-.071],[.494,0,-.075],[-.5,0,-.075]];
    const g=m.wall, top=[.5,.06,-.075];
    const tri=(points,colors)=>{
      const [a,b,c]=points.map(p=>new ctx.THREE.Vector3(...p));
      const n=b.sub(a).cross(c.sub(a)).normalize().toArray();
      points.forEach((p,i)=>g.i.push(g.vert(p,n,[p[0],p[1]],colors[i])));
    };
    for(let i=1;i<foot.length;i++) tri([foot[i-1],foot[i],top],[dust,dust,limewash]);
    tri([foot[foot.length-1],[-.5,.06,-.075],top],[dust,limewash,limewash]);
    const profile=[[.06,-.075],[.225,-.075],[.25,-.05],[.25,.075],[.06,.075],[0,.075]];
    sweep(g,-.5,.5,profile,i=>i===2?tone(limewash,.94):i===5?[limewash,limewash,dust,dust]:limewash,false);
    for(const side of closed) kerbEnd(g,side,[[[0,-.075],[0,.075]],[[.06,-.075],[.06,.075]]],
      profile.slice(1,4),y=>y===0?dust:limewash,(y,z)=>[z,y]);
    return m.finish('kerb',1,.15,.25);
  }
  const g=new Geo(), joint=lin(0xb6afa1);
  const profile=[[0,-.075],[.025,-.075],[.06,-.075],[.18,-.075],[.225,-.075],
    [.2375,-.07165],[.24665,-.0625],[.25,-.05],[.25,.067],[.242,.075],[.06,.075],[.025,.075],[0,.075]];
  const xs=left ? [-.5,.5] : [-.5,.494,.497,.5];
  const lime=y=>y===0?dust:y===.025?mix(limewash,dust,.38):limewash;
  let arc=0;
  for(let i=1;i<profile.length;i++){
    const [ay,az]=profile[i-1],[by,bz]=profile[i];
    const next=arc+Math.hypot(by-ay,bz-az);
    for(let j=1;j<xs.length;j++){
      const corners=[[xs[j],ay,az,arc],[xs[j-1],ay,az,arc],[xs[j-1],by,bz,next],[xs[j],by,bz,next]];
      const points=corners.map(([x,y,z])=>x===.497?[x,.984*y,.95*z]:[x,y,z]);
      const colors=corners.map(([x,y])=>x===.497?joint:lime(y));
      // The site kerbs are freshly limewashed: map the front to the clean upper plaster, light wear on the tread.
      const uv=corners.map(([x,y,,d])=>[(x+.5)*.46+variant/3+.07,
        bz===.075 && az===.075 ? .97-y*.6 : .80+(.245-d)*.75]);
      g.quad(...points,colors,{uv});
    }
    arc=next;
  }
  for(const side of closed) kerbEnd(g,side,[0,1,2].map(i=>[profile[i],profile[12-i]]),profile.slice(3,10),lime,
    (y,z)=>[(side*.5+.5+z)*.46+variant/3+.07,.97-y*.6]);
  return kitItem(ctx,'kerb',[{name:'weathered',geo:g,material:weathered(ctx,true)}],{w:1,l:.15,h:.25});
}

function lowwall(ctx,{detail='high',end='both',variant=0}={}) {
  const high=detail==='high', m=meshes(ctx,high), g=m.wall;
  const weather=new Geo();
  const left=end==='left'||end==='both', right=end==='right'||end==='both';
  const lo=right?-1.25:-1.5, hi=left?1.25:1.5, nx=high?12:1;
  const xs=Array.from({length:nx+1},(_,k)=>lo+(hi-lo)*k/nx);
  // A single texture repeat spans the full bay, including partial bays at piers.
  for(const side of [-1,1]) for(let i=1;i<xs.length;i++){
    const a=xs[side<0?i:i-1], b=xs[side<0?i-1:i];
    const rows=high?[0,.08,.19,.34,.65,1.10,1.45]:[0,.34,1.45];
    for(let j=1;j<rows.length;j++){
      const p=[[a,rows[j-1],side*.1],[b,rows[j-1],side*.1],[b,rows[j],side*.1],[a,rows[j],side*.1]];
      weather.quad(...p,p.map(([x,y])=>mix(limewash,soil,.28*Math.max(0,1-y/(.23+.06*Math.cos(x*2*Math.PI/3))))),
        {uv:p.map(([x,y])=>[variant===1?(1.5-x)/3:(x+1.5)/3,y/1.5])});
    }
  }
  m.parts.push({name:'weathered',geo:weather,material:weathered(ctx,high)});
  bayBox(g,lo,hi,1.45,1.5,.11,chalk);
  for (const [s,hasPier] of [[-1,right],[1,left]]) if(hasPier) {
    const x=s*1.375;
    g.box([x-.275,0,-.275],[x+.275,.08,.275],lin(0xc5c1b5),{skip:'-y',scale:2});
    g.box([x-.125,.08,-.15],[x+.125,1.53,.15],plaster,{skip:'-y',scale:2,bottom:mix(plaster,soil,.3)});
  }
  return m.finish('lowwall',3,left||right?.55:.22,left||right?1.53:1.5);
}

// Local u points to the observer's right on each elevation; d points outside.
// Using the same basis for openings and cladding keeps handedness consistent.
// A joined end stops flush at the corner instead of returning round it.
function elevation(side,hx,hz,joined) {
  const p=[
    (u,y,d)=>[-u,y,-hz-d], (u,y,d)=>[hx+d,y,-u],
    (u,y,d)=>[u,y,hz+d], (u,y,d)=>[-hx-d,y,u]
  ][side];
  const box=(g,u0,u1,y0,y1,d0,d1,c,opts={})=>{
    const a=p(u0,y0,d0), b=p(u1,y1,d1);
    g.box(a.map((v,i)=>Math.min(v,b[i])),a.map((v,i)=>Math.max(v,b[i])),c,{scale:2,...opts});
  };
  const panel=(g,u0,u1,y0,y1,d,c)=>surface(g,[p(u0,y0,d),p(u1,y0,d),p(u1,y1,d),p(u0,y1,d)],c);
  const half=side%2?hz:hx, flushL=joined===(side+1)%4, flushR=joined===(side+3)%4;
  return {p,box,panel,half,flushL,flushR,
    from:d=>-half-(flushL?0:d), to:d=>half+(flushR?0:d)};
}

function roomWall(f,g,opening,high,side,top) {
  const {p,half}=f;
  const cuts=new Set([-half,half]);
  if(high) for(let u=-half+.68;u<half-.15;u+=.68) cuts.add(u);
  if(opening){cuts.add(opening[0]); cuts.add(opening[1]);}
  const splashAt=u=>high ? .35+.055*Math.sin(u*7.3+side) : .35, shade=top-.25;
  const xs=[...cuts].sort((a,b)=>a-b);
  for(let i=1;i<xs.length;i++){
    const a=xs[i-1], b=xs[i], inHole=opening && a>=opening[0] && b<=opening[1];
    const ranges=inHole?[[0,opening[2]],[opening[3],top]]:[[0,top]];
    for(const [lo,hi] of ranges){
      if(hi<=lo) continue;
      const heights=u=>{
        // Full-height strips also break at sill and head, so no pinholes open beside the opening.
        const rows=[splashAt(u),...(high?[.08,shade]:[]),...(opening&&!inHole?opening.slice(2,4):[])];
        return [lo,...rows.filter(y=>y>lo && y<hi).sort((p,q)=>p-q),hi];
      };
      const ya=heights(a), yb=heights(b);
      for(let j=1;j<ya.length;j++){
        const pts=[p(a,ya[j-1],0),p(b,yb[j-1],0),p(b,yb[j],0),p(a,ya[j],0)];
        const cols=pts.map((pt,k)=>{
          const y=pt[1], u=(k===0||k===3)?a:b;
          // Rain runs down from both ends of a window sill.
          const underSill=high&&opening?.[5]&&y<=opening[2] ?
            .065*Math.exp(-Math.min((u-opening[0])**2,(u-opening[1])**2)/.012)*y/opening[2] : 0;
          return tone(mix(plaster,soil,(high&&side===3?.51:.45)*Math.max(0,1-y/splashAt(u))),
            1-(high?.15:0)*Math.max(0,(y-shade)/.25)-underSill);
        });
        surface(g,pts,cols);
      }
    }
  }
  if(opening){
    const [a,b,y0,y1,depth]=opening;
    const rim=[[a,y0],[b,y0],[b,y1],[a,y1]];
    for(let i=0;i<4;i++){
      const A=rim[i],B=rim[(i+1)%4];
      surface(g,[p(...A,0),p(...B,0),p(...B,-depth),p(...A,-depth)],recess);
    }
  }

}

// Ribbed sheet band between flat white corner panels, under a deep two-step white cap (April 2026 picture).
const CAP=.36, TRIM=.13, ROOF=.25; // measured down from the top edge
const ribbed=lin(0xaaaca5), corner=lin(0xced0cb);   // from photo 4: a grey band, clearly darker than the walls
function fascia(f,m,high,side,bottom,top){
  const {half,p,panel,flushL,flushR,from,to}=f;
  // The wide panels stand at the corner of the two faces seen from the road.
  const [left,right]=[[.55,.70],[.12,.30],[.12,.12],[.45,.12]][side];
  const l=from(.075), r=to(.075), a=flushL?l:l+left, b=flushR?r:r-right;
  const y0=bottom+.04,y1=top-CAP, base=.044,crest=.079;
  // Far away the yard and rear sides carry every second rib only.
  const count=Math.max(3,Math.round((b-a)/(high||side===0||side===3?.28:.56))), pitch=(b-a)/count;
  for(let i=0;i<count;i++){
    const u=a+i*pitch;
    if(!high){
      panel(m,u,u+pitch*.52,y0,y1,base,tone(ribbed,.80));
      panel(m,u+pitch*.52,u+pitch,y0,y1,base,ribbed);
      continue;
    }
    if(i%2===0){
      const mid=u+pitch*.57;
      panel(m,mid-.005,mid+.005,y0+.093,y0+.103,crest+.004,lin(0x798084));
    }
    const strip=[[0,base],[.27,base],[.41,crest],[.73,crest],[.87,base],[1,base]].map(([t,d])=>[u+t*pitch,d]);
    for(let k=1;k<strip.length;k++){
      const [v,d]=strip[k-1], [w,e]=strip[k];
      const col=d===crest&&e===crest?ribbed:d===e?tone(ribbed,.72):tone(ribbed,.86);
      surface(m,[p(v,y0,d),p(w,y0,e),p(w,y1,e),p(v,y1,d)],col);
    }
  }
  for(const [v,w] of [...(flushL?[]:[[l,a]]),...(flushR?[]:[[b,r]])]){
    const bend=v===l?v+.023:w-.023;
    if(!high) panel(m,v,w,y0,y1,.075,corner);
    else for(const [u,d,t,e] of [[v,.075,bend,.081],[bend,.081,w,.075]])
      surface(m,[p(u,y0,d),p(t,y0,e),p(t,y1,e),p(u,y1,d)],corner);
    const inner=v===l?a:b, pt=[p(inner,y0,.075),p(inner,y1,.075),p(inner,y1,base),p(inner,y0,base)];
    surface(m,v===l?pt.reverse():pt,corner);
  }
  // Folded cap and drip have mitred corners. Top surfaces return into the well.
  function ledge(y,outer,inner,up,col){
    const pts=[p(from(outer),y,outer),p(to(outer),y,outer),p(to(inner),y,inner),p(from(inner),y,inner)];
    surface(m,up?pts:pts.reverse(),col);
  }
  const step=top-TRIM;
  panel(m,from(.095),to(.095),y1,step,.095,fold);
  panel(m,from(.112),to(.112),step,top,.112,fold);
  ledge(top,.112,-.065,true,fold);
  ledge(step,.112,.095,false,recess);
  ledge(y1,.095,base,false,zinc);
  const inner=-.065, well=top-ROOF;
  surface(m,[p(to(inner),well,inner),p(from(inner),well,inner),
    p(from(inner),top,inner),p(to(inner),top,inner)],lin(0xa5a9a7));
  panel(m,from(.085),to(.085),bottom,y0,.085,fold);
  if(high) ledge(y0,.085,base,true,zinc);
  ledge(bottom,.085,0,false,tone(recess,1.3));
  // A flush end closes the hollow of the band in case the shed beside it is lower.
  for(const [u,isFlush] of [[-half,flushL],[half,flushR]]) if(isFlush)
    for(const [lo,hi,d0,d1] of [[bottom,y0,0,.085],[y0,y1,0,base],[y1,step,inner,.095],[step,top,inner,.112]]){
      const pt=[p(u,lo,d0),p(u,lo,d1),p(u,hi,d1),p(u,hi,d0)];
      surface(m,u<0?pt:pt.reverse(),fold);
    }
}

// Fold the exposed nosing into the tread. In elevation coordinates the
// outward-facing section winds the same way on the sill and the doorstep.
function ledgeBlock(f,g,a,b,y0,y1,back,front,bevel,col){
  const profile=[[y0,front],[y1-bevel,front],[y1,front-bevel],[y1,back],[y0,back]];
  for(let i=1;i<profile.length;i++){
    const [y,d]=profile[i-1],[h,e]=profile[i];
    surface(g,[f.p(a,y,d),f.p(b,y,d),f.p(b,h,e),f.p(a,h,e)],col);
  }
  for(const u of [a,b]){
    const side=(lo,hi,dy)=>{
      const p=[f.p(u,y0,lo),f.p(u,y0,hi),f.p(u,y1-dy,hi),f.p(u,y1,lo)];
      surface(g,u===a?p:p.reverse(),col);
    };
    side(back,front-bevel,0);side(front-bevel,front,bevel);
  }
  if(y0>0) surface(g,[f.p(a,y0,back),f.p(b,y0,back),f.p(b,y0,front),f.p(a,y0,front)],col);
}

function roomWindow(f,m,high,[a,b,sill,head],split) {
  const {box,panel}=f, j=a+(b-a)*split;
  const frame=lin(0xcdcec7), rubber=lin(0x555b56);
  const rim=(u,v,y,h)=>box(m.metal,u,v,y,h,-.11,-.07,frame);
  rim(a,b,sill,sill+.045); rim(a,b,head-.045,head);
  rim(a,a+.045,sill+.045,head-.045); rim(b-.045,b,sill+.045,head-.045);
  rim(j-.023,j+.023,sill+.045,head-.045);
  // The panes run behind the frame, so no daylight shows between the two at a slant.
  for(const [u,v,d,col] of [[a+.01,j,-.108,0x35403a],[j-.01,b-.01,-.126,0x42483c]]){
    const pane=lin(col), sky=lin(0x73868c);
    const rows=[sill+.01,sill+.25,sill+.57,head-.01];
    for(let i=0;i<4;i++) for(let k=0;k<3;k++){
      const left=u+(v-u)*i/4,right=u+(v-u)*(i+1)/4;
      const reflection=(x,y)=>mix(pane,sky,.25*((x-u)/(v-u))**.9*((y-rows[0])/(rows[3]-rows[0])));
      const y=rows[k],h=rows[k+1];
      panel(m.glass,left,right,y,h,d,[reflection(left,y),reflection(right,y),reflection(right,h),reflection(left,h)]);
    }
    panel(m.glass,u,v,sill+.202,sill+.219,d+.0045,lin(0x51564d));
    for(const y of [sill+.045,head-.057]) panel(m.metal,u,v,y,y+.012,d+.006,rubber);
  }
  box(m.metal,j-.045,j-.024,sill+.045,head-.045,-.119,-.093,lin(0xacafa9));
  ledgeBlock(f,m.wall,a-.045,b+.045,sill-.06,sill,-.07,.05,.009,chalk);
  if(high) box(m.wall,a-.04,b+.04,sill-.069,sill-.06,.029,.047,recess);
}

function fittings(L,m){
  const {wall,metal}=m, [front,door,rear]=L.sides;
  function notice(u,top,w,h,groups){
    const a=u-w/2,b=u+w/2, rim=.009;
    const frame=lin(0xe3e2dd), paper=lin(0xf7f6f1);
    front.box(metal,a,b,top-h,top,0,.010,frame,{skip:'-z+z'});
    const ink=(x0,x1,y0,y1,c)=>front.panel(metal,x0,x1,y0,y1,.010,c);
    ink(a,b,top-rim,top,frame);ink(a,b,top-h,top-h+rim,frame);
    ink(a,a+rim,top-h+rim,top-rim,frame);ink(b-rim,b,top-h+rim,top-rim,frame);
    let previous=top-rim;
    const rand=rng(groups*11), margin=w*.10;
    for(let i=0;i<groups;i++){
      const count=i%2?3:4;
      for(let j=0;j<count;j++){
        const y=top-h*(.09+i*.84/groups)-j*.035;
        const start=a+margin+(j===0?.012:0);
        const stop=start+(w-2*margin)*(.42+.54*rand()), low=y-.012-.005*rand();
        ink(a+rim,b-rim,y,previous,paper);
        ink(a+rim,start,low,y,paper);ink(stop,b-rim,low,y,paper);
        const pigment=j===0?lin(0xb5a6a5):lin(0xc3b8b7);
        const gap=start+(stop-start)*(.30+.28*rand());
        ink(start,gap,low,y,pigment);ink(gap,gap+.013,low,y,paper);ink(gap+.013,stop,low,y,pigment);
        previous=low;
      }
    }
    ink(a+rim,b-rim,top-h+rim,previous,paper);
  }
  for(const n of L.notices) notice(...n);
  // Lamp and camera hang just under the band at the road corner.
  const lamp=front.half-.32,cam=front.half-.07,q=(u,y,d)=>front.p(u,L.bottom-y,d);
  front.box(metal,lamp-.066,lamp+.066,L.bottom-.047,L.bottom-.001,.006,.044,lin(0x565b56));
  front.box(metal,lamp-.051,lamp+.051,L.bottom-.039,L.bottom-.010,.044,.056,lin(0xdcd5b7));
  metal.tube(q(cam,.004,.014),q(cam,.07,.014),.008,.008,6,lin(0xa9aaa4));
  metal.tube(q(cam,.07,.005),q(cam,.074,.066),.024,.020,8,lin(0x5f615b));
  metal.tube(q(cam,.06,.050),q(cam-.021,.096,.138),.034,.029,12,lin(0x515651),{caps:'ab'});
  metal.tube(q(cam-.021,.096,.138),q(cam-.023,.099,.145),.019,.017,10,lin(0x282f2d),{caps:'b'});

  if(L.openings[1]) doorway(L,door,m);
  if(L.openings[2]){
    const [u,v,sill]=L.openings[2];
    rear.panel(metal,u,v,sill,L.openings[2][3],-.067,lin(0x202a28));
    for(let k=0;k<4;k++){
      const y=sill+.005+k*.11;
      surface(metal,[rear.p(u,y,.014),rear.p(v,y,.014),rear.p(v,y+.078,-.044),rear.p(u,y+.078,-.044)],zinc);
    }
  }
  // Rainwater outlet through the band, on a free side away from the gate.
  const free=L.joined===2?door:rear, spout=.43-free.half, o=L.top-CAP-.09;
  const at=(y,d)=>free.p(spout,y,d);
  metal.tube(at(o,.042),at(o-.02,.217),.046,.046,12,lin(0xb5b7aa),{caps:'b'});
  metal.tube(at(o-.02,.217),at(o-.021,.222),.035,.035,12,lin(0x676c62),{caps:'b'});
}

function doorway(L,door,m){
  const {wall,metal}=m, [a,b,base,top]=L.openings[1], steel=lin(0xa3aaa9);
  door.box(metal,a,a+.06,base,top,-.11,-.08,zinc);
  door.box(metal,b-.06,b,base,top,-.11,-.08,zinc);
  door.box(metal,a+.06,b-.06,top-.06,top,-.11,-.08,zinc);
  door.panel(metal,a+.06,b-.06,base,top-.06,-.105,steel);
  ledgeBlock(door,wall,a-.12,b+.12,0,.15,-.08,.38,.014,lin(0xc6c2b7));
  const p=door.p;
  metal.tube(p(a+.19,1.04,-.105),p(a+.19,1.04,-.025),.021,.021,8,lin(0x727977));
  metal.tube(p(a+.19,1.04,-.025),p(a+.32,1.04,-.025),.015,.015,8,zinc,{caps:'ab'});
  for(const y of [.34,1.07,1.84]) metal.tube(p(b-.06,y,-.075),p(b-.06,y+.085,-.075),.015,.015,8,zinc,{caps:'b'});
  // Thin sloping canopy on two struts, fixed to the wall between the door head and the band.
  const u0=a-.24,u1=b+.24,c=L.canopy;
  door.box(metal,u0-.012,u1+.012,c+.003,c+.063,0,.014,fold);
  const topFace=[p(u0,c,.70),p(u1,c,.70),p(u1,c+.05,.014),p(u0,c+.05,.014)];
  const bottom=topFace.map(([x,y,z])=>[x,y-.032,z]);
  surface(metal,topFace,zinc); surface(metal,[...bottom].reverse(),tone(recess,1.3));
  for(let i=0;i<4;i++){
    if(i===2) continue; // The wall flashing closes this end of the canopy.
    const k=(i+1)%4; surface(metal,[bottom[i],bottom[k],topFace[k],topFace[i]],zinc);
  }
  for(const u of [a-.11,b+.11]) metal.tube(p(u,c-.31,.006),p(u,c-.027,.61),.016,.016,6,lin(0x818986));
}

// At street-block distance retain the biggest changes in value and silhouette.
function distantFittings(L,m){
  const g=m.metal, [front,door,rear]=L.sides;
  for(const [side,split] of WINDOWS){
    const f=L.sides[side], o=L.openings[side];
    if(!o) continue;
    const [a,b,sill,head]=o, j=a+(b-a)*split;
    f.panel(g,a,b,sill,head,-.10,lin(0x444b41));
    f.panel(g,j-.023,j+.023,sill,head,-.085,fold);
    f.box(m.wall,a-.045,b+.045,sill-.06,sill,-.07,.05,chalk,{skip:['+z','-x','-z','+x'][side]});
  }
  for(const [u,top,w,h] of L.notices) front.panel(g,u-w/2,u+w/2,top-h,top,.012,lin(0xf7f6f1));
  if(L.openings[1]){
    const [a,b,y0,y1]=L.openings[1], c=L.canopy;
    door.panel(g,a,b,y0,y1,-.085,lin(0xa3aaa9));
    door.box(m.wall,a-.12,b+.12,0,.15,-.085,.38,lin(0xc6c2b7),{skip:'-x-y'});
    door.box(g,a-.24,b+.24,c,c+.036,0,.7,zinc,{skip:'-x'});
  }
  if(L.openings[2]) rear.panel(g,...L.openings[2].slice(0,4),-.05,lin(0x828a85));
}

// Sliding windows on the two faces seen from the road: side, and where the panes meet.
const WINDOWS=[[0,1/3],[3,.48]];

// All positions follow from the overall sizes. Openings: left, right, sill, head, reveal depth, is a window.
function roomLayout({w,l,height,fasciaBottom,join}) {
  const hx=w/2, hz=l/2, joined={left:1,rear:2,right:3}[join] ?? -1, bottom=fasciaBottom;
  const head=bottom-.22, doorTop=Math.min(2.135,bottom-.35), road=.75-hz;
  const openings=[
    // from photo 4 and the April 2026 picture: left of the middle, sill at chest height.
    [-.62*hx,.25*hx,head-1.25,head,.13,true],
    [hz-1.95,hz-.93,.025,doorTop,.11],
    [-.3,.3,head-.45,head,.07],
    [road,road+Math.min(1.9,l-1.5),head-.97,head,.13,true]
  ].map((o,side)=>side===joined?null:o);
  return {sides:[0,1,2,3].map(side=>elevation(side,hx,hz,joined)),hx,hz,joined,bottom,top:height,openings,
    canopy:Math.max(doorTop+.1,bottom-.45),
    notices:[[.6*hx,head+.05,.62,1.30,5],[-.826*hx,head,.36,.46,2]]};
}

function securityroom(ctx,{detail='high',w=4.1,l=5.6,height=4.4,fasciaBottom=2.9,join='none'}={}){
  const high=detail==='high', m=meshes(ctx,high,true), L=roomLayout({w,l,height,fasciaBottom,join});
  L.sides.forEach((f,side)=>{
    if(side===L.joined) return;
    roomWall(f,m.wall,L.openings[side],high,side,L.bottom);
    fascia(f,m.metal,high,side,L.bottom,L.top);
  });
  // The flat roof lies in the well and runs through to a joined side.
  const inset=side=>side===L.joined?0:.065, y=L.top-ROOF;
  const x0=-L.hx+inset(3),x1=L.hx-inset(1),z0=-L.hz+inset(0),z1=L.hz-inset(2);
  surface(m.wall,[[x0,y,z1],[x1,y,z1],[x1,y,z0],[x0,y,z0]],lin(0xaaa99c));
  if(high){
    for(const [side,split] of WINDOWS) if(L.openings[side]) roomWindow(L.sides[side],m,high,L.openings[side],split);
    fittings(L,m);
  } else distantFittings(L,m);
  return m.finish('securityroom',w,l,height);
}

export const BUILDERS={securityroom,wallsegment,kerb,lowwall};
