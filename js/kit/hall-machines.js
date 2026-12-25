import { Builder, finish, materials } from './hall-common.js';

const ivory = 0xdcdcd8, warm = 0xe6e6e2, grey = 0x919799, iron = 0x484c4e;
const rubber = 0x2d3033, silver = 0xb6bcbd, belt = 0x516b75, paper = 0xe3e4e0;
const shade = { ao: [.74, 1] };
const glassMaterials = new WeakMap();

function rod(b, a, end, r, color = silver, seg = 8, caps = false) {
  b.cyl(a, end, r, color, {seg, caps});
}
function face(b, x, y, z, w, h, color) {
  b.quad([x+w/2,y,z], [x-w/2,y,z], [x-w/2,y+h,z], [x+w/2,y+h,z], color);
}
function profile(b, x, points, near, far, color) {
  b.extrude(points.map(([dx,y]) => [x+dx,y]), near, far, color, {smooth:.66, ...shade});
}
function slope(b, x, y, z, length, h, width, angle, color) {
  b.at(x,y,z,0,0,angle).box(0,0,0,length,h,width,color).pop();
}
function pile(b, x, y, z, w, h, d, stock, layers) {
  for (let j=0;j<layers;j++) {
    const bottom = y+h*j/layers, top = y+h*(j+1)/layers;
    // Reams of seven layers share one offset; uneven tone per layer keeps the edge lines readable at 3 m.
    const ream = Math.floor(j/7), dx = (ream*37%5-2)*.0022, tone = .84+.16*((j*53+17)%29)/28;
    b.box(x+dx,bottom,z+dx*.6,w,top-bottom,d,stock,{
      faces:j===layers-1?'xXzZY':'xXzZ', ao:[tone*(j%7?.95:.72),j===layers-1?1:tone]
    });
  }
}
function disk(b,x,y,z,r,color,seg) {
  const rim=[];
  for(let j=0;j<seg;j++) {
    const a=-2*Math.PI*j/seg;
    rim.push(b.vert(x+r*Math.cos(a),y,z+r*Math.sin(a),0,1,0,Math.cos(a),Math.sin(a),color));
  }
  for(let j=1;j<seg-1;j++) b.i.push(rim[0],rim[j],rim[j+1]);
}
function pad(b,x,z,h) {
  rod(b,[x,0,z],[x,.047,z],.081,iron,6);
  disk(b,x,.047,z,.081,iron,6);
  rod(b,[x,.046,z],[x,h,z],.035,silver,6);
}
function handle(s,x,y,z,w) {
  for (const dx of [-w/2,w/2]) rod(s,[x+dx,y,z],[x+dx,y,z-.054],.014);
  rod(s,[x-w/2-.011,y,z-.054],[x+w/2+.011,y,z-.054],.016,silver,8,true);
}
function buttons(p,x,y,z) {
  for (let i=0;i<5;i++) {
    const X=x+i*.047;
    shaftEnd(p,X,y,z,-.014,i===4?.021:.013,[0x749182,0xc3bb9c,grey,rubber,0xa54e43][i],8);
  }
}
function arc(cx, cy, r, from, to, count) {
  return Array.from({length:count+1}, (_,i) => {
    const a=(from+(to-from)*i/count)*Math.PI/180;
    return [cx+r*Math.cos(a),cy+r*Math.sin(a)];
  });
}
function pressOutline(n) {
  // Both fillets meet the same rising tangent across the top of the casting.
  const angle=105*Math.PI/180, left=.45, right=.078;
  const rightX=.455-right, rightY=2-right;
  const leftY=rightY+(right-left+rightX*Math.cos(angle))/Math.sin(angle);
  return [[-.45,.84],[.455,.84],...arc(rightX,rightY,right,0,105,n),
    ...arc(0,leftY,left,105,180,n)];
}
const shoulder=pressOutline(9), shoulderLow=pressOutline(2);

