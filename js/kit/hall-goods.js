import { Builder, canvasTexture, finish, materials, rng } from './hall-common.js';

const kraft = [0xbb9d78, 0xc1a47f, 0xb39671, 0xb79974, 0xbca07b];
const pine = [0xb49b76, 0xc0a57c, 0xa58a63, 0xb39a79];
const edge = [0xa7a29a, 0xb2aca0, 0xa9a399, 0xbab5ab];
const pick = (r, a) => a[Math.floor(r() * a.length)];
const cells = { side:[0,0], label:[1,0], lid:[0,1], sheets:[1,1], blank:[0,2], wood:[1,2] };
const uv = {};
for (const [key,[c,r]] of Object.entries(cells)) {
  uv[key] = [(c*256+6)/512,1-(r*170+164)/512,(c*256+250)/512,1-(r*170+6)/512];
}
const cache = new WeakMap();
function goodsMaterial(ctx, low) {
  let variants = cache.get(ctx.THREE);
  if (!variants) cache.set(ctx.THREE, variants = {});
  const key = ctx.isPhone || ctx.textureQuality === 'low' ? 'small' : 'full';
  if (low) return variants.low || (variants.low = Object.assign(new ctx.THREE.MeshStandardMaterial({ map: goodsMaterial(ctx, false).map, vertexColors: true }), { name: 'goods-low' }));
  if (variants[key]) return variants[key];
  const map = canvasTexture(ctx,512,(g,s,random) => {
    for (const [name,[c,r]] of Object.entries(cells)) {
      g.save(); g.translate(c*256,r*170);
      g.beginPath(); g.rect(0,0,256,170); g.clip();
      g.fillStyle = '#faf8f4'; g.fillRect(0,0,256,170);
      const mark = (x,y,w,h,a) => {g.fillStyle = 'rgba(77,61,43,'+a+')'; g.fillRect(x,y,w,h);};
      for(let i=0;i<480;i++) mark(random()*256,random()*170,1+random()*2,1,.025+random()*.05);
      if(name==='side' || name==='label') {
        for(let x=0;x<256;x+=3) mark(x,0,1,170,random()*.06);
        for(const y of [14,153]) mark(5,y,245,1,.16);
        for(const x of [6,243]) mark(x,0,4,170,.08);
        for(let i=0;i<5;i++){
          const x=random()*250,y=random()*170,rad=22+random()*45;
          const stain=g.createRadialGradient(x,y,0,x,y,rad);
          stain.addColorStop(0,'rgba(113,93,66,.05)');stain.addColorStop(1,'rgba(113,93,66,0)');
          g.fillStyle=stain;g.fillRect(x-rad,y-rad,rad*2,rad*2);
        }
        if(name==='label'){g.fillStyle='#fffefa';g.fillRect(173,36,41,22);mark(173,57,42,1,.15);}
      } else if(name==='lid') {
        mark(3,74,250,22,.09);mark(2,83.5,252,2,.46);
        g.fillStyle='rgba(255,255,255,.85)';g.fillRect(5,75,245,2);
      } else if(name==='sheets') {
        for(let y=0;y<170;y+=1.6) mark(0,y,256,.7,.08+random()*.23);
        for(const y of [48,118]) mark(0,y,256,1.6,.21);
      } else if(name==='wood') {
        for(let i=0;i<190;i++){
          const x=random()*256-25,y=random()*170;
          g.strokeStyle='rgba(89,68,45,'+(.04+random()*.18)+')';g.lineWidth=.4+random();
          g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+30,y+random()*5,x+50+random()*100,y+random()*3);g.stroke();
        }
      } else {
        for(const x of [61,128,196]) mark(x,20,1,129,.1);
        for(const y of [32,138]) mark(13,y,228,1,.09);
      }
      g.restore();
    }
  },{repeat:false});
  const m = new ctx.THREE.MeshStandardMaterial({map,vertexColors:true,roughness:.85});
  m.name='goods'; return variants[key]=m;
}

