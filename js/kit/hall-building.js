// Factory envelope, lighting and reception stair. All dimensions in metres.
import { Builder, canvasTexture, finish, materials } from './hall-common.js';

const flange = 0xcfd0c6, web = 0xbec1b5, plate = 0xa7aba0;
const sheetCache = new WeakMap();
const guardCache = new WeakMap();

function profile(b, points, width, color, opts) {
  const area = points.reduce((sum, [x,y], i) => {
    const next = points[(i + 1) % points.length];
    return sum + x * next[1] - y * next[0];
  }, 0);
  b.extrude(area > 0 ? points : points.slice().reverse(), -width / 2, width / 2, color, opts);
}

// Welded tapered sections meet on a diagonal knee cut; each half is built from eave to ridge.
function portalframe({ p, s, low }, { span = 30, eave = 7.5, ridge = 9, columns = [], side = 'both' }) {
  const half = span / 2, slope = (ridge - eave) / half, top = x => eave + x * slope;
  const stations = [.8, half / 3, half * .78, half], depths = [.8, .5, .5, .65];
  const soffit = x => {
    const i = Math.max(1, stations.findIndex(v => v >= x));
    return top(x) - depths[i-1] - (depths[i] - depths[i-1]) * (x - stations[i-1]) / (stations[i] - stations[i-1]);
  };
  for (const dir of [-1, 1]) {
    if ((dir === -1 && side === 'right') || (dir === 1 && side === 'left')) continue;
    for (const b of [p,s]) b.at(dir * half, 0, 0, 0, dir < 0 ? 0 : Math.PI);
    const knee = soffit(.8), foot = .085, startVertex=p.p.length;
    const col = [[0,foot],[.35,foot],[.8,knee],[0,eave]];
    const beam = [[0,eave],[half,ridge],...stations.map(x => [x,soffit(x)]).reverse()];
    if (low) {
      p.box(.175,0,0,.45,foot,.40,plate,{faces:'xXzZY'});
      profile(p,col,.25,web,{ao:[.72,1]});
      profile(p,beam,.25,flange);
    } else {
      profile(p,col,.008,web,{ao:[.90,1],sides:false});
      profile(p,[[0,foot],[.014,foot],[.014,eave-.014],[0,eave]],.25,flange);
      profile(p,[[.336,foot],[.35,foot],[.8,knee],[.786,knee+.014]],.25,flange);
      profile(p,beam,.008,web,{sides:false});
      profile(p,[[0,eave],[half,ridge],[half,ridge-.014],[.014,eave-.014]],.25,flange);
      for (let j = 1; j < stations.length; j++) {
        const a = stations[j-1], b = stations[j];
        profile(p,[[a,soffit(a)],[b,soffit(b)],[b,soffit(b)+.014],[a,soffit(a)+.014]],.25,flange);
      }
      p.box(.175,0,0,.49,.06,.44,0x99978a,{faces:'xXzZY'});
      p.box(.175,.06,0,.45,.025,.4,plate);
      for (const x of [.012,.338]) for (const z of [-.155,.155]) {
        s.cyl([x,foot,z],[x,foot+.034,z],.022,0x898a80,{seg:6});
      }
      for (const dx of [-.015,.012]) {
        profile(p,[[dx,eave],[dx+.014,eave],[.8+dx+.014,knee],[.8+dx,knee]],.29,plate);
      }
      for (const t of [.20,.74]) for (const z of [-.094,.094]) {
        const x = .8*t, y = eave + (knee-eave)*t;
        s.cyl([x-.022,y-.022,z],[x-.04,y-.04,z],.021,0x96998d,{seg:4});
      }
      const count = Math.ceil((half-.8)/1.8);
      for (let i=0;i<=count;i++) {
        const x = .8+(half-.8)*i/count, y = soffit(x)+.015, h = top(x)-.015-y;
        if ((i && i%3===0) || i===count) {
          for (const dx of (i===count ? [-.012] : [-.012,.012])) p.box(x+dx,y-.035,0,.018,h+.07,.285,plate);
        } else {
          for (const z of [-.057,.057]) p.box(x,y,z,.009,h,.106,0xb7baae,{faces:'xX'+(z<0?'z':'Z')});
        }
      }
      // Dust rises from the grout and fades into the painted section.
      for (let i=startVertex;i<p.p.length;i+=3) {
        if (dir*p.p[i] <= 0 || p.p[i+1]<foot || p.p[i+1]>.61) continue;
        const f=.79+.21*(p.p[i+1]-foot)/(.61-foot);
        for(let k=0;k<3;k++) p.c[i+k]*=f;
      }
    }
    for (let i=startVertex; i<p.n.length; i+=3) {
      if (p.n[i+1]<-.7 && p.p[i+1]>=knee-.02) {
        p.c[i]*=.88;
        p.c[i+2]*=1.24;
      }
    }
    p.pop(); s.pop();
  }
  for (const x of columns) {
    const run=half-Math.abs(x), h=soffit(Math.max(.8,run));
    if (low) p.box(x,0,0,.30,h,.20,web);
    else {
      p.box(x,0,0,.40,.025,.32,plate,{faces:'xXzZY'});
      p.box(x,.025,0,.274,h-.05,.008,web,{faces:'zZ',ao:[.75,1]});
      for(const dx of [-.143,.143]) p.box(x+dx,.025,0,.014,h-.05,.2,flange,{faces:'xXzZ',ao:[.76,1]});
      p.box(x,h-.025,0,.37,.025,.25,plate,{faces:'xXzZy'});
    }
  }
}