function desk(p,s, fine) {
  const x=4.12;
  p.box(x,0,-1.09,1.28,.095,.59,iron);
  p.box(x,.095,-1.06,1.12,.74,.51,grey,shade);
  if(fine) for(const dx of [-.263,.263]) {
    p.box(x+dx,.14,-1.319,.514,.59,.018,ivory,shade);
    handle(s,x+dx,.63,-1.33,.13);
  }
  p.at(x,.89,-1.1,-.22).box(0,0,0,1.5,.075,.78,ivory)
    .box(-.11,.078,-.02,.64,.006,.43,paper).pop();
  p.box(x,.98,-.77,1.43,.21,.063,ivory);
  if(fine) {
    for(const dx of [-.62,.62]) rod(s,[x+dx,1.13,-.765],[x+dx,1.46,-.88],.017);
    p.box(x,1.45,-.9,1.35,.04,.086,grey);
    rod(s,[x+.42,1.03,-.81],[x+.48,1.28,-.86],.024);
  }
  p.at(x+.44,1.17,-.9,-.15).box(0,0,0,.42,.267,.04,rubber);
  face(p,0,.022,-.024,.37,.22,0x596c73); p.pop();
}

function delivery(p,s,g) {
  p.box(3.56,.19,.31,2.79,.55,1.79,grey,shade);
  p.box(3.56,.74,.31,2.76,.16,1.55,rubber);
  for(let i=0;i<13;i++) {
    const x=2.26+i*.209;
    rod(s,[x,1.04,-.48],[x,1.04,1.08],i%3===0?.048:.025);
    if(i%2===0) for(const z of [-.32,.04,.58,.94]) p.box(x,1.055,z,.063,.035,.065,iron);
  }
  for(const z of [-.44,1.04]) p.box(3.57,1.02,z,2.76,.068,.057,iron);
  for(let i=0;i<3;i++) {
    const x=2.18+i*.935, y=1.73-i*.095;
    for(const z of [-.60,1.18]) {
      const sign=z<0?1:-1;
      const A=[x+.032,1.02,z],B=[x+.902,1.02,z],C=[x+.902,y-.095,z+sign*.155],D=[x+.032,y,z+sign*.155];
      g.quad(A,B,C,D,0x879699);
      for(const [a,b] of [[A,B],[B,C],[C,D],[D,A]]) rod(s,a,b,.021,grey,6);
      rod(s,[x+.30,y-.014,z+sign*.15],[x+.59,y-.046,z+sign*.15],.027,iron);
    }
    slope(p,x+.46,y-.052,.67,.925,.045,.71,-.10,ivory);
    g.quad([x+.035,y+.004,-.436],[x+.035,y+.004,.313],
      [x+.896,y-.083,.313],[x+.896,y-.083,-.436],0xa9b5b3);
    for(const dx of [.016,.914]) p.box(x+dx,y-dx*.10,-.06,.031,.032,.76,grey);
    handle(s,x+.46,1.19,-.57,.20);
    profile(p,x,[[0,.64],[.91,.64],[.91,1.02],[.68,1.08],[0,1.08]],-.635,-.575,i%2?warm:ivory);
  }
  p.box(2.74,1.715,.49,.90,.128,.66,grey,{bevel:.024});
  for(const z of [-.36,.94]) p.box(5.45,.10,z,1.09,.14,.14,0x9c8d77);
  p.box(5.45,.24,.29,1.09,.06,1.50,0xbca88b);
  pile(p,5.45,.303,.29,1.01,.66,1.39,paper,36);
  for(const z of [-.50,1.08]) {
    p.box(5.65,.31,z,.45,.70,.044,grey,shade);
    p.box(5.91,.16,z,.071,1.26,.075,ivory);
  }
  p.box(5.91,1.42,.29,.088,.087,1.66,grey);
  p.box(5.86,1.436,.29,.025,.046,1.42,paper);
}