function pallet(b,low) {
  const board=(x,y,z,w,h,d,color,faces)=>b.box(x,y,z,w,h,d,color,{faces,uv:uv.wood,ao:[.74,1]});
  if(low) {
    board(0,.103,0,1.2,.037,1,pine[1],'xXzZY');
    for(const z of [-.39,.39]) board(0,0,z,1.17,.103,.15,pine[0],'xXzZ');
    return;
  }
  for(const z of [-.42,0,.42]){
    board(0,0,z,1.18,.021,.14,pine[2],'xXzZY');
    for(const x of [-.51,0,.51])board(x,.021,z,.14,.073,.14,pine[2],'xXzZ');
    board(0,.094,z,1.2,.021,.14,pine[0],'xXzZyY');
  }
  for(let i=0;i<7;i++){
    b.at(0,.115,(i-3)*.145,0,i===1?.006:0);
    board(0,0,0,1.2,.025,.13,pine[i%4],'xXzZYy');b.pop();
  }
}

// A scored wrap bends at the corners. A narrow shoulder carries the folded lid.
function carton(b,w,h,d,color,random,{open=false,top=true}={}) {
  const a=w/2,c=d/2,k=.009, lip=.006;
  const contour=[[-a+k,-c],[-a,-c+k],[-a,c-k],[-a+k,c],[a-k,c],[a,c-k],[a,-c+k],[a-k,-c]].reverse();
  const vertex=(i,y,inset=0)=>{const [x,z]=contour[i%8];return [x-Math.sign(x)*inset,y,z-Math.sign(z)*inset];};
  const label=random()<.22;
  for(let i=0;i<8;i++){
    const next=i+1;
    b.quad(vertex(next,lip),vertex(i,lip),vertex(i,h-lip),vertex(next,h-lip),color,
      {uv:label && i===7?uv.label:uv.side,shade:[.78,.78,.98,1]});
    b.quad(vertex(next,0,lip),vertex(i,0,lip),vertex(i,lip),vertex(next,lip),color,{uv:uv.side,shade:.72});
    if(top || open) b.quad(vertex(next,h-lip),vertex(i,h-lip),vertex(i,h,lip),vertex(next,h,lip),color,{uv:uv.side});
  }
  const x=a-lip,z=c-lip;
  if(!open) {
    if(top) {
      const lid=uv.lid, strip=Math.min(.025,z*.13);
      for(const [near,far,shade] of [[z,strip,1.06],[strip,.0016,1.18],[.0016,-.0016,.70],[-.0016,-strip,1.15],[-strip,-z,1.035]]){
        const v=t=>lid[1]+(z-t)/(2*z)*(lid[3]-lid[1]);
        b.quad([-x,h,near],[x,h,near],[x,h,far],[-x,h,far],color,{uv:[lid[0],v(near),lid[2],v(far)],shade});
      }
      for(const s of [-1,1]) {
        const X=s*(a+.003);
        b.quad([X,h-.068,s*strip],[X,h-.068,-s*strip],[X,h-.005,-s*strip],[X,h-.005,s*strip],0xc6ab84,{uv:uv.blank});
      }
    }
    return;
  }
  const inner=0x97754f;
  b.box(0,.006,0,2*x,.001,2*z,inner,{faces:'Y',uv:uv.blank,ao:[.52,.52]});
  for(const s of [-1,1]){
    b.quad([-x,h,s*z],[x,h,s*z],[x,.007,s*z],[-x,.007,s*z],inner,{both:true,uv:uv.side,shade:[.93,.93,.48,.48]});
    b.quad([s*x,h,-z],[s*x,h,z],[s*x,.007,z],[s*x,.007,-z],inner,{both:true,uv:uv.side,shade:[.93,.93,.48,.48]});
    b.quad([-x,h,s*z],[x,h,s*z],[x,h+.12,s*(z+.075)],[-x,h+.114,s*(z+.081)],color,{both:true,uv:uv.blank});
    b.quad([s*x,h,z],[s*x,h,-z],[s*(x+.09),h+.067,-z],[s*(x+.10),h+.064,z],color,{both:true,uv:uv.blank});
  }
}

