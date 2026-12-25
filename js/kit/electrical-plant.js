// Outdoor condensers, acoustic generator package, single-shaft boiler stack and twin exhaust risers. Dimensions in metres.
import { Geo, TONE as T, canvasTexture, finish, paint, rng, shade, shared } from './electrical-util.js';

const TAU = Math.PI * 2;
const white = 0xffffff;
const joint = 0x545853;

function acAtlas(ctx) {
  return shared(ctx, 'condenser-wires-and-coil', () => {
    const map = canvasTexture(ctx, (g, size) => {
      g.scale(size / 512, size / 512);
      // Upper half: open wire guard. Lower half: aluminium coil with folded fin edges.
      g.fillStyle = '#a2a49f';
      g.fillRect(0,0,512,288);
      g.fillStyle = '#555e5c';
      g.fillRect(0, 288, 512, 224);
      for (let y = 289; y < 512; y += 4) {
        g.fillStyle = '#8a9390'; g.fillRect(0,y,512,1.2);
      }
      for (let x = 10; x < 512; x += 44) {
        g.fillStyle = '#383f40'; g.fillRect(x,288,7,224);
        g.fillStyle = '#acafa7'; g.fillRect(x-2,288,4,224);
      }
    }, {repeat:false});
    // Separate coverage from colour so mip filtering preserves fine wires over the dark bore.
    const alphaMap = canvasTexture(ctx, (g,size) => {
      g.scale(size/512,size/512);
      g.fillStyle = '#000';
      g.fillRect(0,0,512,288);
      g.fillStyle = g.strokeStyle = '#fff';
      g.fillRect(0,288,512,224);
      g.translate(128,128);
      for(let i=0;i<12;i++) {
        g.beginPath();
        g.moveTo(24,0);
        g.lineTo(123,0);
        g.lineWidth=1.94;
        g.stroke();
        g.rotate(TAU/12);
      }
      for(let i=0;i<14;i++) {
        g.beginPath();
        g.arc(0,0,28+i*7.35,0,TAU);
        g.lineWidth=(i===6 || i===13)?2.65:1.94;
        g.stroke();
      }
      g.beginPath();
      g.arc(0,0,26.5,0,TAU);
      g.fill();
    }, {repeat:false,srgb:false});
    return new ctx.THREE.MeshStandardMaterial({map,alphaMap,roughness:.85,transparent:true,depthWrite:false});
  });
}

function frontPlate(g,x,y,z,w,h,color) {
  g.quad([x+w/2,y-h/2,z],[x-w/2,y-h/2,z],[x-w/2,y+h/2,z],[x+w/2,y+h/2,z],color);
}

function fan(g, atlas, x, y, z, radius, count, bounds) {
  const [left,right,bottom,top]=bounds;
  // Map the circular opening directly to the four edges of the pressed front.
  const point = (t,r,depth) => [x+r*Math.cos(t),y+r*Math.sin(t),z+depth];
  for (let i=0;i<count;i++) {
    const a=i*TAU/count, b=(i+1)*TAU/count;
    const square = t => {
      const c=Math.cos(t), s=Math.sin(t), scale=Math.max(Math.abs(c),Math.abs(s));
      return [x+c/scale*(c<0?x-left:right-x),y+s/scale*(s<0?y-bottom:top-y),z];
    };
    const rim = t => point(t,radius,0);
    const plate=[square(b),square(a),rim(a),rim(b)];
    g.quad(...plate,T.acWhite,plate.map(([px,py])=>[px/1.6,py/1.6]));
    g.quad(rim(b),rim(a),point(a,radius-.011,.057),point(b,radius-.011,.057),0x727773);
  }
  frontPlate(g,x,y,z+.057,radius*2,radius*2,0x363c3c);
  for(let blade=0;blade<3;blade++) {
    const a=blade*TAU/3;
    const sections = [[.13,.1,.58],[.53,-.06,.84],[.83,.19,.89],[.92,.45,.73]];
    for(let j=1;j<sections.length;j++) {
      const [r0,l0,h0]=sections[j-1], [r1,l1,h1]=sections[j];
      g.quad(point(a+h0,r0*radius,.038),point(a+h1,r1*radius,.032),
        point(a+l1,r1*radius,.044),point(a+l0,r0*radius,.049),shade(0x656c68,1-j*.035));
    }
  }
  g.lathe([x,y,z+.041],[0,0,-1],[[.052,0],[.050,.016],[.034,.023],[0,.024]],8,0x73766e);
  // Rolled outer guard and the four brackets securing it to the pressed shroud.
  g.lathe([x,y,z-.007],[0,0,-1],[[radius+.003,0],[radius+.003,.009],[radius-.003,.009]],count===24?16:count,0xb2b4aa);
  for (const angle of [.125,.375,.625,.875]) {
    const px=x+(radius+.009)*Math.cos(TAU*angle), py=y+(radius+.009)*Math.sin(TAU*angle);
    frontPlate(g,px,py,z-.010,.028,.022,0x9c9e94);
  }
  atlas.quad([x+radius,y-radius,z-.014],[x-radius,y-radius,z-.014],
    [x-radius,y+radius,z-.014],[x+radius,y+radius,z-.014],white,
    [[.5,.5],[0,.5],[0,1],[.5,1]]);
}