function feeder(p,s) {
  const x=-5.29;
  p.box(x,.20,.31,1.36,.15,1.60,grey,shade);
  pile(p,x,.35,.31,1.19,.80,1.42,paper,40);
  for(const z of [-.50,1.12]) {
    for(const X of [-5.91,-4.66]) {
      p.box(X,.16,z,.12,1.51,.11,ivory,shade);
      p.box(X+.082,.31,z,.029,1.29,.028,iron);
      for(let i=0;i<12;i++) p.box(X+.082,.35+i*.095,z-.016,.033,.026,.009,grey,{faces:"zY"});
    }
    p.box(x,1.62,z,1.39,.095,.11,ivory);
    rod(s,[-5.92,1.29,z-.06],[-4.66,1.29,z-.06],.023);
  }
  p.box(-5.36,1.55,.31,.24,.16,1.66,grey,{bevel:.025});
  for(const z of [-.22,.04,.40,.73]) {
    rod(s,[-5.39,1.31,z],[-5.39,1.55,z],.028);
    p.cyl([-5.39,1.25,z],[-5.39,1.31,z],.054,rubber,{r2:.026,seg:8});
    rod(p,[-5.39,1.39,z],[-5.57,1.53,z+.04],.018,rubber);
    rod(p,[-5.57,1.53,z+.04],[-5.42,1.64,z+.12],.018,rubber);
  }
  const angle=.18;
  slope(p,-4.06,1.17,.31,1.41,.05,1.55,angle,grey);
  for(let i=0;i<7;i++) slope(p,-4.06,1.224,-.325+i*.212,1.39,.014,.064,angle,rubber);
  for(const z of [-.48,1.10]) {
    rod(s,[-4.74,1.20,z],[-3.38,1.45,z],.023);
    profile(p,-4.11,[[-.55,.19],[.59,.19],[.59,1.29],[.40,1.34],[-.55,1.14]],z-.031,z+.031,ivory);
  }
}

function pressUnit(p,s,x,index) {
  p.box(x,.24,.31,1.11,.66,1.87,grey,shade);
  for(const [dx,y,r,col] of [[-.49,1.03,.15,iron],[-.49,1.36,.13,silver],[-.42,1.53,.073,rubber]]) {
    rod(s,[x+dx,y,-.49],[x+dx,y,1.10],r,col,12);
  }
  for(const z of [-.63,1.13]) profile(p,x,shoulder,z,z+.12,index%2?ivory:warm);
  p.box(x,.89,.31,.71,.91,1.60,iron,shade);
  slope(p,x-.014,1.88,.31,.64,.079,1.62,-.085,grey);
  rod(s,[x-.345,1.863,-.40],[x-.345,1.863,1.02],.053,0x828988,10,true);
  slope(p,x+.205,1.946,.31,.09,.023,1.31,-.085,iron);
  for(const z of [-.40,1.03]) p.box(x,1.964,z,.48,.022,.046,iron);
  profile(p,x,shoulder.map(([dx,y])=>[dx*.89,.91+(y-.84)*.885]),-.655,-.632,index%2?warm:ivory);
  face(p,x-.036,1.48,-.66,.46,.192,rubber);
  p.quad([x+.174,1.50,-.665],[x-.246,1.50,-.665],[x-.246,1.65,-.665],
    [x+.174,1.65,-.665],0x606a6b,{shade:[.56,.63,1,.91]});
  handle(s,x,1.36,-.655,.42);
  face(p,x+.026,1.004,-.662,.29,.135,iron);
  buttons(p,x-.07,1.07,-.666);
  p.box(x,.32,-.638,.96,.49,.023,0xadb2b2);
  for(let i=0;i<6;i++) {
    face(p,x-.16,.40+i*.047,-.652,.41,.015,iron);
    p.box(x-.16,.415+i*.047,-.659,.42,.009,.02,grey,{faces:"zY"});
  }
  // End shields tie the recessed inter-unit frames into the feeder and dryer.
  const gapCentres=index===0?[-.567,.575]:[.575];
  for(const dx of gapCentres) for(const z of [-.564,1.184]) {
    const sign=z<0?-1:1, width=dx<0?.34:.36;
    p.box(x+dx,.81,z,width,.802,.032,iron,shade);
    for(let j=0;j<5;j++) p.box(x+dx,1.12+j*.042,z+sign*.018,.17,.014,.006,rubber,
      {faces:sign<0?'z':'Z'});
  }
  p.box(x,.63,1.257,.95,.78,.105,grey,{bevel:.034});
  p.box(x,.69,1.314,.83,.64,.012,iron,{faces:'Z'});
  p.box(x,.702,1.323,.806,.615,.012,grey,{faces:'Z'});
  for(const dx of [-.29,.29]) p.box(x+dx,1.18,1.337,.036,.079,.02,iron);
  for(let j=0;j<5;j++) p.box(x,.78+j*.037,1.334,.34,.014,.009,rubber,{faces:'Z'});

}