function roofMaterials(ctx, low) {
  const T = ctx.THREE;
  let set = sheetCache.get(T);
  if (!set) sheetCache.set(T, set = {});
  const resolution=ctx.isPhone || ctx.textureQuality==='low'?'small':'full';
  set=set[resolution] ||= {};
  const key = low ? 'low' : 'high';
  if (set[key]) return set[key];
  const map = set.map ||= canvasTexture(ctx,512,(g,n,random)=>{
    g.fillStyle='#f3f5f2'; g.fillRect(0,0,n,n);
    for(let i=0;i<8;i++){
      const y=i*n/8, width=12+4*random();
      const grad=g.createLinearGradient(0,y,0,y+width);
      const shadow=i%4===0?'#ced3d0':random()<.5?'#d7dad6':'#d4d8d4';
      for(const [a,c] of [[0,'#f3f5f2'],[.28,shadow],[.47,'#e0e4df'],[.67,'#fafbf7'],[1,'#f3f5f2']]) grad.addColorStop(a,c);
      g.fillStyle=grad; g.fillRect(0,y,n,width);
    }
    for(let i=0;i<1600;i++){g.fillStyle='rgba(105,113,110,.04)';g.fillRect(random()*n,random()*n,4+random()*14,1);}
    // Solid atlas swatch keeps the purlins darker in both diffuse and emissive light.
    g.fillStyle='#97948b'; g.fillRect(n*.875,0,n*.125,n);
  });
  const params={vertexColors:true,map,emissive:0xf4f7f5,emissiveMap:map,emissiveIntensity:.32};
  const mat=low?new T.MeshStandardMaterial(params):new T.MeshStandardMaterial({...params,roughness:.75,metalness:.08});
  mat.name='hall-ribbed-roof';
  const exterior=materials(ctx,low?'low':'high').paint.clone();
  exterior.map=map;
  exterior.name='hall-roof-exterior';
  return set[key]={interior:mat,exterior};
}