function condenser(ctx, detail, tall) {
  const hi = detail !== 'low', w=tall?1.05:.86, d=tall?.38:.33, h=tall?1.43:.70;
  const g=new Geo(), atlas=new Geo(), foot=.09, top=h+foot, z=-d/2;
  const x=tall?-.148:-.125, r=tall?.27:.26, half=r+.027;
  const centers=tall?[foot+.375,top-.375]:[foot+h/2];
  for(const s of [-1,1]) g.box(s*w*.32,foot/2,0,.085,foot,d+.04,0x8d8980,{skip:'y'});
  if (hi) {
    // Face corners are clipped in plan. Keep the front open around each fan.
    const c=.016, X=w/2, Z=d/2;
    const corners=[[-X+c,z],[X-c,z],[X,z+c],[X,Z-c],[X-c,Z],[-X+c,Z],[-X,Z-c],[-X,z+c]];
    for(let i=1;i<8;i++) {
      const [a,b]=corners[i], [e,f]=corners[(i+1)%8];
      g.quad([e,foot,f],[a,foot,b],[a,top-.024,b],[e,top-.024,f],T.acWhite);
    }
    const shoulder=top-.024;
    for(const y of [foot,shoulder]) {
      const loop=corners.map(([cx,cz])=>[cx,y,cz]);
      if(y===shoulder) loop.reverse();
      for(let i=1;i<7;i++) g.tri(loop[0],loop[i],loop[i+1],T.acWhite);
    }
    // Each pressed panel fills its entire bay. Both bays share the same seam vertices.
    const seam=(centers[0]+centers[centers.length-1])/2;
    centers.forEach((y,i)=>fan(g,atlas,x,y,z,r,tall?24:40,
      [-X+c,X-c,i?seam:foot,tall && !i?seam:shoulder]));
    g.box(0,top-.016,0,w-.038,.018,d-.038,0x969993,{skip:'yY'});
    g.bevelBox(0,top,0,w+.012,.021,d+.012,.005,T.acWhite);
    const service=x+half+.014;
    frontPlate(g,service,foot+h/2,z-.005,.006,h-.035,T.acShadow);
    if(tall) frontPlate(g,(service+X)/2,foot+.35,z-.005,X-service-.018,.006,T.acShadow);
    for(const hx of tall ? [service+.088,-X+.114] : [service+.08]) {
      g.box(hx,top-.073,z-.004,.093,.029,.012,T.acShadow,{skip:'Z'});
      frontPlate(g,hx,top-.074,z-.012,.071,.012,joint);
    }
    const uv=[[.01,.018],[.985,.018],[.985,.41],[.01,.41]];
    const b=foot+.039,t=top-.042;
    atlas.quad([-X-.004,b,z+.037],[-X-.004,b,Z-.037],[-X-.004,t,Z-.037],[-X-.004,t,z+.037],white,uv);
    atlas.quad([-X+.04,b,Z+.004],[X-.07,b,Z+.004],[X-.07,t,Z+.004],[-X+.04,t,Z+.004],white,uv);
    if(!tall) {
      for(const s of [-1,1]) {
        g.steel([s*w*.32,foot-.014,z-.021],[s*w*.32,foot-.014,Z+.02],'L',.026,.11,.005,T.galv);
        for(const end of [-1,1]) {
          const fz=end*(Z-.005);
          g.tube([s*w*.32,foot-.001,fz],[s*w*.32,foot+.012,fz],.013,6,T.rust,{caps:'b'});
        }
      }
    }
    g.box(X+.014,foot+.18,.025,.045,.17,.12,T.acShadow,{skip:'x'});
    for(let j=0;j<3;j++) {
      const px=X+.021+j*.009, pz=.001+j*.027, radius=[.011,.009,.005][j];
      g.path([[px,.203,pz],[px,.076,pz],[px,.035,pz+.021],[px,.025,Z+.048]],
        radius,4,[T.copper,0x66625a,T.rubber][j]);
    }
  } else {
    g.box(0,foot+(h+.01)/2,0,w,h+.01,d,T.acWhite,{skip:'y'});
    g.box(w/2+.018,foot+.17,.036,.052,.17,.13,T.acShadow,{skip:'x'});
    for (const y of centers) {
      const n=tall?8:14;
      for(let i=1;i<n-1;i++) {
        const p=j=>[x+r*Math.cos(TAU*j/n),y+r*Math.sin(TAU*j/n),z-.016];
        g.tri(p(0),p(i+1),p(i),0x565957);
      }
      const hub=.051;
      g.quad([x+hub,y,z-.031],[x,y-hub,z-.031],[x-hub,y,z-.031],[x,y+hub,z-.031],0x8b8c86);
    }
    g.quad([-w/2+.04,foot+.03,d/2+.015],[w/2-.04,foot+.03,d/2+.015],
      [w/2-.04,top-.03,d/2+.015],[-w/2+.04,top-.03,d/2+.015],0x737977);
    g.quad([-w/2-.015,foot+.03,z+.025],[-w/2-.015,foot+.03,-z-.025],
      [-w/2-.015,top-.03,-z-.025],[-w/2-.015,top-.03,z+.025],0x737977);
  }

  return finish(ctx,tall?'acunitlarge':'acunit',{paint:{geo:g,material:paint(ctx,detail)},
    grille:hi?{geo:atlas,material:acAtlas(ctx),castShadow:false}:null},
    {w:w+.05,l:d+.07,h:top+.011});
}
export function acunit(ctx,detail,options={}) { return condenser(ctx,detail,false); }
export function acunitlarge(ctx,detail,options={}) { return condenser(ctx,detail,true); }