// Full, narrow, and hand-stacked consignments.
function palletcartons(b,low,{variant=0,seed=1,pallet:base=true}) {
  const r=rng(seed), y=base?.14:0;
  if(base)pallet(b,low);
  const mixed=[
    [-.32,0,-.24,.53,.39,.46],[.25,0,-.24,.56,.33,.45],[-.29,0,.24,.56,.33,.45],[.29,0,.24,.5,.47,.43],
    [-.32,.39,-.23,.5,.47,.43],[.26,.33,-.24,.48,.28,.4],[-.28,.33,.23,.53,.39,.46],[.28,.47,.24,.48,.28,.4],
    [-.29,.72,.23,.48,.28,.4],[.28,.75,.24,.48,.28,.4]
  ];
  const put=(x,yy,z,w,h,d,angle,top,open=false)=>{
    b.at(x+(r()-.5)*.008,y+yy,z+(r()-.5)*.008,0,angle+(r()-.5)*(variant===2?.09:.048));
    const color=pick(r,kraft);
    if(low){
      b.box(0,0,0,w,h,d,color,{faces:open?'xXzZ':'xXzZY',uv:uv.side,ao:[.83,1]});
      if(open)for(const s of [-1,1]){
        const z=s*d/2;
        b.quad([-w/2,h,z],[w/2,h,z],[w/2,h+.12,z+s*.08],[-w/2,h+.12,z+s*.08],color,{both:true,uv:uv.blank});
      }
    }else carton(b,w,h,d,color,r,{top,open});
    b.pop();
  };
  if(variant===2) mixed.forEach(([x,yy,z,w,h,d],i)=>put(x,yy,z,w,h,d,0,true,i===9));
  else {
    const tall=variant===1, layers=tall?2:3;
    for(let j=0;j<layers;j++){
      const h=tall?.75:.4, flip=j%2?-1:1;
      if(low && j<layers-1){
        b.box(0,y+j*h,0,tall?1.02:1.2,h-.006,1,pick(r,kraft),{faces:'xXzZY',uv:uv.side});
        continue;
      }
      if(tall){
        for(let row=0;row<2;row++)for(let col=0;col<3;col++)
          put((col-1)*.346,j*h,(row-.5)*.508,.33,h,.5,0,true);
      } else {
        for(let col=0;col<3;col++)
          put((col-1)*.404,j*h,flip*.202,.60,h,.40,Math.PI/2,true);
        for(let col=0;col<2;col++)if(j!==2 || col!==1)
          put((col-.5)*.605,j*h,-flip*.304,.60,h,.40,0,true);
      }
    }
  }
}

function dieCap(b,outline,y,color){
  const rect=uv.blank;
  const origin=b.p.length/3;
  const vectors=outline.map(([x,z])=>{
    b.vert(x,y,z,0,1,0,rect[0]+(x+.28)/.56*(rect[2]-rect[0]),rect[1]+(z+.39)/.78*(rect[3]-rect[1]),color);
    return new b.T.Vector2(x,-z);
  });
  for(const [a,c,d] of b.T.ShapeUtils.triangulateShape(vectors,[]))b.i.push(origin+a,origin+c,origin+d);
}
const blankShape=[
  [-.255,-.32],[-.245,-.375],[-.089,-.375],[-.08,-.285],[-.068,-.285],[-.063,-.348],
  [.056,-.348],[.063,-.279],[.078,-.279],[.086,-.375],[.239,-.375],[.258,-.32],
  [.258,-.20],[.276,-.188],[.276,.17],[.254,.19],[.254,.32],[.236,.37],[.081,.37],
  [.074,.28],[.058,.28],[.054,.34],[-.072,.34],[-.081,.28],[-.095,.28],[-.105,.375],
  [-.24,.375],[-.255,.32],[-.255,.18],[-.269,.16],[-.269,-.17],[-.255,-.19]
];