// Openings of one slope (dir -1 = left, -X; 1 = right, +X) as rectangles on the sheet: x up the slope from the eave, z along the bay.
// skylights: true = one pair of sheets half way up each slope; false or [] = none; or a list of { side, fromRidge, z, length, width }:
//   side 'left', 'right' or 'both' (default); fromRidge = plan distance from the ridge to the centre; z = centre, from the middle of the bay;
//   length = across the slope in plan (default 3.0); width = along the bay (default 1.0). What lies beyond the bay or the slope is cut off.
// Site data to kit (x = u, z = -v): a SKYLIGHTS entry k in the bay centred on v0 is
//   { side: k.u < 0 ? 'left' : 'right', fromRidge: Math.abs(k.u), z: v0 - k.v, length: k.len, width: k.wid }.
function roofOpenings(skylights, dir, { run, crest, angle, end }) {
  if(!skylights) return [];
  if(!Array.isArray(skylights)) {
    const long=Math.min(1.5,run*.32), wide=Math.min(1,end*.8);
    return [{x0:run/2-long,x1:run/2+long,z0:-wide,z1:wide}];
  }
  const cos=Math.cos(angle), mm=v=>Math.round(v*1000)/1000, clip=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
  return skylights.filter(({side='both'})=>{
    if(!['left','right','both'].includes(side)) throw new Error(`purlinbay: unknown skylight side "${side}"`);
    return side==='both' || side===(dir<0?'left':'right');
  }).map(({fromRidge=run*cos/2,z=0,length=3,width=1})=>({
    x0:clip(mm(crest-(fromRidge+length/2)/cos),0,crest), x1:clip(mm(crest-(fromRidge-length/2)/cos),0,crest),
    z0:clip(mm(-dir*z-width/2),-end,end), z1:clip(mm(-dir*z+width/2),-end,end),   // the right slope is turned round: its z runs backwards
  })).filter(o=>o.x1>o.x0 && o.z1>o.z0);
}