function walkway(p,s) {
  for(let i=0;i<8;i++) {
    const x=-3.18+i*.76;
    p.box(x,.008,-.878,.748,.272,.449,grey,shade);
    for(let j=0;j<10;j++) {
      const X=x-.335+j*.073;
      for(let k=0;k<3;k++) {
        const z=-1.034+k*.135, dx=k%2?.015:-.015;
        s.quad([X,.283,z],[X+dx,.283,z+.055],[X+dx+.011,.283,z+.055],[X+.011,.283,z],silver);
      }
    }
  }
  for(let i=0;i<4;i++) {
    const x=-2.44+i*1.15;
    const path=[[x-.145,.28,-.99],[x-.145,.94,-.99],[x-.12,.992,-.99],[x+.12,.992,-.99],[x+.145,.94,-.99],[x+.145,.28,-.99]];
    for(let j=1;j<path.length;j++) rod(s,path[j-1],path[j],.017);
  }
  for(const x of [-1.9,.41]) p.box(x,.008,-1.21,.62,.146,.23,grey);
}

// Sheet-fed press, feeder to delivery, with an inspection desk alongside the pile.
function press(p,s,g) {
  for (const z of [-.48,1.07]) for(const x of [-5.73,-4.12,-2.9,-.61,1.65,3.47,5.81]) pad(s,x,z,.20);
  p.box(0,.005,.31,12,.227,1.67,iron,shade);
  feeder(p,s);
  for(let i=0;i<4;i++) pressUnit(p,s,-2.9+i*1.15,i);
  profile(p,1.62,[[-.44,.22],[.44,.22],[.44,1.88],[.29,2.05],[-.35,2.05],[-.44,1.91]],-.57,1.18,ivory);
  face(p,1.62,1.04,-.575,.65,.59,iron);
  face(p,1.62,1.08,-.579,.57,.51,0x555e60);
  handle(s,1.62,.92,-.58,.37);
  for(let i=0;i<8;i++) p.box(1.62,.46+i*.049,-.58,.57,.017,.022,grey);
  for (let j=0;j<6;j++) {
    const x=1.31+j*.119;
    p.box(x,2.05,.31,.058,.004,1.32,grey);
  }
  delivery(p,s,g); walkway(p,s); desk(p,s,true);
  p.box(-1.18,1.84,1.18,4.57,.082,.115,grey);
  p.box(1.38,.20,1.27,1.33,1.02,.436,grey,{bevel:.035});
  for(let i=0;i<9;i++) p.box(1.4,.44+i*.059,1.491,.89,.026,.016,iron);
  p.box(-1.3,.35,1.27,4.80,.105,.13,iron);
}

function pressLow(p) {
  p.box(0,.005,.31,12,.265,1.70,iron);
  p.box(-5.30,.27,.31,1.25,.88,1.43,paper,shade);
  for(const z of [-.51,1.13]) {
    for(const x of [-5.9,-4.67]) p.box(x,.24,z,.11,1.44,.10,ivory);
    p.box(-5.29,1.64,z,1.34,.09,.11,grey);
  }
  p.box(-5.37,1.55,.31,.22,.14,1.65,grey);
  slope(p,-4.06,1.16,.31,1.43,.074,1.57,.18,grey);
  for(let i=0;i<5;i++) slope(p,-4.06,1.238,-.24+i*.27,1.4,.01,.071,.18,rubber);
  p.box(-1.17,.27,.31,4.62,.68,1.88,grey,shade);
  for(let i=0;i<4;i++) {
    const x=-2.9+i*1.15;
    profile(p,x,shoulderLow,-.64,1.26,ivory);
    face(p,x,1.48,-.645,.49,.19,iron);
    face(p,x,.41,-.636,.45,.14,iron);
    p.box(x+.575,.92,.31,.34,.69,1.77,iron);
  }
  p.box(1.62,.27,.31,.87,1.78,1.74,ivory,shade);
  face(p,1.62,1.05,-.565,.64,.58,iron);
  p.box(3.56,.26,.31,2.8,.79,1.85,grey);
  for(let i=0;i<3;i++) {
    const x=2.65+i*.935;
    profile(p,x,[[-.45,1.05],[.45,1.05],[.45,1.62-i*.095],[-.45,1.71-i*.095]],-.55,1.16,0x677275);
    slope(p,x,1.68-i*.095,.31,.92,.04,1.73,-.1,ivory);
  }
  p.box(5.46,.26,.31,1.08,.70,1.47,paper);
  p.box(1.38,.20,1.27,1.33,1.02,.46,grey);
  p.box(5.91,1.40,.30,.09,.09,1.67,grey);
  for(const z of [-.50,1.08]) p.box(5.91,.20,z,.08,1.20,.08,ivory);
  for(const x of [-5.7,-2.9,1.6,5.7]) for(const z of [-.48,1.07])
    p.box(x,0,z,.13,.11,.13,iron);
  for(const x of [-2.9,-1.75,-.60,.55]) {
    slope(p,x-.03,1.979,.31,.48,.028,1.68,-.085,grey);
    face(p,x+.12,1.08,-.645,.19,.10,iron);
  }
  p.box(-.52,.008,-.88,6.09,.272,.45,grey);
  desk(p,p,false);
}