// Coated blanks, uncut reams, and leaning corrugated bundles.
function sheetstack(b,low,{variant=0,seed=1,pallet:base=true}) {
  const r=rng(seed),y=base?.14:0;
  if(base)pallet(b,low);
  if(variant===0) {
    for(let p=0;p<2;p++){
      const lifts=low?1:p?5:4, height=p?1.30:1.17;
      for(let j=0;j<lifts;j++){
        b.at((p-.5)*.573+(r()-.5)*.014,y+j*height/lifts,(p-.5)*.093+(r()-.5)*.021,0,(r()-.5)*.035);
        const h=height/lifts;
        if(low){
          const outline=[[-.27,-.37],[-.08,-.37],[-.068,-.29],[.06,-.29],[.08,-.37],[.27,-.37],[.27,.37],[-.27,.37]];
          for(let i=0;i<outline.length;i++){
            const [x,z]=outline[i],[u,v]=outline[(i+1)%outline.length];
            b.quad([u,0,v],[x,0,z],[x,h,z],[u,h,v],edge[p],{uv:uv.sheets,shade:[.83,.83,1,1]});
          }
          dieCap(b,outline,h,0xe2dfd8);
        }else {
          for(let i=0;i<blankShape.length;i++){
            const [x,z]=blankShape[i],[u,v]=blankShape[(i+1)%blankShape.length];
            const recessed=Math.abs((z+v)/2)<.31 && Math.abs((x+u)/2)<.14;
            b.quad([u,0,v],[x,0,z],[x,h,z],[u,h,v],recessed?0x827c71:edge[(Math.floor(i/4)+p)%4],{uv:uv.sheets,shade:[.94,.94,1,1]});
          }
          // Thin exposed sheet edges run across the broad end flaps.
          for(const i of [1,9,17,25]){
            const [x,z]=blankShape[i],[u,v]=blankShape[i+1];
            const dz=Math.sign(z)*.003, level=h*.61;
            b.quad([u,level,v+dz],[x,level,z+dz],[x,level+.003,z+dz],[u,level+.003,v+dz],0xbeb9af,{uv:uv.sheets});
          }
          dieCap(b,blankShape,h,j===lifts-1?0xe2e0da:0xc6c0b4);
        }
        b.pop();
      }
    }
    return;
  }
  const brown=variant===2, count=low?3:brown?23:7,height=brown?1.5:.95,w=brown?1.15:1,d=brown?.93:.72;
  const share=Array.from({length:count},()=>brown&&!low?.45+r()*1.1:1),total=share.reduce((a,q)=>a+q,0); let level=0;
  for(let i=0;i<count;i++){
    const h=height*share[i]/total,offset=(r()-.5)*(brown?.018:.012);
    b.at(offset+(brown?.032*Math.sin(2.2*i/count):0),y+level,(r()-.5)*.014,0,(r()-.5)*(brown?.022:.014)); level+=h;
    b.box(0,0,0,w,h,d,brown?pick(r,kraft):pick(r,edge),{faces:'xXzZ',uv:uv.sheets,ao:brown?[.88,.98]:[.8,1]});
    b.box(0,0,0,w,h,d,brown?0xbfa580:0xdcdad3,{faces:'Y',uv:uv.blank});
    if(!low){
      for(let k=1;k<=(brown?1:6);k++)
        b.box(offset*.35,h*k/(brown?2:7),0,w+.004+r()*.007,.003,d+.003+r()*.008,brown?0xa48c6b:0xc2beb4,{faces:'xXzZY',uv:uv.sheets});
    }
    if(!brown && !low && i===count-1) {
      b.quad([.31,h+.003,-.36],[.5,h+.003,-.17],[.50,h+.017,-.27],[.416,h+.017,-.36],0xe2dfd8,{uv:uv.blank,both:true});
      b.quad([.416,h+.017,-.36],[.50,h+.017,-.27],[.50,h+.042,-.34],[.486,h+.042,-.36],0xe2dfd8,{uv:uv.blank,both:true});
    }
    b.pop();
  }
}

const enamel=0x6d7a82;
function tube(b,a,c,r,color,seg=5){b.cyl(a,c,r,color,{seg,caps:false});}
function stool(b,angle,count) {
  b.cyl([0,.472,0],[0,.5,0],.16,0xcfcdc6,{seg:count<=4?14:8});
  const ring=[];
  for(let j=0;j<4;j++){
    const t=angle+j*Math.PI/2,x=Math.cos(t),z=Math.sin(t);
    tube(b,[.17*x,.0018,.17*z],[.102*x,.472,.102*z],.012,enamel,count<=6?5:3);
  }
  const sides=count<=4?10:6;
  for(let j=0;j<sides;j++){
    const t=angle+j*2*Math.PI/sides; ring.push([.147*Math.cos(t),.175,.147*Math.sin(t)]);
  }
  for(let j=0;j<sides;j++)tube(b,ring[j],ring[(j+1)%sides],.008,0x80898a,3);
}