// Bent sheet slats open downward, with a returned lip that catches the skylight.
function louvres(g,cx,cy,cz,w,h,n,rotation,hi) {
  const local=new Geo(), pitch=h/n;
  if(!hi) {
    local.box(0,0,-.0075,w+.054,h+.054,.015,0x646760,{skip:'zZy'});
    // Flush alternating blade faces and shadow slots share both horizontal edges.
    for(let i=0;i<7;i++) frontPlate(local,0,(i-3)*(h+.054)/7,-.015,
      w+.054,(h+.054)/7,i%2?0x686c66:0x979a91);
    g.add(local,cx,cy,cz,rotation);
    return;
  }
  local.box(0,0,0,w+.054,h+.054,.034,0x424847,{skip:'Z'});
  for(let i=0;i<n;i++) {
    const y=-h/2+i*pitch;
    const p=(side,dy,dz)=>[side*w/2,y+dy,dz];
    local.quad(p(1,.12*pitch,-.079),p(-1,.12*pitch,-.079),p(-1,pitch,-.016),p(1,pitch,-.016),0xa9aba1);
    local.quad(p(1,0,-.077),p(-1,0,-.077),p(-1,.12*pitch,-.079),p(1,.12*pitch,-.079),0x8c8f88);
    for(const side of [-1,1]) {
      const pts=[p(side,0,-.077),p(side,pitch,-.016),p(side,0,-.016)];
      local.tri(...(side>0?pts:pts.reverse()),0x767b73);
    }
  }
  const frame=(x,y,width,height,skip)=>{
    local.box(x,y,-.035,width,height,.095,T.enclosure,{skip:skip+'y'});
    local.box(x,y,-.035,width,height,.095,0x34352f,{skip:'xXzZY'});
  };
  for(const s of [-1,1]) {
    frame(s*(w/2+.018),0,.038,h+.072,'Z');
    frame(0,s*(h/2+.016),w,.032,'ZxX');
  }
  g.add(local,cx,cy,cz,rotation);
}

function accessDoor(g,x,z,side,hand,control,hi) {
  const face=new Geo(), w=.926, h=1.98, cy=1.48;
  if(hi) {
    frontPlate(face,0,cy,-.017,w+.008,h+.015,joint);
    // Four folded returns enclose a shallow pressed centre panel.
    const faceCorners=(inset,z)=>[[w/2-inset,cy-h/2+inset,z],[-w/2+inset,cy-h/2+inset,z],
      [-w/2+inset,cy+h/2-inset,z],[w/2-inset,cy+h/2-inset,z]];
    const outer=faceCorners(0,-.018), inner=faceCorners(.012,-.048);
    const split=inner.slice(0,2).map(([x,y,z])=>[x,y+.4,z]);
    face.quad(inner[0],inner[1],split[1],split[0],T.enclosure);
    face.quad(split[0],split[1],inner[2],inner[3],T.enclosure);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      face.quad(outer[i],outer[j],inner[j],inner[i],shade(T.enclosure,.98));
    }
    face.tone((x,y)=>1-.12*Math.max(0,Math.min(1,(split[0][1]-y)/.4)));
    // The lock sits near the centre seam, opposite the external hinge barrels.
    const latch=hand*(w/2-.116), hinge=-hand*(w/2-.035);
    face.box(latch,1.47,-.053,.079,.135,.019,T.acShadow,{skip:'Z'});
    face.box(latch,1.47,-.066,.048,.095,.014,joint,{skip:'Z'});
    face.box(latch,1.458,-.075,.021,.060,.016,T.steelGrey,{skip:'Z'});
    for(const y of [.68,1.49,2.29]) {
      frontPlate(face,hinge,y,-.054,.073,.097,0xa5a497);
      face.tube([hinge-hand*.026,y-.058,-.061],[hinge-hand*.026,y+.058,-.061],.015,6,T.galvDark,{caps:'b'});
      for(const sign of [-1,1]) frontPlate(face,hinge+hand*.013,y+sign*.029,-.067,.011,.011,0x777a71);
    }
    if(control) {
      face.bevelBox(0,1.88,-.059,.40,.34,.032,.012,0x727874);
      frontPlate(face,0,1.88,-.080,.342,.284,0x343f42);
      frontPlate(face,0,1.895,-.086,.223,.094,0x506164);
      face.box(.145,1.51,-.057,.073,.075,.018,T.dangerYellow,{skip:'Z'});
      face.tube([.145,1.51,-.064],[.145,1.51,-.093],.023,10,T.dangerRed,{caps:'b'});
    }
  } else face.box(0,cy,-.013,w-.024,h-.022,.031,T.enclosure,{skip:'Zy'});
  g.add(face,x,0,z,side>0?Math.PI:0);
}