const sections = [1.62,1.23,2.45,2.05,2.65,3.47];
function rounded(x,y,w,h,r) {
  const e=w/2-r, top=y+h-r, bot=y+r;
  return [...arc(x+e,bot,r,-90,0,5),...arc(x+e,top,r,0,90,5),
    ...arc(x-e,top,r,90,180,5),...arc(x-e,bot,r,180,270,5)];
}
function frame(p,x,z,length) {
  const outer=rounded(x,.18,length,.82,.09), inner=rounded(x,.415,length-.38,.34,.06);
  const point=(v,d)=>[v[0],v[1],z+d];
  for(let i=0;i<outer.length;i++) {
    const j=(i+1)%outer.length, a=outer[i], b=outer[j], c=inner[j], d=inner[i];
    p.quad(point(a,.02),point(b,.02),point(c,.02),point(d,.02),0xe0e2e1, {shade:[.91,.91,1,1]});
    p.quad(point(d,-.02),point(c,-.02),point(b,-.02),point(a,-.02),0xe0e2e1);
    p.quad(point(a,.02),point(a,-.02),point(b,-.02),point(b,.02),0xe0e2e1);
    p.quad(point(d,-.02),point(d,.02),point(c,.02),point(c,-.02),grey);
  }
}
// Shaft ends use one visible cap where the opposite end seats against a housing.
function shaftEnd(b,x,y,z,length,r,color,segments=8) {
  const end=z+length;
  rod(b,[x,y,z],[x,y,end],r,color,segments);
  const ring=[];
  for(let j=0;j<segments;j++){
    const a=Math.sign(length)*j*2*Math.PI/segments;
    ring.push(b.vert(x+r*Math.cos(a),y+r*Math.sin(a),end,0,0,Math.sign(length),
      Math.cos(a),Math.sin(a),color));
  }
  for(let j=1;j<segments-1;j++) b.i.push(ring[0],ring[j],ring[j+1]);
}
function wheel(p,s,x,y) {
  const z=-.8;
  shaftEnd(s,x,y,-.71,-.108,.024,silver,6);
  const ring=[];
  for(let j=0;j<9;j++){
    const a=j*2*Math.PI/9, c=Math.cos(a), n=Math.sin(a);
    const section=[];
    for(let k=0;k<3;k++){
      const angle=k*Math.PI*2/3, radius=.094+.017*Math.cos(angle);
      section.push(p.vert(x+radius*c,y+radius*n,z+.017*Math.sin(angle),
        c*Math.cos(angle),n*Math.cos(angle),Math.sin(angle),j/9,k/3,rubber));
    }
    ring.push(section);
    if(j%3===0){
      const corner=(r,w)=>[x+r*c-w*n,y+r*n+w*c,z+.004];
      s.quad(corner(.018,.007),corner(.09,.007),corner(.09,-.007),corner(.018,-.007),grey,{both:true});
    }
  }
  for(let j=0;j<9;j++) for(let k=0;k<3;k++) {
    const a=ring[j], b=ring[(j+1)%9], i=(k+1)%3;
    p.i.push(a[k],b[k],b[i],a[k],b[i],a[i]);
  }
  shaftEnd(p,x+.094,y,z,-.049,.015,iron,5);
}
function portal(p,s,x,top) {
  for(const z of [-.59,.59]) {
    p.box(x,.99,z,.089,top-.99,.083,ivory,{faces:"xXzZ"});
    p.box(x,top-.16,z,.117,.09,.11,grey,{faces:"xXzZ"});
  }
  p.box(x,top,-.005,.092,.067,1.27,ivory);
  for(const z of [-.28,.27]) {
    rod(s,[x,1.11,z],[x,top+.084,z],.017,silver,6);
    p.box(x,top+.068,z,.10,.028,.082,rubber,{faces:"xXYzZ"});
  }
}
function carrier(p,s,x,len,z,upper) {
  const y=upper?1.09:.92;
  p.box(x,y,z,len,.068,.079,upper?grey:iron,{faces:'xXyzZ'});
  p.box(x,y+.067,z,len,.019,.086,upper?rubber:belt,{faces:'YzZ'});
  const count=upper?Math.floor(len/.275):2;
  for(let j=0;j<count;j++){
    const X=x-len/2+(j+.5)*len/count;
    shaftEnd(s,X,y+.026,z-.038,-.029,.041,upper?silver:grey);
  }
}
function twist(p,x,len,side) {
  // A half turn folds the strip inwards over the carrier.
  const samples=[];
  for(let j=0;j<=10;j++){
    const t=j/10, s=t*t*(3-2*t), arch=Math.sin(t*Math.PI);
    const z=side*(.25-.15*s), y=1.034+.070*arch, a=side*Math.PI*s;
    samples.push([-1,1].map(k=>[x+len*(t-.5),y+k*.052*Math.sin(a),z+k*.052*Math.cos(a)]));
  }
  for(let j=1;j<samples.length;j++) {
    const [a,b]=samples[j-1],[c,d]=samples[j];
    p.quad(a,b,d,c,belt,{both:true});
  }
}
function feedCartons(p,s,x) {
  for(let i=0;i<5;i++) p.box(x,.965,-.46+i*.23,1.48,.042,.12,belt,{faces:"xXYzZ"});
  p.at(x-.19,1.031,0,0,0,-.047);
  for(let i=0;i<16;i++)
    p.box(i*.0018,i*.007,(i%3-1)*.0015,.78,.007,.996,i%3?0xd6ceba:0xcfc7b6,
      {faces:i===15?'xXzZY':'xXzZ'});
  p.pop();
  for(const z of [-.54,.54]) {
    profile(p,x,[[-.72,1.04],[.29,1.04],[.23,1.54],[.15,1.61],[-.27,1.55],[-.62,1.31]],z-.018,z+.018,ivory);
    p.box(x+.32,1.02,z*.67,.046,.49,.064,silver);
  }
  rod(s,[x+.32,1.47,-.64],[x+.32,1.47,.64],.029);
}
function glue(p,s,x) {
  p.box(x,1.17,.48,.28,.27,.25,iron,{bevel:.013});
  p.box(x,1.44,.48,.31,.034,.27,silver,{faces:"xXYzZ"});
  const path=[[x+.10,1.39,.48],[x+.20,1.53,.43],[x+.30,1.54,.27],[x+.42,1.32,.20],[x+.49,1.24,.14]];
  for(let j=1;j<path.length;j++) rod(p,path[j-1],path[j],.022,rubber);
  rod(s,path[4],[x+.51,1.12,.14],.016);
}
function compression(p,s,x,len) {
  for(const z of [-.214,.214]){
    p.box(x-.18,1.0,z,len-.48,.073,.205,rubber,{faces:"xXzZY"});
    p.box(x-.36,1.105,z,len-.92,.089,.19,belt,{faces:"yYzZ"});
    p.box(x-.36,1.194,z,len-.96,.07,.108,grey,{faces:"xXYzZ"});
    for(const dx of [-1,1]) {
      const X=x-.36+dx*(len-.92)/2;
      rod(s,[X,1.149,z-.11],[X,1.149,z+.11],.047,silver,10,true);
    }
  }
  slope(p,x+len/2-.43,.97,0,.83,.05,1.20,-.09,grey);
  for(let j=0;j<36;j++){
    const X=x-len/2+.24+j*.085;
    p.at(X,1.086,0,0,0,.061);
    p.box(0,0,0,.43,.005,.46,0xd9d7cf,{faces:j===0?'xXzZ':'XzZ'});
    // Colour the crease within the sheet face to keep it stable at grazing angles.
    for(const [left,right,stock] of [[-.215,.211,0xd9d7cf],[.211,.215,0xc3c2bc]]) {
      p.quad([left,.005,.23],[right,.005,.23],[right,.005,-.23],[left,.005,-.23],stock);
    }
    p.pop();
  }
  portal(p,s,x-.71,1.42);
  for(const z of [-.214,.214]) {
    p.box(x-.71,1.255,z,.079,.176,.075,grey);
    p.box(x+.71,1.019,z*.97,.075,.285,.059,silver);
    rod(s,[x+.71,1.327,z-.06],[x+.71,1.327,z+.06],.030,iron,8,true);
  }
}
function swingPanel(p,s,x) {
  rod(s,[x,1.0,.57],[x,1.55,.57],.036);
  rod(s,[x,1.50,.57],[x+.26,1.50,-.13],.032);
  p.at(x+.26,1.346,-.14,-.16).box(0,0,0,.38,.30,.12,ivory,{bevel:.016});
  face(p,-.029,.086,-.064,.267,.172,iron);
  face(p,-.029,.101,-.069,.234,.142,0x586e74);
  buttons(p,-.108,.049,-.064); p.pop();
}
// Folder-gluer with an open transmission, folding carriers and shingled compression delivery.
function gluer(p,s,g) {
  let start=-7;
  for(let i=0;i<sections.length;i++) {
    const len=sections[i], x=start+len/2;
    for(const z of [-.695,.695]){
      frame(p,x,z,len);
      // Narrow inboard rails carry the cross-shaft bearings below the upper flange.
      p.box(x,.684,z*.94,len-.20,.092,.043,grey,{faces:'zZy'});
      for(const dir of [-1,1]) {
        const X=x+dir*(len/2-.18);
        s.cyl([X,0,z],[X,.18,z],.064,iron,{seg:6,r2:.038,caps:false});
      }
    }
    p.box(x,.20,0,len-.14,.026,.86,iron,{faces:"YxzXZ"});
    for(let dx=.14;dx<len-.05;dx+=.45) {
      const X=start+dx;
      rod(s,[X,.711,-.654],[X,.711,.654],.018);
    }
    for(const dx of [-.30,.30]) {
      const X=x+dx*len;
      p.box(X,.505,-.59,.15,.28,.17,grey,{faces:"xzXZy",...shade});
      rod(s,[X,.59,-.51],[X,.59,.675],.027,silver,6);
      shaftEnd(s,X,.59,-.687,-.014,.029,silver,8);
      shaftEnd(s,X,.59,-.673,-.014,.047,iron,8);
      shaftEnd(s,X,.59,-.19,-.104,.063,grey);
    }
    for(const y of [.525,.65]) p.box(x,y,-.242,len*.60,.009,.096,rubber,{faces:'YzZ'});
    p.box(x,.47,.77,len-.15,.064,.08,grey,{faces:'xXYZ'});
    rod(s,[start+.02,.71,.754],[start+len-.024,.71,.754],.026,silver,6);
    p.box(x+.18,.61,.754,.19,.19,.155,grey,{faces:"XYzZy"});
    rod(p,[x-.14,.71,.754],[x+.092,.71,.754],.091,iron,8,true);
    for(const dx of [-.32,.32]) wheel(p,s,x+dx*len,.836);
    if(i===0) feedCartons(p,s,x);
    if(i===1) {
      for(let j=0;j<10;j++) {
        const X=start+.09+j*.105;
        rod(s,[X,1.00,-.59],[X+.122,1.00,.59],.042,silver,8);
      }
      p.box(x,1.024,-.56,len-.08,.069,.039,grey);
    }
    if(i===2||i===3) {
      for(const z of [-.39,0,.39]) carrier(p,s,x,len-.08,z,false);
      for(const z of [-.28,.27]) carrier(p,s,x,len-.14,z,true);
      portal(p,s,x-.30,1.46);
      for(const sign of [-1,1]) {
        const a=[start+.2,1.02,sign*.53], b=[x,1.21,sign*.39], c=[start+len-.22,1.12,sign*.20];
        rod(s,a,b,.024); rod(s,b,c,.024);
      }
      if(i===3) glue(p,s,x-.26);
    }
    if(i===4){
      for(const z of [-.25,.25]) p.box(x,.97,z,len-.06,.06,.094,rubber);
      twist(p,x,len-.08,-1); twist(p,x,len-.08,1);
      portal(p,s,x+.32,1.47); swingPanel(p,s,x-.65);
      for(const dir of [-1,1]){
        const X=x+dir*.653, l=X-.62,r=X+.62;
        g.quad([r,1.01,-.70],[l,1.01,-.70],[l,1.42,-.62],[r,1.42,-.62],0x93a1a1);
        rod(s,[l,1.42,-.62],[r,1.42,-.62],.014);
        for(const Xh of [l+.10,r-.10]) p.box(Xh,.984,-.71,.087,.079,.046,iron);
      }
    }
    if(i===5) compression(p,s,x,len);
    start+=len+.106;
  }
}
function gluerLow(p,s) {
  let start=-7;
  for(let i=0;i<sections.length;i++) {
    const len=sections[i], x=start+len/2;
    p.box(x,.22,0,len-.14,.028,.96,iron,{faces:"Y"});
    for(const z of [-.695,.695]){
      // At hall-view distance the cut-through needs just the two faces and top edge.
      const left=start, right=start+len, color=0xe0e2e1;
      for(const dz of [-.02,.02]) {
        for(const [x0,x1,y0,y1] of [[left,right,.18,.415],[left,right,.755,1],
          [left,left+.19,.415,.755],[right-.19,right,.415,.755]]) {
          const pts=[[x0,y0,z+dz],[x1,y0,z+dz],[x1,y1,z+dz],[x0,y1,z+dz]];
          p.quad(...(dz<0?pts.reverse():pts),color);
        }
      }
      p.quad([left,1,z+.02],[right,1,z+.02],[right,1,z-.02],[left,1,z-.02],color);
    }
    for(const z of [-.27,.27]) p.box(x,.96,z,len-.07,i===5?.23:.092,i===5?.13:.095,i===5?belt:grey);
    for(const dir of [-1,1]) p.box(x+dir*(len/2-.2),0,0,.09,.24,1.39,iron);
    for(const dx of [-.24,.24]) rod(s,[x+dx*len,.675,-.68],[x+dx*len,.675,.68],.027,silver,5);
    if(i===0){
      slope(p,x-.18,1.035,0,.78,.112,.996,-.047,0xd6ceba);
      for(const z of [-.54,.54]) p.box(x-.11,1.04,z,1.0,.52,.044,ivory);
    }else if(i>=2 && i<=4){
      for(const z of [-.60,.60]) p.box(x,.98,z,.08,.49,.08,ivory);
      p.box(x,1.47,0,.08,.066,1.28,ivory);
    }
    if(i===4) {
      p.box(x-.66,.98,.58,.056,.54,.058,grey);
      p.box(x-.51,1.48,.21,.35,.06,.76,grey);
      p.box(x-.37,1.34,-.14,.37,.31,.10,ivory);
      face(p,x-.37,1.43,-.195,.28,.17,iron);
    }
    if(i===3) p.box(x,.45,.72,len-.04,.26,.26,grey);
    if(i===5) p.box(x,1.052,0,len-.07,.012,.46,0xd9d7cf);
    start+=len+.106;
  }
}

export async function build(ctx,{item, detail='high'}) {
  const T=ctx.THREE, p=new Builder(T,{tile:2}), s=new Builder(T), g=new Builder(T);
  const low=detail==='low', pressItem=item==='offsetpress';
  if (pressItem) low?pressLow(p):press(p,s,g);
  else if(item==='foldergluer') low?gluerLow(p,s):gluer(p,s,g);
  else throw new Error('Unknown machine '+item);
  const m=materials(ctx,detail), parts={paint:[p,m.paint],steel:[s,m.steel]};
  if(g.tris){
    if(!glassMaterials.has(T)) glassMaterials.set(T,new T.MeshStandardMaterial({
      vertexColors:true, transparent:true, opacity:.28, depthWrite:false, roughness:.25, side:T.DoubleSide
    }));
    parts.guards=[g,glassMaterials.get(T),{cast:false,receive:false}];
  }
  return finish(item,parts,pressItem?{w:12,l:3,h:2.05}:{w:14,l:1.7,h:1.65});
}