// Cold-formed Z sections and lapped roof deck laid out in slope coordinates.
function purlinbay({p,g,r,low}, {span=30,eave=7.5,ridge=9,bay=7.5,spacing=1.45,skylights=true,sheet=true,girts=true}) {
  const half=span/2, angle=Math.atan2(ridge-eave,half), run=Math.hypot(half,ridge-eave), end=bay/2;
  for(const dir of [-1,1]){
    for(const b of [p,g,r]) b.at(dir*half,eave,0,0,dir<0?0:Math.PI,angle);
    // Two surfaces allow unique inside/outside normals and continuous longitudinal ribs.
    function skin(b,x0,x1,z0,z1,y,color,shade=1){
      if(x1<=x0 || z1<=z0) return;
      const a=[x0,y,z0], c=[x1,y,z1];
      b.quad(a,[x1,y,z0],c,[x0,y,z1],color,{uv:[x0/2,z0/2,x1/2,z1/2],both:true,shade});
    }
    const crest=run+.203*Math.tan(angle), openings=roofOpenings(skylights,dir,{run,crest,angle,end});
    if(sheet) {
      function deck(a,b,z0,z1) {
        const y=.203, color=0xb1bcb9, u0=.01+.85*a/crest, u1=.01+.85*b/crest;
        r.quad([a,y,z0],[b,y,z0],[b,y,z1],[a,y,z1],color,{uv:[u0,z0/2,u1,z1/2]});
        p.quad([a,y,z1],[b,y,z1],[b,y,z0],[a,y,z0],0xaeb0a4,{uv:[u0,z1/2,u1,z0/2]});
      }
      // Strips across the slope, each cut where an opening lies in it.
      const cuts=(from,to,list)=>[...new Set([from,to,...list])].sort((a,b)=>a-b);
      const xs=cuts(0,crest,openings.flatMap(o=>[o.x0,o.x1]));
      for(let i=1;i<xs.length;i++){
        const x=(xs[i-1]+xs[i])/2, strip=openings.filter(o=>o.x0<x && x<o.x1);
        const zs=cuts(-end,end,strip.flatMap(o=>[o.z0,o.z1]));
        for(let j=1;j<zs.length;j++){
          const z=(zs[j-1]+zs[j])/2;
          if(!strip.some(o=>o.z0<z && z<o.z1)) deck(xs[i-1],xs[i],zs[j-1],zs[j]);
        }
      }
    }
    const framingUV=r.t.length;
    const lap=.04;   // the daylight panel runs on under the sheet, so that no sky shows in the step between them
    for(const [k,{x0,x1,z0,z1}] of openings.entries()) {
      if(low) { skin(g,x0-lap,x1+lap,z0-lap,z1+lap,.193,0xe5e7e1); continue; }
      // Sheets 1 m wide side by side, brightest in the middle of their length, with a dark lap between them.
      const mid=(x0+x1)/2, sheets=Math.max(1,Math.round(z1-z0)), wide=(z1-z0)/sheets;
      for(let i=0;i<sheets;i++){
        const seam=z0+i*wide, a=i?seam:z0-lap, b=i<sheets-1?seam+wide:z1+lap, col=(i+k)%2?0xecebe2:0xe1e6df;
        skin(g,x0-lap,mid,a,b,.193,col,[.70,1,.97,.76]);
        skin(g,mid,x1+lap,a,b,.193,col,[1,.74,.78,.97]);
        if(i) skin(r,x0,x1,seam-.015,seam+.015,.182,0x8d9187);
      }
    }
    const count=Math.max(2,Math.round(run/spacing));
    const centers=Array.from({length:count+1},(_,i)=>.073+(run-.146)*i/count);
    if(!low) centers.push(.225);
    for(const [i,x] of centers.entries()){
      const color=[0x9b9990,0xa09d95,0x97958c][i%3];
      if(low){
        r.quad([x,0,-end],[x,0,end],[x,.2,end],[x,.2,-end],color,{both:true});
        continue;
      }
      // Sheet-metal folds retain their visible lips when viewed along the bay.
      const fold=(x0,y0,x1,y1,z0,z1,c)=>r.quad([x0,y0,z0],[x1,y1,z0],[x1,y1,z1],[x0,y0,z1],c,{both:true});
      const zed=(k,z0,z1,lap)=>{
        fold(k,0,k,.20,z0,z1,color);
        if(!lap) fold(k,.2,k+.065,.2,z0,z1,0xa5a299);
        const flangeY=lap?.006:0;
        fold(k-.065,flangeY,k,flangeY,z0,z1,0xa09f98);
        if(!lap) fold(k-.065,0,k-.07,.018,z0,z1,0xa4a29a);
      };
      zed(x,-end,end,false);
      for(const sign of [-1,1]){
        const z0=sign<0?-end:Math.max(0,end-.6), z1=sign<0?Math.min(0,.6-end):end;
        zed(x+.007,z0,z1,true);
        if(i%2===0) {
          const z=sign*end;
          const a=[x,.095,z-sign*.39], b=[x,-.36,z];
          r.quad(a,b,[x+.032,b[1],b[2]],[x+.032,a[1],a[2]],color,{both:true});
          r.quad(a,[x,a[1]+.022,a[2]+sign*.024],[x,b[1]+.022,b[2]+sign*.024],b,color,{both:true});
        }
      }
    }
    if(!low) r.cyl([.073,.09,0],[run-.073,.09,0],.007,0xa3a19a,{seg:5,caps:false});
    for(const b of [p,g,r]) b.pop();
    if(girts) for(let i=0;i<4;i++){
      const x=dir*half,y=2.4+1.8*i;
      r.box(x,y,0,.07,.145,bay,0x9e9c93,{faces:low?(dir<0?'X':'x'):'yY'+(dir<0?'X':'x')});
    }
    for(let i=framingUV;i<r.t.length;i+=2){
      r.t[i]=.94;
      r.t[i+1]=.5;
    }
  }
}