function generatorRoof(g,hi) {
  const corners=[[-3.04,-1.24],[3.04,-1.24],[3.04,1.24],[-3.04,1.24]];
  const roof=([x,z],drop=0)=>[x,2.61-.023*(z+1.24)-drop,z];
  g.quad(...corners.slice().reverse().map(p=>roof(p)),mix(T.enclosure,0xe2dfd5,.32));
  for(let i=0;i<4;i++) {
    const a=corners[i], b=corners[(i+1)%4];
    g.quad(roof(a),roof(b),roof(b,.052),roof(a,.052),0xb9b9ad);
  }
  for(const x of [-1.05,-.08]) {
    g.box(x,2.649,.43,.13,.20,.31,T.galvDark,{skip:'yY'});
  }
  const y=2.864,z=.43;
  g.lathe([-1.38,y,z],[1,0,0],[[0,0],[.176,0],[.21,.06],[.21,1.54],[.176,1.6],[0,1.6]],
    hi?20:8,T.silver,{hexes:[0x807e74,0x9a978a,T.silver,0xa19a89,0x858275]});
  if(hi) {
    for(const x of [-1.28,-1.05,-.08,.12]) {
      g.tube([x-.018,y,z],[x+.018,y,z],.216,16,0x8f9088);
    }
    g.path([[-1.64,2.55,z],[-1.64,2.74,z],[-1.615,2.81,z],[-1.56,y,z],[-1.37,y,z]],.071,10,T.steelGrey);
    g.tube([-1.64,2.55,z],[-1.64,2.612,z],.114,12,T.galvDark,{caps:'b'});
    for(const x of [-2.52,2.52]) for(const ez of [-.96,.96]) {
      const base=roof([x,ez])[1];
      g.box(x,base+.003,ez,.225,.025,.124,T.galvDark,{skip:'y'});
      g.path([[x-.068,base+.013,ez],[x-.063,base+.105,ez],[x-.036,base+.141,ez],
        [x+.04,base+.141,ez],[x+.063,base+.105,ez],[x+.068,base+.013,ez]],.018,6,T.steelGrey);
    }
  }
  g.path([[.209,y,z],[.32,y,z],[.375,2.90,z],[.399,2.95,z],[.399,3.091,z]],.069,hi?12:5,0x777770);
  if(hi) g.lathe([.399,3.091,z],[0,1,0],[[.069,0],[.055,0],[.055,-.109],[0,-.11]],12,joint);
}

export function gensetcontainer(ctx,detail,options={}) {
  const hi=detail!=='low',g=new Geo();
  if(hi) g.bevelBox(0,.075,0,6.50,.15,2.90,.029,T.plinth,{skipBottom:true});
  else g.box(0,.075,0,6.50,.15,2.90,T.plinth,{skip:'y'});
  g.box(0,.266,0,5.97,.272,2.34,0x515551,{skip:'Y'});
  const ring=[[-3,-1.2],[3,-1.2],[3,1.2],[-3,1.2]];
  g.quad(...ring.map(([x,z])=>[x,.40,z]),0x34352f);
  for(let i=0;i<4;i++) {
    const [x,z]=ring[i], [ex,ez]=ring[(i+1)%4];
    g.quad([ex,.40,ez],[x,.40,z],[x,2.60-.023*(z+1.24),z],
      [ex,2.60-.023*(ez+1.24),ez],0xa4a69b);
  }
  for(const s of [-1,1]) {
    for(let j=0;j<6;j++) {
      const x=(j-2.5)*.972;
      if(s>0 && j>=4) continue;
      accessDoor(g,x,s*1.2,s,(j%2?-1:1)*(-s),s<0 && j===2,hi);
    }
    if(hi) {
      for(const y of [.177,.387]) g.box(0,y,s*1.172,6,.035,.085,T.steelGrey,{skip:'y'});
      for(const x of [-1.08,1.08]) {
        g.box(x,.273,s*1.178,.30,.144,.052,0x84867e,{skip:'y'});
        g.box(x,.273,s*1.21,.25,.105,.016,0x343936,{skip:'y'});
      }
    }
    louvres(g,s*3,1.50,0,1.96,1.66,hi?16:3,s*Math.PI/(-2),hi);
  }
  louvres(g,1.93,1.62,1.2,1.62,1.32,hi?11:3,Math.PI,hi);
  if(hi) {
    for(const x of [-2.43,2.43]) louvres(g,x,.876,-1.249,.63,.44,5,0,true);
    g.bevelBox(-2.37,.73,1.219,.55,.33,.16,.021,T.acShadow);
    g.tube([-1.75,1.12,1.247],[-1.75,1.12,1.307],.084,12,T.galvDark,{caps:'b'});
    g.box(-1.75,.989,1.257,.245,.032,.144,T.steelGrey,{skip:'Z'});
    frontPlate(g,-.68,1.86,-1.255,.18,.077,0xb3b4ac);
    for(const x of [-2.82,2.82]) {
      g.path([[x,.49,-1.254],[x,.40,-1.257],[x,.36,-1.21],[x,.24,-1.21]],.012,5,T.earthStrip);
      g.tube([x,.485,-1.246],[x,.485,-1.274],.023,6,T.earthStrip,{caps:'b'});
    }
  }
  generatorRoof(g,hi);

  return finish(ctx,'gensetcontainer',{paint:{geo:g,material:paint(ctx,detail)}},{w:6.5,l:2.9,h:3.091});
}