// Inspection bench with tubular stools and suspended twin lamp sections.
function worktable(b,g,low,{length=2.4,stools=4,light=true}){
  const end=length/2-.09;
  b.box(0,.735,0,length,.025,1.2,0x888780,{faces:'xzXZy'});
  b.box(0,.735,0,length,.025,1.2,0xe4e2db,{faces:'Y'});
  for(const x of [-end,end]){
    for(const z of [-.51,.51])b.box(x,0,z,.038,.735,.038,enamel,{faces:'xzXZ',ao:[.72,1]});
    if(!low){
      for(const y of [.18,.692])b.box(x,y,0,.038,.038,1.02,enamel);
    }
  }
  if(!low)for(const z of [-.51,.51])b.box(0,.69,z,length-.16,.045,.032,enamel);
  if(!low){
    b.box(0,.18,0,length-.18,.032,.032,enamel);
    for(const x of [-end,end])for(const z of [-.51,.51]){
      b.box(x,0,z,.045,.019,.045,0x44484a,{faces:'xXzZY'});
    }
  }
  if(light){
    for(const s of [-1,1]){
      b.box(s*end,.76,0,.029,1.19,.029,0x89959a,{faces:'xzXZ'});
      if(!low)for(const z of [-.42,.42])tube(b,[s*end,.765,z],[s*end,1.19,0],.0028,enamel,3);
    }
    b.box(0,1.915,0,length,.035,.065,0x8a9393,{faces:low?'YzZ':'xXyYzZ'});
    for(const s of [-1,1]){
      const span=Math.min(1.2,length/2);
      g.cyl([s*.014,1.903,0],[s*(span-.018),1.903,0],.012,0xe0e5dc,{seg:low?3:8,caps:false});
    }
  }
  const n=Math.max(0,Math.floor(stools));
  for(let i=0;i<n;i++){
    const row=Math.floor(i/2),sign=i%2?1:-1;
    const x=length*((row+.5)/Math.ceil((n-i%2)/2)-.5)+.025*sign;
    b.at(x,0,sign*(.62+.035*Math.sin(i*2)));
    if(low){
      b.box(0,.465,0,.26,.035,.26,0xc9c7c0,{faces:n>4?'Y':'xXzZY'});
      for(const s of [-1,1]){
        const z=s*.11;
        b.quad([s*.132,0,z],[s*.105,0,z],[s*.077,.465,z],[s*.104,.465,z],enamel,{both:n<=6});
      }
    }else stool(b,i*.61,n);
    b.pop();
  }
  if(!low){
    for(let j=0;j<9;j++){
      const x=(j<6?-.32:.24)*length+(j%3)*.103,z=j<6?.30:-.34;
      b.at(x,.76+(j>=3 && j<6?.052:0),z,0,(j%3-1)*.04);
      b.box(0,0,0,.098,.052,.194,[0xd9d1bb,0xd5cbb8,0xe3dcc9][j%3],{faces:'xXzZY',ao:[.8,1]});b.pop();
    }
    b.at(.02*length,.76,-.26,0,.12);
    b.box(0,0,0,.32,.009,.23,0x796d59);
    for(const s of [-1,1]){
      b.box(s*.156,.009,0,.008,.038,.23,0xb3aca0);
      b.box(0,.009,s*.11,.304,.038,.009,0xb3aca0);
    }
    b.pop();
  }
}