// Recessed sliding daylight sash with separate interior and weather faces.
function highwindow({p,g,s,low},{width=1,height=3,depth=.16}){
  const half=width/2, d=depth/2, frame=0x555955;
  for(const [y,h] of [[0,height*.2],[height*.28,height*.72]]){
    const ring=(w,bottom,h,z,lip,thick,col)=>{
      for(const sign of [-1,1]) p.box(sign*(w-lip)/2,bottom,z,lip,h,thick,col);
      for(const yy of [bottom,bottom+h-lip]) p.box(0,yy,z,w-2*lip,lip,thick,col);
    };
    if(low) {
      ring(width,y,h,0,.035,depth,frame);
    } else {
      ring(width,y,h,0,.019,depth,0xa2a399);
      ring(width-.038,y+.019,h-.038,-.012,.031,depth*.53,frame);
      ring(width-.10,y+.05,h-.10,-.006,.012,depth*.35,0x73786e);
      for(const sign of [-1,1]) p.box(sign*(half-.011),y,-d,.037,h,.012,0xb8b8aa);
    }
    const margin=low?.035:.062;
    for(const sign of [-1,1]){
      const a=sign<0?-half+margin:0,b=sign<0?0:half-margin;
      const z=sign*.006, col=sign<0?0xe5e4d9:0xdce4df;
      const levels=low?[0,1]:[0,.12,.46,.82,1];
      for(let j=1;j<levels.length;j++){
        const lo=levels[j-1],hi=levels[j],Y=t=>y+margin+t*(h-2*margin);
        const start=g.c.length;
        g.quad([b,Y(lo),z],[a,Y(lo),z],[a,Y(hi),z],[b,Y(hi),z],col,{shade:[.65+.34*lo,.68+.31*lo,.68+.31*hi,.65+.34*hi]});
        for(let k=0;k<4;k++) g.c[start+k*3+2]*=.86+.14*(k<2?lo:hi);
      }
      p.quad([a,y+margin,z+.004],[b,y+margin,z+.004],[b,y+h-margin,z+.004],[a,y+h-margin,z+.004],sign<0?0x9aa9ac:0xa4b1b0,{shade:[.77,.80,1,.98]});
    }
    p.box(0,y+margin,-.001,.024,h-2*margin,.043,frame);
    if(!low){
      p.box(.017,y+margin,.024,.009,h-2*margin,.014,0x7f867f);
      p.box(-.014,y+margin,-.02,.008,h-2*margin,.014,0x94978b);
      for(const sign of [-1,1]){
        const x=sign*(half-.037);
        for(const yy of [y+.082,y+h-.082]) s.cyl([x,yy,-depth*.33],[x,yy,-depth*.33-.006],.005,0x84857e,{seg:6});
      }
      s.box(.02,y+h*.42,-.033,.019,.10,.022,0x777a72,{bevel:.003});
      p.at(0,y+.010,-d+.014,-.16);
      p.box(0,0,0,width+.025,.012,.12,0xb4ad9a);p.pop();
    }
  }
  p.box(0,height*.20,0,width,height*.08,depth*.92,0x686a60);
  if(!low) {
    for(const y of [height*.20,height*.28-.014])p.box(0,y,-d+.008,width,.014,.05,0x85877a);
    p.at(0,height-.013,d+.012,.11);p.box(0,0,0,width+.045,.015,.085,0xa5a69b);p.box(0,-.012,.04,width+.045,.012,.005,0x8e948a);p.pop();
  }
}