function mix(a,b,t) {
  let out=0;
  for(const s of [0,8,16]) out |= Math.round(((a>>s)&255)*(1-t)+((b>>s)&255)*t)<<s;
  return out;
}

// Flanged joints every 3 m; taller flues get longer sections instead of more joints.
const flueJoints = height => { const step=Math.max(3,(height-2)/3.4), out=[]; for(let y=step;y<height-2;y+=step) out.push(y); return out; };

function flue(g,x,z,outletY,hi,index,height) {
  // Each ring is normal to the centreline. Bends retain their bore, including at the mouth.
  const rings=[], bend=.27, base=.93, top=outletY-bend;
  const ring=(cx,y,angle)=>rings.push([cx,y,angle]);
  ring(x-.64,base-bend,0);
  const steps=hi?3:1;
  const lowerSteps=hi?5:1;
  for(let i=0;i<=lowerSteps;i++) {
    const a=i*Math.PI/(2*lowerSteps);
    ring(x-bend+bend*Math.sin(a),base-bend*Math.cos(a),a);
  }
  const joints=flueJoints(height);
  if(hi) for(const y of [1.7,...joints.flatMap(h=>[h-.04,h+1.1,h+2.1]).filter(h=>h<height-1.9).slice(0,7),height-1.4])
    ring(x,y,Math.PI/2);
  for(let i=0;i<=steps;i++) {
    const a=i*Math.PI/(2*steps);
    ring(x+bend*(1-Math.cos(a)),top+bend*Math.sin(a),Math.PI/2-a);
  }
  ring(x+bend+.47,outletY,0);
  const n=hi?12:6, first=g.p.length/3;
  const random=rng(812+index);
  const streak=Array.from({length:n},()=>random()**2);
  for(let k=0;k<rings.length;k++) {
    const patch=Array.from({length:n},()=>random());
    const [cx,y,angle]=rings[k];
    for(let j=0;j<=n;j++) {
      const a=j*TAU/n,nx=Math.sin(angle)*Math.sin(a),ny=-Math.cos(angle)*Math.sin(a),nz=Math.cos(a);
      const side=j%n;
      const belowFlange=Math.min(...joints.map(h=>h>=y?h-y:Infinity),99);
      const oxide=.04+.42*Math.max(0,1-y/2.6)+.3*patch[side]**2
        +.5*streak[side]*Math.exp(-belowFlange/.55);
      const metal=mix(0x9c9890,0x7b5542,Math.min(.9,oxide));
      const soot=Math.max(0,1-(outletY-y))*.5+(k===rings.length-1?.2:0);
      const col=mix(metal,0x504f4b,soot);
      g.vert(cx+.135*nx,y+.135*ny,z+.135*nz,nx,ny,nz,col,j/n,y/1.6);
    }
    if(!k) continue;
    for(let j=0;j<n;j++) {
      const q=first+(k-1)*(n+1)+j;
      g.i.push(q,q+1,q+n+2,q,q+n+2,q+n+1);
    }
  }
  for(const [cx,y,sg] of [[x+.74,outletY,1],[x-.64,base-bend,-1]]) {
    const profile=sg<0
      ? [[.135,-.037],[.174,-.037],[.174,0],[.12,0],[.12,-.17],[0,-.17]]
      : [[.135,0],[.122,0],[.122,-.18],[0,-.18]];
    if(hi) g.lathe([cx,y,z],[sg,0,0],profile,n,0x44433e,
      {hexes:sg<0?[0x795d49,0x785d4c,0x816855,0x47433e,0x353431]:[0x5c5954,0x45443f,0x393835]});
    else g.lathe([cx,y,z],[sg,0,0],[[.135,0],[0,0]],n,0x464540);
  }
  if(hi) for(const y of joints)
    g.lathe([x,y,z],[0,1,0],[[.155,0],[.155,.036],[.133,.036]],12,0x8f8373);
}