// Open-channel end frames take hooked beams and individually folded deck panels.
function rackbay(b,goods,low,{width=2.7,depth=1,height=2.6,levels=3,end=true,load=true}){
  const x=width/2-.045,z=depth/2-.035, iron=0x30363c,beam=0xb4552f;
  for(const side of end?[-1,1]:[-1]){
    for(const s of [-1,1]){
      const px=side*x,pz=s*z;
      if(low)b.box(px,0,pz,.09,height,.07,iron,{faces:'xXzZY'});
      else{
        b.box(px,0,pz,.127,.014,.115,0x43474a,{faces:'xXzZY'});
        b.box(px,.014,pz+s*.031,.09,height-.014,.008,iron,{faces:'xXzZY'});
        for(const cheek of [-1,1])b.box(px+cheek*.040,.014,pz,.009,height-.014,.061,0x373e44,{faces:'xXzZY'});
        for(let j=0;j<16;j++){
          const y=.09+j*(height-.17)/16;
          const hole=pz+s*.039;
          b.quad([px-s*.005,y,hole],[px+s*.005,y,hole],[px+s*.012,y+.030,hole],[px-s*.012,y+.030,hole],0x1e2124);
        }
      }
    }
    if(!low) {
      for(const y of [.10,height*.5,height-.065])b.box(side*x,y,0,.026,.029,depth-.09,iron);
      for(let j=0;j<3;j++){
        const s=j%2?1:-1;
        tube(b,[side*x,.12+j*(height-.18)/3,s*z],[side*x,.12+(j+1)*(height-.18)/3,-s*z],.018,0x44494b,4);
      }
    }
  }
  for(let j=0;j<levels;j++){
    const top=levels===1?height-.5:.17+j*(height-.67)/(levels-1);
    const span=2*x-.082+(end?0:.086), shift=end?0:.043,panels=low?1:Math.max(1,Math.round(width/.30)),step=span/panels;
    for(let k=0;k<panels;k++){
      b.box(shift-span/2+(k+.5)*step,top-.025,0,step-(low?0:.008),.025,2*z, [0xc08c6c,0xbf9070,0xba8160][k%3],{faces:low?'Y':levels*panels>32?'Yy':'YyxX'});
    }
    for(const s of [-1,1]){
      b.box(shift,top-.1,s*z,span,.1,.05,beam,{faces:low?'zZ':'xXzZYy'});
      if(!low)for(const t of [-1,1]){
        b.box(t*(x-.049)+(t===1?2*shift:0),top-.13,s*z,.044,.143,.064,0xa0543a);
      }
    }
    if(load){
      for(let k=0;k<3;k++){
        if(j!==(k===1?Math.min(1,levels-1):0))continue;
        const xx=(k-1)*width*.235;
        goods.at(xx,top,.015,0,(k-1)*.035);
        if(k===1){
          goods.box(0,0,0,width*.20,.15,depth*.57,0xb9b3a8,{faces:'xXzZ',uv:uv.sheets});
          goods.box(0,0,0,width*.20,.15,depth*.57,0xdbd8cf,{faces:'Y',uv:uv.blank});
        }else if(low)goods.box(0,0,0,width*.16,.30,depth*.46,kraft[k],{faces:'xXzZY',uv:uv.side});
        else carton(goods,width*.16,k===0?.32:.25,depth*.46,kraft[k],rng(k+2));
        if(!low && k===1){
          for(let lift=1;lift<4;lift++)goods.box(.004*(lift%2),lift*.034,.002*(lift%2),width*.204,.005,depth*.58,0xc7c2b7,{faces:'xXzZY',uv:uv.sheets});
        }
        goods.pop();
      }
    }
  }
}

export async function build(ctx,{item,detail='high',...opts}){
  const low=detail==='low', paint=new Builder(ctx.THREE,{tile:2}),goods=new Builder(ctx.THREE),glow=new Builder(ctx.THREE);
  if(item==='palletcartons')palletcartons(goods,low,opts);
  else if(item==='sheetstack')sheetstack(goods,low,opts);
  else if(item==='worktable')worktable(paint,glow,low,opts);
  else if(item==='rackbay')rackbay(paint,goods,low,opts);
  else throw new Error('Unknown hall goods item '+item);
  const m=materials(ctx,detail);
  const result=finish(item,{goods:[goods,goods.tris?goodsMaterial(ctx,low):null],paint:[paint,m.paint],glow:[glow,m.glow,{cast:false}]},{});
  const bounds=new ctx.THREE.Box3();
  for(const p of result.parts)bounds.union(p.geometry.boundingBox);
  const extent=bounds.getSize(new ctx.THREE.Vector3());
  result.size={w:extent.x,l:extent.z,h:extent.y};
  return result;
}