// Perforations cut through the spine above the lamps; a loose feed loops into the end socket.
function striplight({p,g,s,low},{length=2.4,drop=.5,height=0,tubes=2}){
  const end=length/2, y=height, z=0, tube=.013, pieces=Math.max(1,Math.round(tubes));
  const metal=0xa8aaa1, socket=0x9b9d92;
  if(low){
    p.box(0,y+.029,0,length,.025,.045,metal);
    for(let i=0;i<pieces;i++){
      const x=-end+i*length/pieces, next=x+length/pieces;
      g.cyl([x+.014,y+tube,0],[next-.014,y+tube,0],tube,0xe9ebe3,{seg:5});
      p.box(x+.007,y,0,.014,.03,.028,socket);
    }
  } else {
    for(const sign of [-1,1]){
      s.box(0,y+.031,sign*.0215,length,.025,.002,metal,{faces:'xXzZY'});
      s.box(0,y+.054,sign*.018,length,.002,.008,0xbfc0b7,{faces:'yYzZ'});
    }
    const slots=Math.max(1,Math.round(length/.12)), pitch=length/slots;
    for(const sign of [-1,1]) s.box(0,y+.03,sign*.013,length,.002,.017,metal,{faces:'yYzZ'});
    for(let i=0;i<=slots;i++){
      const a=Math.max(-end,-end+i*pitch-pitch*.36),b=Math.min(end,-end+i*pitch+pitch*.36);
      s.box((a+b)/2,y+.03,0,b-a,.002,.009,metal,{faces:'xXyY'});
    }
    for(let i=0;i<pieces;i++){
      const a=-end+i*length/pieces,b=a+length/pieces, cap=Math.min(.024,(b-a)*.18);
      const start=g.c.length;
      g.cyl([a+cap,y+tube,0],[b-cap,y+tube,0],tube,0xe5e5dc,{seg:12,caps:false});
      for(let k=start;k<g.c.length;k+=3){
        const shade=.93-.15*g.n[k+1];
        for(let j=0;j<3;j++)g.c[k+j]*=shade;
      }
      for(const [x,sign] of [[a,1],[b,-1]]){
        s.cyl([x+sign*.008,y+tube,0],[x+sign*cap,y+tube,0],.0134,0xb3b6af,{seg:10});
        p.box(x+sign*.006,y+.001,0,.012,.031,.031,socket,{bevel:.002});
      }
    }
  }
  for(const sign of [-1,1]){
    const x=sign*length*.36, bottom=y+.055,top=bottom+drop;
    if(drop>0) s.cyl([x,bottom,z],[x,top,z],.0038,0xaaa99d,{seg:low?3:6,caps:false});
    if(!low){
      s.cyl([x,top-.01,z],[x,top,z],.008,0x878a81,{seg:6});
      s.cyl([x,bottom,z],[x,bottom+.01,z],.009,0x888a80,{seg:6});
      s.box(x,top,0,.037,.012,.027,metal,{bevel:.002});
    }
  }
  if(!low){
    const points=[[end*.72,y+.055+drop,.012],[end*.72+.025,y+.055+drop*.42,.024],[end*.84,y+.062,.033],[end*.93,y+.047,.018],[end-.018,y+.048,0]];
    for(let i=1;i<points.length;i++) p.cyl(points[i-1],points[i],.0032,0x5e615b,{seg:6,caps:false});
  }
}