function mast(g,braces,hi,height) {
  const pts=[[-.65,.00],[-.05,.00],[-.05,.60],[-.65,.60]];
  const on=(i,y)=>[pts[i][0],y,pts[i][1]];
  for(let i=0;i<4;i++) {
    if(hi) {
      g.box(pts[i][0],.371,pts[i][1],.17,.042,.17,T.rust,{skip:'y'});
      g.steel(on(i,.39),on(i,height-.30),'L',.065,.065,.006,0x918579,{roll:i*Math.PI/2});
      for(const s of [-1,1]) {
        const [x,z]=pts[i];
        g.tube([x+s*.054,.392,z+s*.052],[x+s*.054,.420,z+s*.052],.017,4,T.galvDark,{caps:'b'});
      }
    } else g.tube(on(i,.35),on(i,height-.30),.040,3,0x90877d);
  }
  // Distant bracing uses double-sided steel ribbons, aligned to the mast faces.
  const random=rng(614);
  function bar(i,j,y,t,thick) {
    const rust=.12+.48*Math.exp(-y/2.7)+.36*random()**2;
    const color=mix(0x88867f,0x764e3c,rust);
    const a=on(i,y),b=on(j,t);

    const len=Math.hypot(b[0]-a[0],t-y,b[2]-a[2]);
    const span=.6, dy=thick*.5*span/len;
    const point=(p,sign)=>[p[0]-sign*(b[0]-a[0])*(t-y)*dy/(span*span),p[1]+sign*dy,p[2]-sign*(b[2]-a[2])*(t-y)*dy/(span*span)];
    const v=[point(a,-1),point(b,-1),point(b,1),point(a,1)];
    if(hi && Math.abs(y-t)<.001 && (y>height-1.2 || y<.5)) {
      g.quad(...v,color);
      const dx=(b[2]-a[2])*.010/span,dz=-(b[0]-a[0])*.010/span;
      const back=v.map(([x,y,z])=>[x+dx,y,z+dz]);
      g.quad(...back.slice().reverse(),color);
    } else braces.quad(...v,color);
  }
  const braced=height-1.48, bays=Math.min(hi?9:4,Math.max(2,Math.round(braced/(hi?1.169:2.63))));
  for(let i=0;i<4;i++) {
    const j=(i+1)%4;
    for(let b=0;b<=bays;b++) {
      const y=.39+braced*b/bays;
      bar(i,j,y,y,.043);
      if(b<bays) bar(b%2?j:i,b%2?i:j,y,y+braced/bays,.039);
    }
    bar(i,j,height-.31,height-.31,.05);
  }
  if(!hi) return;
  for(const x of [-.54,-.16]) {
    g.tube([x,.40,.687],[x,height-.34,.687],.017,4,T.galvDark);
    for(let level=0;level<=bays;level+=3) {
      const y=.39+braced*level/bays;
      g.box(x,y,.642,.03,.024,.115,T.rust,{skip:'zZ'});
    }
  }
  for(let y=.59;y<=height-.38;y+=Math.max(.30,(height-.96)/36.8)) {
    // Folded rungs have a toe face and a narrow bearing surface.
    braces.quad([-.55,y+.012,.699],[-.15,y+.012,.699],[-.15,y+.012,.675],[-.55,y+.012,.675],0x988d81);
    braces.quad([-.55,y-.012,.699],[-.15,y-.012,.699],[-.15,y+.012,.699],[-.55,y+.012,.699],0x887e74);
  }
}

/** Two rusty flues with gooseneck outlets on a lattice mast, as behind the north sheds. Option: height (12). */
export function twinflue(ctx,detail,{height=12}={}) {
  const hi=detail!=='low', clamps=[.3,.5833,.9].map(k=>k*height),g=new Geo(),braces=new Geo();
  if(hi) g.bevelBox(0,.175,0,1.9,.35,1.5,.033,T.concrete,{skipBottom:true});
  else g.box(0,.175,0,1.9,.35,1.5,T.concrete,{skip:'y'});
  mast(g,braces,hi,height);
  const pipes=[[-.29,-.535,height-.135],[.26,-.166,height-.485]];
  for(const [i,[x,z,y]] of pipes.entries()) {
    flue(g,x,z,y,hi,i,height);
    if(hi) {
      g.steel([x-.17,.35,z],[x-.17,.558,z],'C',.14,.13,.012,T.rust,{caps:false});
      for(const level of clamps) {
        g.tube([x,level-.026,z],[x,level+.026,z],.146,12,0x81776b);
      }
    }
  }
  for(const y of clamps) {
    g.box(-.17,y,.016,.98,.085,.073,0x897d70,{skip:hi?'xX':'xXZ'});
    for(const [x,z] of pipes) {
      const start=z+.128;
      const channelFace=(x1,y1,x2,y2)=>braces.quad(
        [x+x1,y+y1,start],[x+x2,y+y2,start],[x+x2,y+y2,.04],[x+x1,y+y1,.04],T.galvDark);
      channelFace(-.03,-.0325,-.03,.0325);
      channelFace(-.03,.0325,.03,.0325);
      if(hi) channelFace(.03,-.0325,-.03,-.0325);
    }
  }
  const parts={paint:{geo:g,material:paint(ctx,detail)}};
  parts.braces={geo:braces,material:shared(ctx,'stack-flats-'+detail,()=>{
    const mat=paint(ctx,detail).clone();
    mat.side=ctx.THREE.DoubleSide;
    return mat;
  })};
  return finish(ctx,'twinflue',parts,{w:1.95,l:1.5,h:height});
}

