// Gate leaves, driveway fittings and their integral foundations. Dimensions in metres.
//
// slidinggate { width: 7.4, height: 2.4, color, rusty, net }   wicketgate { width: 1.3, height: 2.4, color, rusty, net }
//   width   sliding gate: the clear opening. Track, leaf and guide post all stay inside it. Wicket: over both posts.
//   height  top of the leaf. The guide post and the wicket posts stand about 0.1 m higher.
//   color   paint, 0xrrggbb or '#rrggbb'. Default light blue, or a dull blue-grey when rusty.
//   rusty   true: rust breaking through the paint (the second gate, in the west wall).
//   net     true: green shade net tied behind the bars, up to the upper rail.
import { Geo, cached, kitItem, lin, rng } from './gate-util.js';

const LIGHT_BLUE = 0x86a9c4, BLUE_GREY = 0x76868f;
const iron = lin(0x3e4949), zinc = lin(0xa5aaa3);
const tread = lin(0x797c76), rust = lin(0x785d4e), concrete = lin(0xc5bfb0);
const white = lin(0xf0ede4), plaster = lin(0xe2ddd0), dark = lin(0x414d4a);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const dust = lin(0x998778);
// Rust as a multiplier of the blue-grey paint, and the share of the surface it takes.
const RUST_TINT = '228,146,108', RUST_SHARE = .25;
function paintMap(THREE, rusty) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const pen=canvas.getContext('2d'), rand=rng(225);
  pen.fillStyle='#fafafa';
  pen.fillRect(0,0,256,256);
  // Draw over the tile edges so streaks and chalk blooms wrap continuously.
  const blot=(x,y,w,h,style)=>{
    pen.fillStyle=style;
    for(const dx of [0,-256,256]) for(const dy of [0,-256,256]) {
      if(x+dx+w<0 || x+dx-w>256 || y+dy+h<0 || y+dy-h>256) continue;
      pen.beginPath();
      pen.ellipse(x+dx,y+dy,w,h,0,0,2*Math.PI);
      pen.fill();
    }
  };
  for(let i=0;i<660;i++) {
    const x=rand()*256,y=rand()*256, bloom=i<34;
    const w=bloom?4+rand()*11:.3+rand()*.8, h=bloom?w:4+rand()*27;
    blot(x,y,w,h,i%2?'rgba(150,150,150,.075)':'rgba(255,255,255,.6)');
  }
  // Rust grows in clusters of flakes, each with a faint run below it.
  if(rusty) for(let i=0;i<120;i++) {
    const x=rand()*256,y=rand()*256,spread=3+9*rand();
    blot(x,y+spread,1.5+spread*.45,spread*2.2,`rgba(${RUST_TINT},.22)`);
    for(let k=0;k<9;k++) blot(x+(rand()-.5)*spread*2,y+(rand()-.5)*spread*2.4,
      .6+rand()*spread*.34,.8+rand()*spread*.5,`rgba(${RUST_TINT},${(.45+.5*rand()).toFixed(2)})`);
  }
  pen.fillStyle='#aaaaa6';
  for(let i=0;i<9;i++) pen.fillRect(rand()*255,rand()*254,.8,1.5);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.repeat.setScalar(rusty?1:2);
  map.anisotropy=4;
  return map;
}
function steel(ctx, low, rusty = false) {
  return cached(ctx, 'gate-steel-' + low + (rusty && !low ? '-rusty' : ''), () => {
    if(low) return new ctx.THREE.MeshStandardMaterial({
      vertexColors:true,side:ctx.THREE.DoubleSide,color:0xfafafa
    });
    const mat=new ctx.THREE.MeshStandardMaterial({
      vertexColors:true,roughness:rusty?.8:.6,metalness:rusty?.04:.09,map:paintMap(ctx.THREE,rusty)
    });
    // The bar ends carry the dirty vertex colour. Recover clean enamel between
    // welds without adding edge loops to each slender bar.
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float barHeight; varying float vBarHeight;\n'+shader.vertexShader
        .replace('#include <color_vertex>','#include <color_vertex>\nvBarHeight = barHeight;');
      shader.fragmentShader='varying float vBarHeight;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb *= mix(1.0 / 0.82, 1.0, smoothstep(0.927, 1.0, abs(vBarHeight)));');
    };
    return mat;
  });
}
function finish(ctx, name, geo, low, w, l, h, { extra = [], rusty = false, base = null, fixed = null } = {}) {
  const parts=[{name:name+'-body',geo,material:steel(ctx,low,rusty)}];
  if(base && base!==geo) parts.push({name:name+'-base',geo:base,material:steel(ctx,low)});
  if(fixed) parts.push({name:name+'-fixed',geo:fixed,material:steel(ctx,low)});
  const count=parts.length, result=kitItem(ctx,name,[...parts,...extra],{w,l,h});
  if(!low) for(let k=0;k<count;k++) {
    const g=parts[k].geo, height=new Float32Array(g.p.length/3).fill(1);
    for(const [i,v] of g.barHeights || []) height[i]=v;
    result.parts[k].geometry.setAttribute('barHeight',new ctx.THREE.BufferAttribute(height,1));
  }
  return result;
}
// Paint of a gate. Far away the rust is mixed into the vertex colour, near by it is in the texture.
function paint(color, rusty, low) {
  const hex=color ?? (rusty ? BLUE_GREY : LIGHT_BLUE);
  const c=lin(typeof hex==='string' ? parseInt(hex.replace('#',''),16) : hex);
  if(!rusty || !low) return c;
  const [r,g,b]=RUST_TINT.split(',').map(Number), t=lin(r<<16|g<<8|b);
  return c.map((v,i)=>v*(1+(t[i]-1)*RUST_SHARE));
}
// Woven green shade net, tied to the back of the leaf and slightly slack between the ties.
function net(ctx, low, x0, x1, y0, y1, z) {
  const geo=new Geo(), green=lin(0x5f9672);
  const nx=low?1:Math.max(2,Math.round((x1-x0)/.4)), ny=low?1:nx>2?4:2, tie=(x1-x0)/nx;
  const slack=(x,y)=>low?0:.011*Math.sin(5.1*x+1.3*Math.sin(3*y))*Math.sin(Math.PI*(y-y0)/(y1-y0));
  for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++) {
    const x=x0+tie*i, y=y0+(y1-y0)*j/ny-(j===ny && i%2 ? .02 : 0), e=.02;
    const n=[(slack(x+e,y)-slack(x-e,y))/(2*e),(slack(x,y+e)-slack(x,y-e))/(2*e),-1], l=Math.hypot(...n);
    geo.vert([x,y,z+slack(x,y)],n.map(v=>v/l),[x,y],green);
  }
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) {
    const a=j*(nx+1)+i, b=a+nx+1;
    geo.i.push(a,b,b+1,a,b+1,a+1);
  }
  const material=cached(ctx,'gate-net-'+low,()=>{
    const opts={vertexColors:true,transparent:true,side:ctx.THREE.DoubleSide,forceSinglePass:true};
    return low ? new ctx.THREE.MeshStandardMaterial({...opts,opacity:.74})
      : new ctx.THREE.MeshStandardMaterial({...opts,roughness:.95,map:netMap(ctx.THREE)});
  });
  return {name:'net',geo,material};
}
function netMap(THREE) {
  const n=128, canvas=document.createElement('canvas');
  canvas.width=canvas.height=n;
  const pen=canvas.getContext('2d'), rand=rng(77);
  pen.fillStyle='rgba(235,235,235,.5)';
  pen.fillRect(0,0,n,n);
  // 4 mm mesh: the mean opacity is that of the plain far version.
  for(let i=0;i<n;i+=4) {
    const k=Math.round(222+33*rand());
    pen.fillStyle=`rgba(${k},${k},${k},.72)`;
    pen.fillRect(i,0,1.6,n);
    pen.fillRect(0,i,n,1.6);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.repeat.setScalar(1/.128);
  map.anisotropy=8;
  return map;
}
// Convert the utility's normalized cylinder UVs to actual surface distances.
function tube(g,a,b,ra,rb,n,color,opts) {
  const start=g.t.length, length=Math.hypot(...a.map((v,i)=>b[i]-v));
  g.tube(a,b,ra,rb,n,color,opts);
  for(let i=0;i<=n;i++) {
    const u=2*Math.PI*i/n, k=start+4*i;
    g.t[k]=u*ra; g.t[k+2]=u*rb; g.t[k+3]=length;
  }
  // Planar coordinates for end caps, along the dominant axis of the tube.
  const delta=a.map((v,i)=>Math.abs(b[i]-v));
  const axis=delta.indexOf(Math.max(...delta));
  for(let k=start+4*(n+1);k<g.t.length;k+=2) {
    const j=k/2*3;
    g.t[k]=g.p[j+(axis+1)%3]; g.t[k+1]=g.p[j+(axis+2)%3];
  }
}
function block(g, x, z, w, d, y0, y1, color, skip = '') {
  g.box([x-w/2,y0,z-d/2], [x+w/2,y1,z+d/2], color, { skip });
}
function rod(g, x, z, y0, y1, r0, r1, sides, color, caps = '') {
  tube(g,[x,y0,z], [x,y1,z], r0,r1,sides,color,{ caps });
}
// Convex section in YZ (horizontal member) or ZX (upright), wound towards its far end.
function extrude(g, profile, start, end, vertical, color, cap = true, rail = null) {
  const ring = k => profile.map(([u,v]) => vertical ? [v,k,u] : [k,u,v]);
  const a = ring(start), b = ring(end);
  for (let i=0; i<a.length; i++) {
    const j = (i+1)%a.length;
    const points=[a[i],a[j],b[j],b[i]];
    if(rail && i===0 && rail.stains) {
      stainedFace(g,start,end,a[i][1],a[j][1],a[i][2],color,rail.stains);
      continue;
    }
    let c=color;
    if(rail && rail.top && i===6) c=color.map(v=>v*1.35);
    if(rail && rail.stains && i===2) c=mix(color,dust,.20);
    const uv=points.map(([x,y,z])=>vertical
      ? [Math.abs(a[i][0]-a[j][0])>Math.abs(a[i][2]-a[j][2])?x:z,y]
      : [x,Math.abs(a[i][1]-a[j][1])>Math.abs(a[i][2]-a[j][2])?y:z]);
    g.quad(...points,c,{uv});
  }
  if (cap) for (const [points,sign] of [[a,-1],[b,1]]) {
    const n = vertical ? [0,sign,0] : [sign,0,0];
    const ids = points.map(p => g.vert(p,n,[0,0],color));
    for(let i=1; i<ids.length-1; i++) g.i.push(ids[0],ids[i+(sign<0)],ids[i+(sign>0)]);
  }
}
function bevel(g, start, end, u, v, width, depth, vertical, color, cap, rail = null) {
  const a=u-width/2,b=u+width/2,c=v-depth/2,d=v+depth/2,r=.005;
  extrude(g,[[a+r,c],[b-r,c],[b,c+r],[b,d-r],[b-r,d],[a+r,d],[a,d-r],[a,c+r]],
    start,end,vertical,color,cap,rail);
}
function face(g,x,z,w,y0,y1,col) {
  g.quad([x+w/2,y0,z],[x-w/2,y0,z],[x-w/2,y1,z],[x+w/2,y1,z],col);
}
function bars(g, positions, z, y0, y1, low, enamel) {
  const rand=rng(208);
  for(const x of positions) {
    const k=(.95+.10*rand())*(low?.993:.82), c=enamel.map(v=>v*k);
    if(low) face(g,x,z-.0125,.025,y0,y1,c);
    else {
      const start=g.p.length/3;
      block(g,x,z,.025,.025,y0,y1,c,'+y-y');
      g.barHeights ||= [];
      for(let i=start;i<g.p.length/3;i++) g.barHeights.push([i,g.p[3*i+1]===y0?-1:1]);
    }
  }
}
function weather(g, start) {
  for(let i=start; i<g.p.length; i+=3) {
    const t=.24*Math.max(0,1-g.p[i+1]/.25);
    for(let j=0; j<3; j++) g.c[i+j]+=(dust[j]-g.c[i+j])*t;
  }
}
function handle(g,x,y,z,seg=8) {
  // Return bends carry the grip clear of the faceplate.
  const stations=[[-.083,0,-1,0],[-.083,-.03,-1,0],[-.078,-.042,-.707,-.707],
    [-.066,-.047,0,-1],[.066,-.047,0,-1],[.078,-.042,.707,-.707],
    [.083,-.03,1,0],[.083,0,1,0]];
  const base=g.p.length/3;
  for(const [dy,dz,ny,nz] of stations) for(let i=0;i<seg;i++) {
    const t=i*2*Math.PI/seg, n=[Math.cos(t),ny*Math.sin(t),nz*Math.sin(t)];
    g.vert([x+.008*n[0],y+dy+.008*n[1],z+dz+.008*n[2]],n,[i/seg,dy],iron);
  }
  for(let k=0;k<stations.length-1;k++) for(let i=0;i<seg;i++) {
    const a=base+k*seg+i,b=base+k*seg+(i+1)%seg;
    g.i.push(a,b,b+seg,a,b+seg,a+seg);
  }
}
// A pierced eye at the latch, with a real opening for the shackle.
function hasp(g,x,y,z) {
  const count=7;
  const rim=(r,k,depth)=>[x+r*Math.cos(k*2*Math.PI/count),y+r*Math.sin(k*2*Math.PI/count),depth];
  for(let i=0;i<count;i++) {
    const j=i+1, back=z+.004;
    for(const [depth,reverse] of [[z,true],[back,false]]) {
      const p=[rim(.014,i,depth),rim(.014,j,depth),rim(.008,j,depth),rim(.008,i,depth)];
      g.quad(...(reverse?p.reverse():p),iron);
    }
    for(const [r,reverse] of [[.014,false],[.008,true]]) {
      const p=[rim(r,i,z),rim(r,j,z),rim(r,j,back),rim(r,i,back)];
      g.quad(...(reverse?p.reverse():p),iron);
    }
  }
}
function track(g,low,z,length) {
  const half=length/2;
  block(g,0,0,length,.50,0,.015,concrete,'-y+y');
  const rand=rng(67), bands=[-.25,z-.08,z-.02,z+.02,z+.08,.25];
  const cast=(a,b,c,stain)=>{
    const row=bands.map((_,i)=>i===2||i===3?mix(c,rust,stain):c);
    for(let i=1;i<bands.length;i++) {
      const n=bands[i],f=bands[i-1];
      g.quad([a,.015,n],[b,.015,n],[b,.015,f],[a,.015,f],[row[i],row[i],row[i-1],row[i-1]],
        {uv:[[a,n],[b,n],[b,f],[a,f]]});
    }
  };
  const slabs=Math.max(1,Math.round(length/.7));
  if(low) cast(-half,half,concrete,.38);
  else for(let i=0;i<slabs;i++) {
    const a=-half+i*length/slabs,b=a+length/slabs,last=i===slabs-1;
    cast(a+(i?.006:0),b-(last?0:.006),lin(0xc5bfb0,.96+.08*rand()),.33+.13*rand());
    if(!last) cast(b-.006,b+.006,mix(concrete,iron,.32),.40);
  }
  const start=g.c.length;
  extrude(g,[[.015,z-.02],[.032,z-.004],[.032,z+.004],[.015,z+.02]],-half,half,false,iron);
  // The narrow second face is polished by wheel contact.
  for(let i=start+12;i<start+24;i++) g.c[i]=zinc[(i-start)%3];
}
// Subdivide the actual rail or cheek face so the wash ends softly without a decal.
function stainedFace(g,left,right,bottom,top,z,color,stains,side=-1) {
  const column=(x,length,strength)=>[
    {p:[x,top,z],c:mix(color,rust,strength)},
    {p:[x,Math.max(bottom+.0002,top-length),z],c:color},
    {p:[x,bottom,z],c:color}
  ];
  const columns=[column(left,.02,0)];
  for(const {x,width,length} of stains) {
    columns.push(column(x-width,length*.62,0),column(x,length,.56),column(x+width,length*.44,0));
  }
  columns.push(column(right,.02,0));
  for(let i=1;i<columns.length;i++) for(let j=0;j<2;j++) {
    const a=columns[i-1],b=columns[i],strip=[a[j],b[j],b[j+1],a[j+1]];
    if(side>0) strip.reverse();
    g.quad(...strip.map(v=>v.p),strip.map(v=>v.c),{uv:strip.map(({p})=>[side*p[0],p[1]])});
  }
}
function wheel(g,x,z,low) {
  if(low) { block(g,x,z,.142,.069,.032,.15,iron,'+y-y'); return; }
  // The groove follows the crown of the inverted angle, leaving both flanges visible.
  const radius=[.060,.060,.050,.050,.060,.060], offset=[-.020,-.014,-.004,.004,.014,.020];
  for(let i=1;i<offset.length;i++) tube(g,[x,.082,z+offset[i-1]],[x,.082,z+offset[i]],
    radius[i-1],radius[i],16,i===1 || i===5 ? iron : tread,{caps:i===1?'a':i===5?'b':''});
  for(const side of [-1,1]) {
    const c=z+side*.032;
    block(g,x,c,.145,.009,.072,.156,iron,side>0?'+z':'-z');
    tube(g,[x,.085,c],[x,.085,c+side*.012],.014,.014,6,zinc,{caps:'b'});
    stainedFace(g,x-.0725,x+.0725,.072,.156,c+side*.0045,iron,
      [{x:x+.032,width:.019,length:.072}],side);
  }
}
// Fixed post behind the leaf, with two rollers either side of the top rail (top = top of the leaf).
function guide(g,x,z,top,low,enamel) {
  const rear=z+.125;
  block(g,x,rear,.17,.148,.015,.033,iron,'-y');
  block(g,x,rear,.10,.10,.033,top+.12,enamel,'-y');
  block(g,x,(rear+z-.062)/2,.15,rear-z+.062,top+.056,top+.074,enamel);
  if(low) return;
  for(const dx of [-.065,.065]) for(const dz of [-.060,.060])
    rod(g,x+dx,rear+dz,.033,.047,.011,.011,6,zinc,'b');
  for(const side of [-1,1]) {
    rod(g,x,z+side*.049,top-.041,top+.048,.018,.018,10,iron,'ab');
    rod(g,x,z+side*.049,top+.048,top+.08,.007,.007,6,zinc,'b');
  }
}
function slidinggate(ctx,{ detail, width=7.4, height=2.4, color, rusty=false, net:netted=false, split=false }) {
  const g=new Geo(),low=detail==='low',z=-.0525, enamel=paint(color,rusty,low);
  const base=rusty && !low ? new Geo() : g; // rust belongs on the paint, not on the concrete
  const fixed=split ? new Geo() : null;     // split: track and guide post come as a part of their own, for a leaf that slides
  const end=width/2-.08, inner=end-.03;     // centre line of the end stiles, length of the rails
  const bayCount=Math.max(1,Math.round(2*end/2.65)), bay=2*end/bayCount;
  const perBay=Math.max(1,Math.round(bay/.126)-1);
  const xs=[], stiles=[];
  for(let k=0;k<bayCount;k++) {
    if(k) stiles.push(-end+k*bay);
    for(let i=1;i<=perBay;i++) xs.push(-end+bay*(k+i/(perBay+1)));
  }
  // from photo 4: the upper rail lies about a quarter of the way down from the top rail.
  const y0=.24, y1=height-.06, mid=height-.03-.26*(height-.22);
  const rand=rng(119), stains=[];
  for(let i=3;i<xs.length;i+=7)
    stains.push({x:xs[i],length:.045+.042*rand(),width:.014+.009*rand()});
  track(fixed || base,low,z,width);
  const still=fixed ? fixed.p.length : 0;
  const start=g.p.length;
  for(const [y,h] of [[height-.03,.06],[.19,.10]]) {
    if(low) block(g,0,z,2*inner,.06,y-h/2,y+h/2,enamel,'-x+x');
    else bevel(g,-inner,inner,y,z,h,.06,false,enamel,false,y>1?{top:true}:{stains});
  }
  for(const x of [-end,end]) {
    if(low) block(g,x,z,.06,.06,.14,height,enamel);
    else bevel(g,.14,height,z,x,.06,.06,true,enamel,true);
  }
  for(const x of stiles) {
    if(low) face(g,x,z-.015,.03,y0,y1,enamel);
    else block(g,x,z,.03,.03,y0,y1,enamel,'+y-y');
  }
  block(g,0,z-.018,2*inner,.012,mid-.025,mid+.025,enamel,'-x+x');
  bars(g,xs,z,y0,y1,low,enamel);
  if(!low) {
    block(g,-end+.06,z-.034,.15,.016,.935,1.165,enamel);
    handle(g,-end+.09,1.05,z-.042);
    block(g,-end+.012,z-.054,.081,.014,1.015,1.043,iron);
    hasp(g,-end+.02,1.049,z-.064);
  }
  weather(g,start);
  for(let k=0;k<=bayCount;k++) wheel(base,(end-.13)*(2*k/bayCount-1),z,low);
  guide(fixed || g,end-.08,z,height,low,enamel);
  if(fixed) weather(fixed, still);
  const extra=netted ? [net(ctx,low,-inner,inner,.17,mid,z+.047)] : [];
  return finish(ctx,'slidinggate',g,low,width,.50,height+.12,{extra,rusty,base,fixed});
}

// from photo 4: the wicket is as tall as the main gate beside it.
function wicketgate(ctx,{detail, width=1.3, height=2.4, color, rusty=false, net:netted=false}) {
  const g=new Geo(), low=detail==='low', enamel=paint(color,rusty,low);
  const base=rusty && !low ? new Geo() : g;
  const post=width/2-.06, stile=width/2-.17, rail=2*stile-.04, top=height+.10;
  const s=width/2-.65; // latch and hinges keep their distance to the posts
  block(base,0,0,width,.3,0,.02,concrete,'-y');
  const start=g.p.length;
  for(const x of [-post,post]) {
    block(g,x,0,.08,.08,.02,low?top+.01:top,enamel,'-y'+(low?'':'+y'));
    if(!low) block(g,x,0,.09,.09,top,top+.01,enamel,'-y');
  }
  for(const x of [-stile,stile]) {
    if(low) face(g,x,-.02,.04,.10,height,enamel);
    else block(g,x,0,.04,.04,.10,height,enamel);
  }
  const count=Math.max(1,Math.round(rail/.115)), pitch=rail/count;
  for(const y of [.12,height-.02]) {
    if(low) face(g,0,-.02,rail,y-.02,y+.02,enamel);
    else {
      const start=g.c.length;
      block(g,0,0,rail,.04,y-.02,y+.02,enamel,y<1?'-x+x-z':'-x+x');
      if(y<1) stainedFace(g,-rail/2,rail/2,.10,.14,-.02,enamel,[{x:1.5*pitch,width:.016,length:.04}]);
      for(let i=start;i<g.c.length;i+=3) {
        if(y>1 && g.n[i+1]<-.99) for(let j=0;j<3;j++) g.c[i+j]*=1.35;
        if(y<1 && g.n[i+1]>.99) for(let j=0;j<3;j++) g.c[i+j]=mix(enamel,dust,.20)[j];
      }
    }
  }
  bars(g,Array.from({length:count},(_,i)=>(i-(count-1)/2)*pitch),0,.14,height-.04,low,enamel);
  if(!low) {
    for(const y of [.36,height-.32]) {
      for(const [dy,x] of [[-.031,s+.56],[.031,s+.49]]) {
        block(g,x,-.017,.073,.012,y+dy-.023,y+dy+.023,enamel,'+z');
        rod(g,s+.525,-.023,y+dy-.029,y+dy+.029,.016,.016,8,iron,'b');
      }
      rod(g,s+.525,-.023,y+.061,y+.066,.009,.009,6,zinc,'b');
    }
    block(g,-s-.44,-.021,.13,.022,.92,1.196,enamel);
    for(const x of [-.563,-.481,-.415]) block(g,x-s,-.041,.025,.032,.964,.996,iron);
    tube(g,[-s-.58,.98,-.05],[-s-.385,.98,-.05],.009,.009,8,zinc,{caps:'ab'});
    rod(g,-s-.397,-.05,.978,1.018,.007,.007,8,zinc,'b');
    block(g,-s-.454,-.054,.023,.018,.939,.966,iron);
    hasp(g,-s-.454,.935,-.065);
    handle(g,-s-.432,1.10,-.032,6);
  }
  weather(g,start);
  const extra=netted ? [net(ctx,low,-stile,stile,.12,height-.04,.036)] : [];
  return finish(ctx,'wicketgate',g,low,width,.30,top+.01,{extra,rusty,base});
}

function flagpole(ctx,{detail}) {
  const g=new Geo(),low=detail==='low';
  if(low) block(g,0,0,.45,.45,0,.10,plaster,'-y');
  else {
    block(g,0,0,.45,.45,0,.09,mix(plaster,dust,.08),'-y+y');
    const corners=[[-1,1],[1,1],[1,-1],[-1,-1]];
    const rim=(s,y)=>corners.map(([x,z])=>[x*s,y,z*s]);
    const a=rim(.225,.09),b=rim(.215,.10);
    for(let i=0;i<4;i++) { const j=(i+1)%4; g.quad(a[i],a[j],b[j],b[i],plaster); }
    g.quad(...b,plaster);
    block(g,0,0,.30,.30,.10,.112,white,'-y');
    for(const x of [-.116,.116]) for(const z of [-.116,.116]) {
      rod(g,x,z,.112,.127,.015,.015,6,zinc,'b');
      rod(g,x,z,.127,.134,.008,.008,6,iron,'b');
    }
  }
  if(low) rod(g,0,0,.10,9,.045,.0225,6,white,'b');
  else {
    rod(g,0,0,.112,.137,.055,.045,12,white);
    for(let i=0;i<4;i++) {
      // Two cheeks and the sloping edge of each radial welded gusset.
      const pt=(r,y,t)=>[[r,y,t],[-t,y,r],[-r,y,-t],[t,y,-r]][i];
      const cheek=t=>[pt(.043,.112,t),pt(.095,.112,t),pt(.043,.172,t)];
      const a=cheek(-.0025),b=cheek(.0025);
      for(const [pts,sign] of [[a,-1],[b,1]]) {
        const n=pt(0,0,sign), order=sign>0?pts:[...pts].reverse();
        g.i.push(...order.map(p=>g.vert(p,n,[p[0]+p[2],p[1]],white)));
      }
      g.quad(a[1],a[2],b[2],b[1],white);
    }
    const sections=[[.112,.045,.24,.0447],[.24,.0447,3.4,.038],[3.4,.036,6.4,.030],[6.4,.028,8.945,.0225]];
    for(const [y,r,end,tip] of sections)
      tube(g,[0,y,0],[0,end,0],r,tip,14,y<.2?mix(white,dust,.18):white,{colorB:white});
    for(const [y,r] of [[3.4,.041],[6.4,.0325]]) rod(g,0,0,y-.02,y+.023,r,r,14,white,'ab');
    rod(g,0,0,8.922,8.968,.031,.031,12,white,'b');
    rod(g,0,0,8.968,9,.031,.009,12,white,'b');
    tube(g,[-.011,8.935,-.039],[.011,8.935,-.039],.027,.027,10,zinc,{caps:'ab'});
    block(g,0,-.055,.024,.057,1.189,1.212,white);
    tube(g,[0,1.145,-.088],[0,1.256,-.081],.007,.007,6,zinc,{caps:'ab'});
    tube(g,[0,1.205,-.086],[0,8.94,-.064],.003,.003,4,lin(0xc8bfab));
  }
  return finish(ctx,'flagpole',g,low,.45,.45,9);
}

// The socket hides the clipped southern latitude. A single vertex closes the crown.
function globe(g,low) {
  const n=low?7:20, bands=low?4:10, color=lin(0xe6e2d4);
  const start=-1.20;
  for(let j=0;j<bands;j++) {
    const lower=4;
    const lat=low?[-62,-28,8,45][j]*Math.PI/180 : j<lower ? start*(1-j/lower) : (Math.PI/2)*(j-lower)/(bands-lower);
    const shade=color.map((v,k)=>v*(1+Math.max(0,-Math.sin(lat))*[.035,.08,.14][k]));
    for(let i=0;i<n;i++) {
      const t=2*Math.PI*i/n, normal=[Math.cos(t)*Math.cos(lat),Math.sin(lat),Math.sin(t)*Math.cos(lat)];
      g.vert([normal[0]*.13,.92+normal[1]*.13,normal[2]*.13],normal,[i/n,j/bands],shade);
    }
  }
  const top=g.vert([0,1.05,0],[0,1,0],[.5,1],color);
  for(let j=0;j<bands;j++) for(let i=0;i<n;i++) {
    const a=j*n+i,b=j*n+(i+1)%n;
    if(j===bands-1) g.i.push(a,top,b);
    else g.i.push(a,a+n,b+n,a,b+n,b);
  }
}
function lowLampBase(g) {
  // One rear corner of the little pad runs down to grade.
  const top=[[.11,.032,.11],[.11,.032,-.11],[-.11,.032,-.11],[-.11,0,.11]];
  g.quad(...top,concrete);
  for(let i=0;i<4;i++) {
    const a=top[i],b=top[(i+1)%4],c=[b[0],0,b[2]],d=[a[0],0,a[2]];
    if(a[1] && b[1]) g.quad(b,a,d,c,concrete);
    else {
      const pts=a[1]?[b,a,d]:[b,a,c];
      const n=[Math.sign(a[0]+b[0]),0,Math.sign(a[2]+b[2])];
      g.i.push(...pts.map(p=>g.vert(p,n,[p[0]+p[2],p[1]],concrete)));
    }
  }
  // Stitch the five-sided stem directly to the seven-sided opal rim.
  const lat=-62*Math.PI/180, ring=(n,r,y,slope=0)=>Array.from({length:n},(_,i)=>{
    const t=i*2*Math.PI/n;
    const scale=1/Math.hypot(1,slope);
    return g.vert([Math.cos(t)*r,y,Math.sin(t)*r],
      [Math.cos(t)*scale,slope*scale,Math.sin(t)*scale],[r*t,y],dark);
  });
  const bottom=ring(5,.03,.032), neck=ring(5,.03,.777);
  const rim=ring(7,.13*Math.cos(lat),.92+.13*Math.sin(lat),-.48);
  for(let i=0;i<5;i++) {
    const j=(i+1)%5;
    g.i.push(bottom[i],neck[i],neck[j],bottom[i],neck[j],bottom[j]);
  }
  let i=0,j=0;
  while(i<5 || j<7) {
    if((i+1)*7<(j+1)*5) {
      g.i.push(neck[i%5],rim[j%7],neck[(i+1)%5]);
      i++;
    } else {
      g.i.push(neck[i%5],rim[j%7],rim[(j+1)%7]);
      j++;
    }
  }
}
function bollardlight(ctx,{detail,lit=false}) {
  const g=new Geo(), glass=new Geo(),low=detail==='low',n=12;
  if(low) lowLampBase(g);
  else {
    block(g,0,0,.22,.22,0,.032,concrete,'-y');
    rod(g,0,0,.032,.044,.06,.06,n,dark,'b');
    for(let i=0;i<3;i++) {
      const t=i*2*Math.PI/3;
      rod(g,.047*Math.cos(t),.047*Math.sin(t),.044,.051,.007,.007,5,zinc,'b');
    }
    rod(g,0,0,.751,.766,.036,.036,n,iron,'b');
    rod(g,0,0,.044,.777,.03,.03,n,dark);
    rod(g,0,0,.772,.795,.032,.053,n,dark);
    rod(g,0,0,.795,.803,.053,.053,n,dark,'b');
  }
  globe(glass,low);
  const material=cached(ctx,'gate-opal-'+low+'-'+lit,()=>{
    const options={vertexColors:true,emissive:lit?0xffc888:0x000000,emissiveIntensity:.45};
    return low ? new ctx.THREE.MeshStandardMaterial(options) :
      new ctx.THREE.MeshStandardMaterial({...options,roughness:.35});
  });
  return finish(ctx,'bollardlight',g,low,.26,.26,1.05,{extra:[{name:'opal-globe',geo:glass,material}]});
}
export const BUILDERS={slidinggate,wicketgate,flagpole,bollardlight};