// Folded granite stair on two concrete waist slabs; all three rail runs share the landing posts.
function roomstair({p,s,r:guard,low},{rise=3.9,width=1.45,mirror=false}){
  const step=rise/24,run=3.6,landing=width,front=-(run+landing)/2,rear=front+run;
  const side=mirror?-1:1, mid=rise/2, well=.15, inox=0xbfc1b7, stone=0x6a5558;
  const rail=(a,b,r,n=6)=>s.cyl(a,b,r,inox,{seg:n,caps:false});
  function ribbon(a,b,thickness){
    guard.quad(a,b,[b[0],b[1]-thickness,b[2]],[a[0],a[1]-thickness,a[2]],inox);
  }
  function post(x,foot,top,z){
    guard.quad([x-.016,foot,z-.012],[x+.016,foot,z+.012],[x+.016,top,z+.012],[x-.016,top,z-.012],inox);
  }
  for(const flight of [0,1]){
    const dir=flight?-1:1,x=dir*side*(width+well)/2,z=flight?rear:front,y=flight?mid:0;
    for(const b of [p,s,guard])b.at(x,y,z,0,-dir*Math.PI/2);
    const waist=Math.min(.17,step*1.2);
    if(low){
      const W=width/2, pitch=run/6, lift=mid/6;
      // Each side has a continuous waist and six triangles closing the tread ends.
      for(let i=0;i<6;i++){
        const a=i*pitch,b=(i+1)*pitch,h=(i+1)*lift;
        s.quad([a,h,W],[b,h,W],[b,h,-W],[a,h,-W],stone);
        p.quad([a,h-lift,-W],[a,h-lift,W],[a,h,W],[a,h,-W],0x5a4749);
        for(const sign of [-1,1]){
          const zSide=sign*W, verts=[[a,h-lift],[b,h],[a,h]];
          if(sign<0) verts.reverse();
          const ids=verts.map(([x,y])=>p.vert(x,y,zSide,0,0,sign,x/2,y/2,0xdfe3e4));
          p.i.push(...ids);
        }
      }
      for(const sign of [-1,1]){
        const zSide=sign*W;
        const face=[[0,0],[run,mid-waist],[run,mid]];
        if(sign<0) face.reverse();
        const ids=face.map(([x,y])=>p.vert(x,y,zSide,0,0,sign,x/2,y/2,0xdfe3e4));
        p.i.push(...ids);
      }
      p.quad([0,0,-W],[run,mid-waist,-W],[run,mid-waist,W],[0,0,W],0xdeebf3);
      if(flight) p.box(run-.002,mid-waist,0,.004,waist,width,0xdfe3e4,{faces:'X'});
      for(const sign of [-1,1]){
        const edge=sign*(W-.05), start=flight?-.18:.12, end=run-.18;
        const level=x=>step+(x-.12)*mid/run;
        for(const off of [.52,.95]) {
          const thick=off===.95?.05:.025;
          ribbon([start,level(start)+off,edge],[end,level(end)+off,edge],thick);
        }
        for(const pos of (sign===-side?[.12,run/2,run-.18]:[.12,run-.18])){
          const foot=(1+Math.floor(pos/pitch))*lift;
          post(pos,foot,level(pos)+.95,edge);
        }
      }
    } else {
      const bottom=t=>Math.max(0,(t-.3)*(mid-waist)/(run-.3));
      for(let i=0;i<12;i++){
        const a=i*.3,b=(i+1)*.3,h=(i+1)*step;
        for(const sign of [-1,1]){
          const zSide=sign*(width/2-.007);
          const pts=[[a,bottom(a),zSide],[b,bottom(b),zSide],[b,h-.025,zSide],[a,h-.025,zSide]];
          if(sign<0)pts.reverse();
          p.quad(...pts,0xdfe3e4,{shade:sign>0?[.84,.84,1,1]:[1,1,.84,.84]});
        }
        s.box((a+b-.02)/2,h-.025,0,.32,.025,width, stone,{faces:'xYzZ'});
        s.quad([a-.02,h-.025,-width/2],[a,h-.025,-width/2],[a,h-.025,width/2],[a-.02,h-.025,width/2],stone);
        p.box(a-.001,h-step,0,.003,step-.025,width,0x5a4749,{faces:'x'});
        p.box(a-.0205,h-.010,0,.002,.006,width,0x9a8c88,{faces:'x'});
      }
      const W=width/2-.007;
      for(const [a,b] of [[0,.3],[.3,run]]) p.quad([a,bottom(a),-W],[b,bottom(b),-W],[b,bottom(b),W],[a,bottom(a),W],0xdeebf3);
      p.box(run-.002,bottom(run),0,.004,waist-.025,2*W,0xc9c9bd,{faces:'X'});
      for(const sign of [-1,1]){
        const edge=sign*(width/2-.05);
        const start=flight?-.18:.12;
        for(const off of [.38,.66,.95]) rail([start,(flight?0:step)+off,edge],[run-.18,mid+off,edge],off===.95?.025:.0095,off===.95?7:4);
        for(const i of [0,3,6,9,11]){
          const pos=.12+i*.3, foot=(i+1)*step;
          rail([pos,foot,edge],[pos,foot+.95,edge],.019,4);
          s.cyl([pos,foot,edge],[pos,foot+.012,edge],.047,inox,{seg:5,caps:false,r2:.020});
        }
      }
      if(!flight) {
        const panelZ=side*(width/2-.10);
        p.at(0,0,panelZ);profile(p,[[.3,0],[run,0],[run,bottom(run)]],.07,0xdad8ce);p.pop();
      }
    }
    p.pop();s.pop();guard.pop();
  }
  const full=width*2+well, far=rear+landing-.05;
  p.box(0,mid-.15,rear+landing/2,full,low?.15:.126,landing,0xe0e9f0,{faces:low?'xXzyZ':'xXyYzZ'});
  s.box(0,mid-.024,rear+landing/2,full+.012,.024,landing,stone,{faces:low?'Y':'YxXzZ'});
  if(!low){
    const left=side*(width+well)/2-width/2,right=left+width;
    p.box((left+right)/2,mid-.075,rear-.318,width,.07,.012,0x292929);
    const pitch=.145;
    for(let a=left;a+.095<=right;a+=pitch) p.quad([a+.095,mid-.005,rear-.326],[a+.059,mid-.075,rear-.326],[a,mid-.075,rear-.326],[a+.036,mid-.005,rear-.326],0xc9a52c);
  }
  for(const h of (low?[.52,.95]:[.38,.66,.95])){
    const r=h===.95?.025:.0095, edge=full/2-.05;
    const landingRail=(a,b)=>low?ribbon(a,b,r*2):rail(a,b,r,5);
    landingRail([-edge,mid+h,far],[edge,mid+h,far]);
    for(const sign of [-1,1]) {
      const junction=rear+(sign===side?-.18:.18);
      landingRail([sign*edge,mid+h,junction],[sign*edge,mid+h,far]);
    }
    landingRail([side*(well/2+.05),mid+h,rear-.18],[-side*(well/2+.05),mid+h,rear+.18]);
  }
  if(low)for(const x of [-full/2+.05,full/2-.05])post(x,mid,mid+.95,far);
  if(!low)for(const x of [-full/2+.05,0,full/2-.05])rail([x,mid,far],[x,mid+.95,far],.019,6);
}

const items={portalframe,purlinbay,highwindow,striplight,roomstair};
export async function build(ctx,{item,detail='high',...options}){
  const make=()=>new Builder(ctx.THREE,{tile:2}), low=detail==='low';
  const p=make(),s=make(),g=make(),r=make(), m=materials(ctx,detail);
  items[item]({p,s,g,r,low},options);
  const parts={paint:[p,m.paint],steel:[s,m.steel],glow:[g,m.glow,{cast:false}]};
  if(item==='roomstair' && low){
    let railMat=guardCache.get(m.steel);
    if(!railMat){
      railMat=m.steel.clone();
      railMat.side=ctx.THREE.DoubleSide;
      guardCache.set(m.steel,railMat);
    }
    parts.rails=[r,railMat];
  } else if(item==='purlinbay'){
    const roof=roofMaterials(ctx,low);
    parts.paint=[p,roof.exterior];
    parts.roof=[r,roof.interior];
  }
  const result=finish(item,parts,{});
  const bounds=new ctx.THREE.Box3();
  for(const part of result.parts)bounds.union(part.geometry.boundingBox);
  const dims=bounds.getSize(new ctx.THREE.Vector3());
  result.size={w:dims.x,l:dims.z,h:dims.y};
  return result;
}
