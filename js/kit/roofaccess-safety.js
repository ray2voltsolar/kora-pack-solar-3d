// Folded sections and welded assemblies, in metres. Linear stock runs along X.
import { Mesher, sharedMaterials, finish, vec } from './roofaccess-common.js';

const zinc = 0xa7acae, edge = 0xbec3c5, shade = 0x868c90, dust = 0x9b9d9a;
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const signs = [-1, 1];

function tone(g, color) {
  const factor = .96 + .08 * g.rand();
  return [16, 8, 0].reduce((v, s) => v | Math.round(((color >> s) & 255) * factor) << s, 0);
}
function result(ctx, name, g, low, mount, matte = false) {
  const m = sharedMaterials(ctx);
  const part = g.part(name, low ? m.low : matte ? m.matte : m.metal);
  const bounds = part.geometry.boundingBox;
  const [w, h, l] = vec.sub(bounds.max.toArray(), bounds.min.toArray()).map(n => +n.toFixed(5));
  return finish(name, [part], { w, h, l }, { mount });
}
function pipe(g, a, b, r, color = zinc, sides = 6, cap = false) {
  g.tube([a, b], r, sides, color, { cap });
}
function bolt(g, p, dir, r = .009, color = edge) {
  // The first ring beds into the plate, the last six vertices form the hex head.
  const u=vec.unit(vec.cross(dir, Math.abs(dir[1])>.9 ? Z : Y)), v=vec.cross(dir,u);
  const top=vec.add(p,vec.mul(dir,r*.72));
  const rim=Array.from({length:6},(_,i)=>vec.add(vec.mul(u,r*Math.cos(i*Math.PI/3)),vec.mul(v,r*Math.sin(i*Math.PI/3))));
  for(let i=0;i<6;i++){
    const a=rim[i],b=rim[(i+1)%6];
    g.quad(vec.add(p,a),vec.add(p,b),vec.add(top,b),vec.add(top,a),color);
  }
  for(let i=1;i<5;i++)g.tri(vec.add(top,rim[0]),vec.add(top,rim[i]),vec.add(top,rim[i+1]),color);
}
function strip(g, a, b, width, across, color) {
  const k = vec.mul(across, width / 2);
  g.quad(vec.sub(a,k), vec.sub(b,k), vec.add(b,k), vec.add(a,k), color);
}
// Wind the two broad faces outwards so each side lights independently.
function plateStrip(g, a, b, width, across, color) {
  const normal = vec.unit(vec.cross(vec.sub(b,a), across));
  const offset = vec.mul(normal,.005);
  strip(g, vec.add(a,offset), vec.add(b,offset), width, across, color);
  strip(g, vec.sub(b,offset), vec.sub(a,offset), width, across, color);
}
// Extrude a folded section in z, tracing its rim counterclockwise in the xy plane.
function channelZ(g, x, base, z0, z1) {
  const a = .0205, t = .003, h = .041, lip = .009;
  const profile = [[-a,h],[-a,0],[a,0],[a,h],[lip,h],[lip,h-t],[a-t,h-t],
    [a-t,t],[-a+t,t],[-a+t,h-t],[-lip,h-t],[-lip,h],[-a,h]];
  g.sweep(profile,[x,base,z0],[x,base,z1],X,Y,
    [zinc,dust,zinc,edge,shade,shade,shade,0x727877,shade,shade,shade,edge],{flip:true});
  // At either cut end the two webs, pan and returns frame an open slot.
  for (const z of [z0,z1]) {
    const q = (l,b,r,u) => {
      const pts = [[l,b],[r,b],[r,u],[l,u]].map(([i,j])=>[x+i,base+j,z]);
      g.quad(...(z === z0 ? pts.reverse() : pts), edge);
    };
    q(-a,0,a,t); q(-a,t,-a+t,h); q(a-t,t,a,h);
    q(-a+t,h-t,-lip,h); q(lip,h-t,a-t,h);
  }
}
function railFoot(g,x,half,top,low) {
  const base = top-.041;
  if (low) {
    g.box([x,base+.0205,0],[.041,.041,half*2],shade);
  } else {
    channelZ(g,x,base,-half,half);
  }
  for (const s of signs) {
    const z = s*(half-.052);
    if (low) {
      g.box([x,base/2,z],[.08,base,.065],dust,{skip:'b'});
      continue;
    }
    // Bent saddle over a tapered standing rib, with flanged toes bearing on the pan.
    const section = [[-.051,.003],[-.033,.003],[-.020,base],[.020,base],[.033,.003],[.051,.003]];
    for (let i=1;i<section.length;i++) {
      const [a,b]=section[i-1], [c,d]=section[i];
      g.bar([x,b,z+a],[x,d,z+c],.085,.006,tone(g,dust),{skip:'se'});
    }
    for (const side of signs) bolt(g,[x+side*.032,base+.003,z],Y,.0065);
  }
}
function walkway(ctx,{ detail='high', finish: surface='aluminium' }={}) {
  const low = detail === 'low', frp = surface === 'frp', g = new Mesher(ctx,313);
  const color = frp ? 0x9fa59f : 0xb8bcbe;
  for (const x of [-.25,.25]) railFoot(g,x,.31,.075,low);
  if (low) {
    g.bar([-.5,.095,0],[.5,.095,0],.6,.04,frp?0x8a8f89:0x8f9190,{skip:'se',shade});
  } else {
    for (const s of signs) {
      const section = [[.270,.075],[.300,.075],[.300,.115],[.270,.115],[.270,.112],[.297,.112],[.297,.078],[.270,.078],[.270,.075]];
      g.sweep(section.map(([z,y])=>[s*z,y]),[-.5,0,0],[.5,0,0],Z,Y,color,{flip:s<0});
    }
    for(let i=-7;i<=7;i++) {
      const z = i*.04;
      g.bar([-.5,.1025,z],[.5,.1025,z],frp?.006:.004,.025,tone(g,color),{skip:'seb'});
    }
    const count = frp ? 25 : 10;
    for(let i=0;i<count;i++){
      const x=(i+.5)/count-.5;
      g.box([x,frp?.101:.108,0],[frp?.006:.005,frp?.022:.008,.594],tone(g,color),{skip:'se'});
    }
  }
  // pitch advances one grate, walkingY is its upper bearing surface.
  return result(ctx,'walkway',g,low,{pitch:1,walkingY:.115},frp);
}
function guardrail(ctx,{detail='high',endPost=true}={}) {
  const low=detail==='low', g=new Mesher(ctx,741);
  const xs=endPost===false?[-1]:[-1,1];
  for(const y of [.6,1.1]) pipe(g,[-1,y,0],[1,y,0],.021,tone(g,zinc),low?3:7);
  if(low) plateStrip(g,[-1,.09,.025],[1,.09,.025],.15,Y,shade);
  else {
    g.bar([-1,.09,.026],[1,.09,.026],.004,.15,zinc,{skip:'se'});
    g.bar([-1,.163,.032],[1,.163,.032],.016,.004,edge,{skip:'se'});
  }
  for(const x of xs) {
    pipe(g,[x,.038,0],[x,1.12,0],.024,zinc,low?3:8,false);
    const stayTop=[x,.75,0], stayFoot=[x,.014,.6];
    if(low) {
      strip(g,stayTop,stayFoot,.033,X,shade);
      strip(g,stayTop,stayFoot,.033,vec.unit(vec.cross(vec.sub(stayFoot,stayTop),X)),shade);
    } else pipe(g,stayTop,stayFoot,.0165,shade);
    g.box([x,.034,0],[.15,.008,.15],dust,{skip:'b'});
    g.box([x,.007,.6],[.092,.014,.09],dust,{skip:low?'bl':'b'});
    if(low) {
      plateStrip(g,[x,0,0],[x,.03,0],.12,X,shade);
      continue;
    }
    for(const s of signs) {
      g.box([x+s*.046,.015,0],[.033,.03,.127],shade,{skip:'bt'});
      for(const z of [-.05,.05]){
        const head=[x+s*.047,.038,z];
        pipe(g,head,[head[0],.041,z],.012,shade,6);
        bolt(g,[head[0],.041,z],Y,.01);
      }
    }
    // Saddle tab bridges the curved post to the flat kick plate.
    g.box([x,.119,.022],[.034,.04,.010],shade,{skip:'se'});
    bolt(g,[x,.119,.028],Z,.008);
    bolt(g,[x,.014,.626],Y,.009);
    for(const y of [.6,1.1]){
      const inner=x<0?1:-1;
      pipe(g,[x,y,0],[x+inner*.071,y,0],.027,tone(g,zinc),6,true);
      bolt(g,[x+inner*.043,y,-.0245],[0,0,-1],.005,shade);
    }
    g.tube([[x,1.117,0],[x,1.125,0],[x,1.13,0]],[.025,.022,.011],6,edge,{cap:true});
  }
  // The post axes mark the ends of each bay, the stay faces inboard (+Z).
  return result(ctx,'guardrail',g,low,{pitch:2,postZ:0});
}
function eye(g,x,y) {
  // Forged lug pierced along the wire axis. Its lower rim sinks into the cap.
  const ring = (i,r,side) => {
    const t = Math.PI*i/3;
    return [x+side*.006,y+r*Math.cos(t),r*Math.sin(t)];
  };
  for(let i=0;i<6;i++){
    const j=i+1;
    for(const s of signs){
      const q=[ring(i,.024,s),ring(j,.024,s),ring(j,.011,s),ring(i,.011,s)];
      g.quad(...(s<0?q.reverse():q),edge);
    }
    g.quad(ring(i,.024,-1),ring(j,.024,-1),ring(j,.024,1),ring(i,.024,1),zinc);
    g.quad(ring(i,.011,1),ring(j,.011,1),ring(j,.011,-1),ring(i,.011,-1),shade);
  }
}
function lifeline(ctx,{detail='high',bay=5,endPost=true}={}) {
  const low=detail==='low',g=new Mesher(ctx,521),left=-bay/2,right=bay/2;
  const wireY=x=>.47-.027*4*((x-left)/bay)*(1-(x-left)/bay);
  for(const x of endPost===false?[left]:[left,right]){
    g.box([x,.033,0],[.3,.006,.2],dust,{skip:'b'});
    if(low) {
      for (const s of signs) plateStrip(g,[x,0,s*.07],[x,.03,s*.07],.21,X,dust);
      pipe(g,[x,.036,0],[x,.49,0],.031,zinc,3,true);
      continue;
    }
    for(const s of signs) for(const t of signs) {
      const cx=x+s*.105,cz=t*.066;
      g.box([cx,.015,cz],[.055,.03,.045],tone(g,dust),{skip:'bt'});
      pipe(g,[cx,.036,cz],[cx,.042,cz],.009,edge,4,true);
    }
    g.tube([[x,.036,0],[x,.058,0],[x,.445,0],[x,.450,0]],
      [.041,.03,.03,.033],8,[dust,zinc,zinc,edge],{cap:true});
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const at=(r,y,t)=>[x+dx*r-dz*t,y,dz*r+dx*t];
      for(const s of signs){
        const q=[at(.028,.036,s*.002),at(.080,.036,s*.002),at(.028,.107,s*.002)];
        g.tri(...(s<0?q.reverse():q),tone(g,zinc));
      }
      g.quad(at(.08,.036,-.002),at(.08,.036,.002),at(.028,.107,.002),at(.028,.107,-.002),edge);
    }
    eye(g,x,.47);
  }
  const scale=Math.min(1,bay/1.3);
  const terminated=!low && endPost!==false;
  const wireStart=terminated?left+.076*scale:left;
  const wireEnd=terminated?right-.52*scale:right;
  const spans=low?4:8;
  const wire=Array.from({length:spans+1},(_,i)=>{
    const x=wireStart+(wireEnd-wireStart)*i/spans;return [x,wireY(x),0];
  });
  if(low) {
    for(let i=0;i<spans;i++)strip(g,wire[i],wire[i+1],.011,Y,shade);
  } else {
    g.tube(wire,.004,4,0x959996);

    const at=(x,offset=0)=>[x,wireY(x)+offset,0];
    const loop=(x,dir,len,r)=>{
      const p=(u,v)=>at(x+u*scale*dir,v*scale);
      g.tube([p(.075,0),p(.018,.010),p(-.011,.006),p(-.011,-.006),
        p(.018,-.010),p(len,0)],r,4,zinc);
    };
    if(terminated){
      loop(left,1,.076,.0035);
      pipe(g,at(left+.068*scale),at(left+.104*scale),.008,shade,6,true);
      loop(right,-1,.076,.005);
      const p=u=>at(right-u*scale);
      pipe(g,p(.071),p(.35),.006,shade,6);
      // Two bowed cheeks leave daylight through the tensioner's open body.
      for(const s of signs) {
        const points=[.099,.119,.255,.279].map((u,i)=>at(right-u*scale,s*[0,.012,.012,0][i]*scale));
        g.tube(points,.0055,4,edge);
      }
      g.tube([p(.32),p(.328),p(.512),p(.52)],[.010,.0225,.0225,.010],6,
        [shade,zinc,tone(g,zinc),shade],{cap:true});
    }
  }
  // wireY is the nominal cable centre at each post eye.
  return result(ctx,'lifeline',g,low,{pitch:bay,wireY:.47});
}
function tray(ctx,{detail='high'}={}) {
  const low=detail==='low',g=new Mesher(ctx,128);
  railFoot(g,0,.19,.1,low);
  for(const s of signs){
    const wall=(x0,x1,y0,y1)=>{
      const q=[[x0,y0,s*.15],[x1,y0,s*.15],[x1,y1,s*.15],[x0,y1,s*.15]];
      g.quad(...(s<0?q.reverse():q),tone(g,zinc));
    };
    if(low) {
      wall(-.5,.5,.1,.175);
      const innerZ=s*.140;
      const inside=[[-.5,.1,innerZ],[.5,.1,innerZ],[.5,.175,innerZ],[-.5,.175,innerZ]];
      g.quad(...(s>0 ? inside.reverse() : inside),shade);
    }
    else {
      wall(-.5,.5,.1,.1305);wall(-.5,.5,.1445,.175);
      for(let i=0;i<=12;i++){
        const x=i/12-.5;
        wall(Math.max(-.5,x-1/60),Math.min(.5,x+1/60),.1305,.1445);
      }
      g.bar([-.5,.174,s*.145],[.5,.174,s*.145],.012,.002,edge,{skip:'se'});
    }
  }
  g.bar([-.5,.101,0],[.5,.101,0],.3,.002,shade,{skip:'selr'});
  if(!low) {
    for(const [z,r,c] of [[-.124,.024,0x373938],[0,.019,0x494a46],[.124,.024,0x323534]]){
      // An octagonal jacket rests on its bottom facet on the 2 mm pan.
      const y=.102+r*Math.cos(Math.PI/8);
      pipe(g,[-.5,y,z],[.5,y,z],r,c,8);
      for(const end of signs) {
        const rim=Array.from({length:8},(_,i)=>{
          const angle=(i+.5)*Math.PI/4;
          return [end*.5,y+r*Math.cos(angle),z+r*Math.sin(angle)];
        });
        if(end<0) rim.reverse();
        for(let i=1;i<7;i++) g.tri(rim[0],rim[i],rim[i+1],0x2c2d2d);
      }
    }
  }
  const lid=(x0,x1,rise)=>{
    const section=[[.153,.160,zinc],[.153,.175,edge],[.027,.181,0xb2b5b5],
      [0,.181,0xaeb0ae],[-.027,.181,0xb2b5b5],[-.153,.175,edge],[-.153,.160,zinc]];
    for(let i=1;i<section.length;i++){
      const [a,b,ca]=section[i-1], [c,d,cb]=section[i];
      const colors=[ca,ca,cb,cb].map(color=>low
        ? new g.T.Color(color).multiplyScalar(.88).getHex() : color);
      g.quad([x0,b+rise,a],[x1,b+rise,a],[x1,d+rise,c],[x0,d+rise,c],colors);
      if(low && a!==c) {
        const underside=rise-.010;
        g.quad([x0,d+underside,c],[x1,d+underside,c],[x1,b+underside,a],[x0,b+underside,a],shade);
      }
    }
  };
  lid(-.5,low?.5:.46,0);
  if(!low) {
    lid(.46,.5,.0015);
    // Fold up at the visible lap edge, closing the 1.5 mm step.
    for(const s of signs) {
      const seam=[[.153,.175],[.027,.181],[0,.181]];
      for(let j=1;j<seam.length;j++){
        const [z,y]=seam[j-1],[zz,yy]=seam[j];
        const q=[[.46,y,s*z],[.46,yy,s*zz],[.46,yy+.0015,s*zz],[.46,y+.0015,s*z]];
        g.quad(...(s>0?q.reverse():q),shade);
      }
      for(const x of [-.32,.32]){
        const path=[[.149,.146],[.154,.149],[.155,.159],[.156,.171],[.152,.177],[.140,.177]];
        for(let j=1;j<path.length;j++) {
          const p=k=>[x,path[k][1],s*path[k][0]];
          g.bar(p(j-1),p(j),.002,.014,tone(g,shade),{skip:'se',up:X});
        }
      }
    }
  }
  // pitch aligns cover laps, trayY is the underside of the cable pan.
  return result(ctx,'tray',g,low,{pitch:1,trayY:.1});
}
function ladderFrame(g,h,low,roofY){
  if(low) g.box([0,h-.0375,.525],[.8,.075,.95],shade);
  else {
    // Channel back faces out, lips under the grating.
    const section=[[.36,-.075],[.4,-.075],[.4,0],[.36,0],[.36,-.004],[.396,-.004],[.396,-.071],[.36,-.071]];
    for(const s of signs){
      g.sweep(section.map(([x,y])=>[x*s,y]),[0,h,.05],[0,h,1],X,Y,zinc,{flip:s>0});
      g.sweep(section.map(([x,y])=>[(x-.4)*s+(s>0?1:.05),y]),[-.396,h,0],[.396,h,0],Z,Y,zinc,{flip:s<0});
    }
    for(let i=-9;i<=9;i++) {
      g.box([i*.039,h-.0125,.525],[.005,.025,.948],tone(g,zinc),{skip:'se'});
    }
    for(let i=0;i<5;i++) g.bar([-.397,h-.009,.10+i*.21],[.397,h-.009,.10+i*.21],.006,.01,shade,{skip:'se'});
  }
  for(const s of signs){
    const x=s*.377;
    if(!low) g.box([s*.395,h+.05,.525],[.005,.10,.95],zinc,{skip:'b'});
    for(const z of [.073,.977])pipe(g,[x,h-.002,z],[x,h+1.1,z],.021,zinc,low?3:7);
    for(const y of [.55,1.1])pipe(g,[x,h+y,.073],[x,h+y,.977],.021,edge,low?3:7,!low);
    const legX=s*.36, legZ=.90, frameY=h-.074;
    const padTop=roofY+.006, footTop=padTop+.008;
    if(low) {
      g.box([legX,roofY+.007,legZ],[.12,.014,.12],dust,{skip:'b'});
      strip(g,[legX,footTop,legZ],[legX,frameY,legZ],.042,X,zinc);
    } else {
      g.box([legX,roofY+.003,legZ],[.12,.006,.12],0x414343,{skip:'bt'});
      g.box([legX,padTop+.004,legZ],[.12,.008,.12],dust,{skip:'b'});
      // The sliding stem disappears into the 42 mm sleeve at the compression nut.
      const joint=footTop+(frameY-footTop)*.32;
      pipe(g,[legX,footTop,legZ],[legX,joint,legZ],.014,shade,8);
      pipe(g,[legX,joint,legZ],[legX,frameY,legZ],.021,zinc,8,true);
      pipe(g,[legX,joint-.004,legZ],[legX,joint+.004,legZ],.023,edge,6,true);
    }
    // Folded cheek bridges the stile side and the landing channel's front web.
    const cheekX=s*.239, cheekY=h-.045;
    g.box([cheekX,cheekY,.005],[.008,.09,.09],zinc,{skip:low?'eb':''});
    if(!low) {
      g.box([cheekX+s*.022,cheekY,.046],[.036,.09,.008],zinc,{skip:'e'});
      bolt(g,[s*.243,cheekY,-.011],[s,0,0],.009);
      bolt(g,[cheekX+s*.024,cheekY,.042],[0,0,-1],.009);
    }
  }
}
function cage(g,h,low){
  const bottom=2.3, top=h+1.075;
  const levels=Math.ceil((top-bottom)/.9);
  const arc=low?4:12;
  function outline(row) {
    const y=bottom+(top-bottom)*row/levels;
    const radius=row===0?.383:.35;
    const depth=row===0?.756:.72;
    // Flat approaches to the arc terminate directly on the two stiles.
    const neck=row===levels?.377:.23+.075*Math.max(0,Math.min(1,(y-h)/.8));
    const z=row===levels?.073:0;
    const path=[[-neck,y,z]];
    for(let i=0;i<=arc;i++){
      const a=Math.PI*i/arc;
      path.push([-radius*Math.cos(a),y,-depth+radius-radius*Math.sin(a)]);
    }
    path.push([neck,y,z]);
    return path;
  }
  const rows=Array.from({length:levels+1},(_,i)=>outline(i));
  for(const path of rows){
    const color=tone(g,zinc);
    if(low) {
      for(let i=1;i<path.length;i++)strip(g,path[i-1],path[i],.056,Y,color);
      continue;
    }
    const rings=path.map((p,i)=>{
      const tangent=vec.unit(vec.sub(path[Math.min(i+1,path.length-1)],path[Math.max(0,i-1)]));
      const n=[tangent[2],0,-tangent[0]];
      return [[-.003,-.025],[.003,-.025],[.003,.025],[-.003,.025]].map(([r,y])=>vec.add(p,[r*n[0],y,r*n[2]]));
    });
    for(let i=1;i<rings.length;i++)for(let j=0;j<4;j++){
      const k=(j+1)%4;
      g.quad(rings[i-1][j],rings[i-1][k],rings[i][k],rings[i][j],[shade,color,edge,color][j]);
    }
  }
  // Arc-length stations distribute the flats over both straight sides and nose.
  const sample=(path,f)=>{
    const lengths=path.slice(1).map((p,i)=>Math.hypot(...vec.sub(p,path[i])));
    let d=f*lengths.reduce((a,b)=>a+b);
    for(let i=0;i<lengths.length;i++){
      if(d<=lengths[i] || i===lengths.length-1){
        const tangent=vec.unit(vec.sub(path[i+1],path[i]));
        const p=vec.add(path[i],vec.mul(tangent,d));
        return {p:vec.add(p,[-.005*tangent[2],0,.005*tangent[0]]),tangent};
      }
      d-=lengths[i];
    }
  };
  const count=low?4:7;
  for(let n=1;n<=count;n++){
    const fraction=n/(count+1);
    const sections=rows.map(path=>{
      const {p,tangent}=sample(path,fraction);
      const axis=[tangent[2],0,-tangent[0]];
      return [[-.020,.003],[.020,.003],[.020,-.003],[-.020,-.003]].map(([w,t])=>
        vec.add(p,vec.add(vec.mul(tangent,w),vec.mul(axis,t))));
    });
    // Coalesce straight runs between like hoops.
    let start=0;
    for(let i=1;i<sections.length;i++){
      if(i+1<sections.length && Math.hypot(...vec.cross(vec.sub(sections[i][0],sections[start][0]),
          vec.sub(sections[i+1][0],sections[i][0])))<1e-8)continue;
      for(let j=0;j<(low?1:4);j++){
        const k=(j+1)%4;
        g.quad(sections[i][j],sections[i][k],sections[start][k],sections[start][j],j%2?edge:shade);
      }
      start=i;
    }
  }
}
function catladder(ctx,{detail='high',height=10,roofDrop=.28}={}) {
  const low=detail==='low',g=new Mesher(ctx,710),h=height;
  for(const s of signs){
    const x=s*.23;
    g.box([x,.015,0],[.15,.03,.18],0x9d988b,{skip:'b'});
    const spine=[[x,.03,0],[x,h,0],[s*.305,h+.80,0]];
    if(!low) spine.push([s*.305,h+.958,0]);
    const bends=low?2:5;
    for(let j=1;j<=bends;j++){
      const a=Math.PI*j/(2*bends);
      spine.push([s*(.305+.072*(1-Math.cos(a))),h+.958+.12*Math.sin(a),.073*(1-Math.cos(a))]);
    }
    // Mitered stile: the 65 mm face follows the bend into the landing rail.
    const rings=spine.map((p,i)=>{
      const d=vec.unit(vec.sub(spine[Math.min(i+1,spine.length-1)],spine[Math.max(0,i-1)]));
      const across=vec.unit(vec.cross(d,Z)),deep=vec.unit(vec.cross(across,d));
      return [[-.005,-.0325],[.005,-.0325],[.005,.0325],[-.005,.0325]].map(([u,v])=>
        vec.add(p,vec.add(vec.mul(across,u),vec.mul(deep,v))));
    });
    for(let i=1;i<rings.length;i++)for(let j=0;j<4;j++){
      if(low && j%2===0)continue;
      const k=(j+1)%4;
      g.quad(rings[i-1][j],rings[i][j],rings[i][k],rings[i-1][k],j%2?zinc:edge);
    }
    if(!low){
      g.box([x,.034,0],[.124,.008,.077],dust,{skip:'b'});
      g.box([x+s*.008,.063,0],[.006,.058,.074],zinc,{skip:'b'});
      for(const dx of [-.044,.044])bolt(g,[x+dx,.038,0],Y,.01);
    }
    const intervals=Math.max(1,Math.ceil((h-1)/2.45));
    for(let i=0;i<=intervals;i++){
      const y=.5+i*(h-1)/intervals;
      if(low)strip(g,[x,y,.024],[x,y,.2],.05,Y,shade);
      else {
        g.box([x,y,.11],[.006,.05,.174],tone(g,zinc),{skip:'se'});
        g.box([x,y,.196],[.1,.1,.008],dust,{skip:'e'});
        for(const dx of [-.031,.031])bolt(g,[x+dx,y,.192],[0,0,-1],.009);
      }
    }
  }
  const intervals=Math.round((h-.3)/.3);
  for(let i=0;i<=intervals;i++){
    const y=.3+(h-.3)*i/intervals;
    if(low) strip(g,[-.23,y,0],[.23,y,0],.025,Y,edge);
    else pipe(g,[-.23,y,0],[.23,y,0],.01,tone(g,edge),6);
  }
  const roofY=h-roofDrop;
  ladderFrame(g,h,low,roofY);
  cage(g,h,low);
  // wallZ is the mounting face, eaveY the top of the landing grating, roofY the rear pads’ bearing plane.
  return result(ctx,'catladder',g,low,{wallZ:.20,eaveY:h,roofY});
}
export const builders={catladder,walkway,guardrail,lifeline,tray};