// ---- Single-shaft stack ----
const STACK = {
  height:30.5, diameter:.55,                 // measured: top 30 to 31 m, shaft about 0.5 to 0.6 m
  plinth:.40, neck:.40,                      // concrete above ground; shaft mouth below the tip of the cap
  ladderGap:.24, ladderW:.40, cage:.36,      // clear of the shaft, between rails, hoop radius
  pale:0xd5d8d6, stain:0x8f6245, soot:0x4b4842, cap:0x3d413f,
};
const SIDES = {front:0,north:0,'-z':0, right:-Math.PI/2,east:-Math.PI/2,'+x':-Math.PI/2, back:Math.PI,south:Math.PI,'+z':Math.PI, left:Math.PI/2,west:Math.PI/2,'-x':Math.PI/2};
// Thin flat seen from both sides: two opposed faces along a-b, half width given as a vector.
function ribbon(g,a,b,half,color) {
  const q=[[a,-1],[b,-1],[b,1],[a,1]].map(([p,s])=>p.map((v,k)=>v+s*half[k]));
  g.quad(...q,color); g.quad(...q.reverse(),color);
}

/**
 * Slim pale steel stack: one round shaft with rust running down from the mouth, a dark conical cap on short stays and a caged ladder.
 * Options: height to the tip of the cap (30.5), diameter (0.55), capDiameter (1.8 x diameter), ladderSide: 'north'/'front' (-Z, default),
 * 'east'/'right' (+X), 'south'/'back', 'west'/'left', or an angle in radians about Y. A thin lightning rod rises 0.3 m above the cap.
 */
export function stack(ctx,detail,{height=STACK.height,diameter=STACK.diameter,capDiameter=diameter*1.8,ladderSide='north'}={}) {
  const hi=detail!=='low', g=new Geo(), S=STACK, R=diameter/2, C=capDiameter/2, n=hi?16:8;
  const turn=typeof ladderSide==='number'?ladderSide:SIDES[String(ladderSide).toLowerCase()];
  if(turn===undefined) throw new Error(`electrical kit: unknown ladderSide '${ladderSide}'`);
  const mouth=height-S.neck, foot=S.plinth, base=Math.max(1.9,diameter*3.6);
  // Rust starts at the mouth and dies out within about 4 m, longest on the ladder side (-Z). One faint run goes on below it.
  const random=rng(4107), run=Array.from({length:n},()=>random()**1.6);
  const shade3=(j,y)=>{
    const a=j%n*TAU/n, lee=Math.max(0,-Math.sin(a))**2, d=mouth-y, r=run[j%n];
    const rust=Math.min(.84,(.10+.72*r+.42*lee)*Math.exp(-((d/(.35+2.1*r+1.6*lee))**1.4))+.06*lee+.05*r+.12*Math.exp(-(y-foot)/.4));
    return mix(mix(S.pale,S.stain,rust),S.soot,.7*Math.exp(-d/.32));
  };
  const top=[5.2,3.9,2.9,2.1,1.4,.85,.4,0], body=mouth-5.2-foot, courses=hi?6:1;
  const levels=[...Array.from({length:courses},(_,i)=>foot+(i?.02:0)+body*i/courses),...(hi?top:[4.4,2.1,.9,0]).map(d=>mouth-d)];
  const first=g.p.length/3;
  levels.forEach((y,k)=>{
    for(let j=0;j<=n;j++) { const a=j*TAU/n; g.vert(R*Math.cos(a),y,R*Math.sin(a),Math.cos(a),0,Math.sin(a),shade3(j,y),j/n,y/1.6); }
    if(k) for(let j=0;j<n;j++) { const q=first+(k-1)*(n+1)+j; g.i.push(q,q+n+2,q+1,q,q+n+1,q+n+2); }
  });
  // Cap: shallow cone with a turned-down lip, dark below, held over the open mouth by flat stays.
  const lip=height-S.neck*.62;
  g.lathe([0,lip,0],[0,1,0],hi?[[0,.035],[C-.02,.035],[C-.02,0],[C,0],[C,.035],[0,height-lip]]:[[0,0],[C,0],[C,.03],[0,height-lip]],hi?16:8,S.cap,
    {hexes:hi?[0x2b2d2c,0x2b2d2c,S.cap,shade(S.cap,1.12),S.cap]:[0x2b2d2c,S.cap,S.cap]});
  if(hi) g.lathe([0,mouth,0],[0,1,0],[[R,0],[R-.02,0],[R-.02,-.30],[0,-.30]],n,0,{hexes:[0x59544c,0x35322e,0x262523]});
  else g.lathe([0,mouth,0],[0,1,0],[[R,0],[0,.004]],n,0x3a3733);
  for(let i=0;i<(hi?4:2);i++) {
    const a=TAU*(i+.5)/(hi?4:2), c=Math.cos(a), s=Math.sin(a), r=R+.004;
    ribbon(g,[c*r,mouth-.22,s*r],[c*r,lip+.05,s*r],[-s*.022,0,c*.022],0x55534d);
  }
  // Ladder with safety cage. It ends about 1.6 m below the cap, as on the site.
  const zl=-(R+S.ladderGap), end=mouth-1.25, start=foot+.05, rails=[-S.ladderW/2,S.ladderW/2], steel=0xa0a19b, dull=0x8b8b84;
  for(const x of rails) hi?g.steel([x,start,zl],[x,end,zl],'flat',0,.012,.05,steel):g.tube([x,start,zl],[x,end,zl],.032,3,dull);
  const pitch=Math.max(.30,(end-start)/99), bands=hi?Math.min(15,Math.max(2,Math.round((end-3)/1.75))):Math.min(9,Math.max(2,Math.round((end-3)/2.9)));
  if(hi) for(let y=start+.25;y<end-.02;y+=pitch) g.tube([rails[0],y,zl],[rails[1],y,zl],.011,3,dull,{roll:Math.PI});
  const zc=zl-S.cage*.72, arc=hi?6:3, a0=-.34, hoop=(i,y)=>{ const t=a0+(Math.PI-2*a0)*i/arc; return [S.cage*Math.cos(t),y,zc-S.cage*Math.sin(t)]; };
  for(let k=0;k<=bands;k++) {
    const y=2.95+(end-.06-2.95)*k/bands;
    const pts=[[rails[1],y,zl],...Array.from({length:arc+1},(_,i)=>hoop(i,y)),[rails[0],y,zl]];
    for(let i=hi?0:1;i<pts.length-(hi?1:2);i++) ribbon(g,pts[i],pts[i+1],[0,hi?.024:.034,0],dull);
  }
  for(const i of hi?[1,3,5]:[0,1.5,3]) {
    const p=hoop(i,0), q=hoop(i,0), e=hoop(i+.1,0), dx=e[0]-p[0], dz=e[2]-p[2], l=Math.hypot(dx,dz), w=hi?.018:.026;
    p[1]=2.93; q[1]=end; ribbon(g,p,q,[dx/l*w,0,dz/l*w],dull);
  }
  // Stand-off brackets from a band round the shaft.
  const stands=hi?Math.min(10,Math.max(2,Math.round((end-start)/2.9))):0;
  for(let k=0;k<=stands&&hi;k++) {
    const y=start+.45+(end-.25-start-.45)*k/stands;
    for(const x of rails) ribbon(g,[x*.8,y,-R*.80],[x,y,zl+.006],[0,.026,0],dull);
  }
  // Lightning rod on two brackets, rising past the edge of the cap.
  const zr=-(C+.10);
  g.tube([0,mouth-1.1,zr],[0,height+.30,zr],hi?.011:.016,3,0x77797a);
  for(const y of [mouth-.30,mouth-.98]) ribbon(g,[0,y,-R+.01],[0,y,zr-.02],[0,.022,0],0x6c6a66);
  if(hi) {
    for(let k=1;k<=4;k++) {                                         // bolted joints between the shaft sections
      const y=foot+(mouth-foot)*k/5;
      g.lathe([0,y-.03,0],[0,1,0],[[R,0],[R+.048,0],[R+.048,.06],[R,.06]],12,0,{hexes:[0x8a8983,0xb3b3ac,0xbdbdb6]});
    }
    g.bevelBox(0,foot/2-.02,0,base,foot+.04,base,.035,T.concrete,{skipBottom:true});
    g.lathe([0,foot,0],[0,1,0],[[R+.21,0],[R+.21,.028],[R,.028]],16,0,{hexes:[T.galvDark,0x97968e]});
    for(let i=0;i<8;i++) {
      const a=TAU*(i+.5)/8, c=Math.cos(a), s=Math.sin(a), at=(r,y)=>[c*r,y,s*r], tri=[at(R-.01,foot+.028),at(R+.17,foot+.028),at(R-.01,foot+.30)];
      g.tri(...tri,0xa09f97); g.tri(...tri.reverse(),0xa09f97);
      const b=a+TAU/16; g.tube([Math.cos(b)*(R+.135),foot+.028,Math.sin(b)*(R+.135)],[Math.cos(b)*(R+.135),foot+.075,Math.sin(b)*(R+.135)],.021,5,0x7d6c5f,{caps:'b'});
    }
    g.tube([0,foot+.95,R-.03],[0,foot+.95,R+.075],.17,12,0x9a9a93);  // cleaning hatch
    g.tube([0,foot+.95,R+.06],[0,foot+.95,R+.085],.205,12,0x8d8c85,{caps:'ab'});
  } else g.box(0,foot/2-.02,0,base,foot+.04,base,T.concrete,{skip:'y'});
  const out=new Geo();
  out.add(g,0,0,0,turn);
  return finish(ctx,'stack',{paint:{geo:out,material:paint(ctx,detail)}},{w:base,l:base,h:height+.30});
}
/** Name used by the site briefs for the stack beside the south extension: the single shaft, not the twin flues. */
export function chimney(ctx,detail,options={}) { return {...stack(ctx,detail,options),name:'chimney'}; }
