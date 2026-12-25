import {clamp01, lerp, smooth, makeRng, noiseTile, normalFromHeight, removeLowFrequencies, sizeFor, makeSurface} from './surfaces-core.js';
import {drawPaver, paverBlocks} from './surfaces-paver.js';

export const GROUND_ITEMS = ['paver','asphalt','redsoil','gravel','lawn','concreteapron'];
const specs = {
  paver: [1.8,[155,130,115],.91, [178,160,136],.35],
  asphalt: [1.6,[124,119,111],.91,null,0],
  redsoil: [3,[150,121,95],.97,null,0],
  gravel: [1.6,[146,138,125],.95,[163,149,127],.16],
  lawn: [1.6,[126,122,80],.98,null,0],
  concreteapron: [3,[176,168,153],.9,[154,141,121],.17]
};

const PAVER_NOTES = 'V runs along the drive, U across it (metres / tileMetres). Blocks 225 mm along V, 112.5 mm along U. '
  +'The red and grey bands step half a block per column and fall to the right when seen along +V; negate U to mirror them.';

const patches = {
  redsoil: [
    {color:[184,154,120], strength:.34, scale:[3.4,.9], threshold:[.25,.85], ragged:.9},
    {color:[124,97,76], strength:.30, scale:[5.7,1.3], threshold:[.30,.88], ragged:.8}
  ],
  lawn: [
    {color:[150,121,92], strength:.62, scale:[2.3,.7], threshold:[.52,.80], ragged:2.4},
    {color:[168,154,106], strength:.38, scale:[6.5,1.7], threshold:[.28,.84], ragged:1.2}
  ],
  asphalt: {color:[158,146,128], strength:.18, scale:[8.3,2.9], threshold:[.25,.85], ragged:.08}
};

function put(s,i,r,g,b,h,rough) {
  const k=i*4;
  s.color[k]=r+.5; s.color[k+1]=g+.5; s.color[k+2]=b+.5; s.color[k+3]=255;
  s.height[i]=h; s.rough[i]=255*clamp01(rough)+.5;
}

// Rasterise broken chips in deposition order. Three pairs of clipping planes
// cut irregular corners; the inclined face and chipped rim feed the height map.
function chips(s, count, minMM, maxMM, contrast, relief) {
  const {n,rng,tile}=s,mask=n-1, soil=s.item==='redsoil';
  const [,base,roughness]=specs[s.item];
  for(let j=0;j<count;j++) {
    const cx=rng()*n,cy=rng()*n;
    const centre=(cy|0)*n+(cx|0);
    if(soil && rng()>smooth(clamp01((s.noise[centre]-.35)*3.8))) continue;
    const rad=lerp(minMM,maxMM,rng())*.0005*n/tile;
    const thin=.5+.5*rng(),angle=rng()*Math.PI,cos=Math.cos(angle)/rad,sin=Math.sin(angle)/rad;
    const bevel=.65+rng()*.36, skew=(rng()-.5)*.46;
    const value=(rng()-.46)*contrast+(soil?4:0), warm=(rng()-.5)*16;
    const bed=soil?s.height[centre]:0;
    // Deposited fines pick up the colour of the surrounding crust.
    const localTone=soil?(s.color[centre*4]-base[0])*.48:0;
    const rise=relief*(.45+rng()*.65),incline=(rng()-.5)*.65;
    const facet=.48+.38*rng(), inverseBevel=1/bevel, inverseThin=1/thin;
    // The outer two clipping planes form a parallelogram. Its projected
    // bounds skip empty corners around elongated chips before testing faces.
    const xx=rad*rad*cos, yy=rad*rad*sin;
    const bx=Math.min(rad*1.46,Math.abs(xx)+Math.abs(skew*xx+thin*yy));
    const by=Math.min(rad*1.46,Math.abs(yy)+Math.abs(thin*xx-skew*yy));
    const left=Math.ceil(cx-bx),right=Math.floor(cx+bx),top=Math.floor(cy+by);
    for(let y=Math.ceil(cy-by);y<=top;y++) {
      const rowU=(y-cy)*sin,rowV=(y-cy)*cos,row=(y&mask)*n;
      for(let x=left;x<=right;x++) {
        const u=(x-cx)*cos+rowU,v=(rowV-(x-cx)*sin)*inverseThin;
        const inside=1-Math.max(Math.abs(u+skew*v),Math.abs(v),Math.abs(u*.66+v*.72)*inverseBevel,Math.abs(u*.82-v*facet));
        if(inside<=0) continue;
        const i=row+(x&mask),k=i*4, a=clamp01(inside*rad*1.7);
        const face=clamp01(inside*4), light=value+localTone+7*(face-.5)+4*u+(s.noise[i]-.5)*10;
        put(s,i,lerp(s.color[k],base[0]+light+warm*.65,a),lerp(s.color[k+1],base[1]+light,a),
          lerp(s.color[k+2],base[2]+light-warm*.7,a),lerp(s.height[i],bed+rise*(.3+.7*face+incline*u),a),
          roughness-.026*face+.018*u);
      }
    }
  }
}

// A tapered, slightly bent blade with a fine midrib. Wrapped pixel writes also
// handle straw on the soil surface and fragments crossing opposite tile edges.
function blade(s,cx,cy,length,width,angle,bend,rgb,rise) {
  const {n}=s, mask=n-1,dx=Math.cos(angle),dy=Math.sin(angle);
  const ex=cx+dx*length,ey=cy+dy*length,margin=width*.5+Math.abs(bend)+1;
  // Walk the major axis; each short span crosses the blade only once.
  const alongX=Math.abs(dx)>Math.abs(dy);
  const start=alongX?cx:cy, finish=alongX?ex:ey;
  const slope=alongX?dy/dx:dx/dy, radius=margin*1.42;
  for(let major=Math.ceil(Math.min(start,finish)-margin);major<=Math.max(start,finish)+margin;major++) {
    const mid=(alongX?cy:cx)+(major-start)*slope;
    for(let minor=Math.ceil(mid-radius);minor<=mid+radius;minor++) {
      const x=alongX?major:minor,y=alongX?minor:major;
      const t=((x-cx)*dx+(y-cy)*dy)/length;
      if(t<=0||t>=1) continue;
      const across=(-(x-cx)*dy+(y-cy)*dx)-bend*t*(1-t)*4;
      const edge=width*(1-.8*t)*.5-Math.abs(across);
      const a=clamp01(edge+.5)*clamp01(Math.min(t,1-t)*length);
      if(!a) continue;
      const i=(y&mask)*n+(x&mask),k=i*4;
      const shade=9*t+4*across/width-4;
      put(s,i,lerp(s.color[k],rgb[0]+shade,a),lerp(s.color[k+1],rgb[1]+shade,a),
        lerp(s.color[k+2],rgb[2]+shade,a),lerp(s.height[i],rise*(.65+t*.35),a),.98);
    }
  }
}
function lawn(s) {
  const {n,rng}=s, factor=n/512;
  const palette=[[91,103,54],[113,123,72],[148,138,88],[177,160,110],[106,93,63]];
  for(let i=0;i<n*n;i++) {
    const f=s.noise[i], v=(rng()-.5)*9+(f-.5)*17;
    put(s,i,125+v,119+v,80+v,.001*f,.98);
  }
  for(let j=0;j<10500;j++) {
    const x=rng()*n,y=rng()*n;
    const tone=rng();
    const rgb=palette[tone<.32?0:tone<.56?1:tone<.75?2:tone<.87?3:4];
    blade(s,x,y,(9.6+12.8*rng())*factor,(1.6+.32*rng())*factor,
      rng()*6.283,(rng()-.5)*.9*factor,rgb,.001+.002*rng());
  }
}

// Each cell exposes one grain of aggregate in the weathered binder. Vary the
// centre, aspect and chipped corners independently across the wrapped lattice.
function asphalt(s) {
  const {n,rng}=s, cells=144, pitch=n/cells, mask=n-1;
  for(let i=0;i<n*n;i++) {
    const v=(s.noise[i]-.5)*15+(rng()-.5)*8;
    put(s,i,120+v,115+v,108+v,.0006*s.noise[i],.93);
  }
  const tones=[[138,135,128],[146,137,124],[127,122,116],[108,106,101],[89,87,82]];
  for(let j=0;j<cells*cells;j++) {
    const cx=(j%cells+.02+.96*rng())*pitch,cy=((j/cells|0)+.02+.96*rng())*pitch;
    const r=(.0035+.0025*rng()+(j%91===0?.0015:0))*n/s.tile, aspect=.7+.3*rng();
    const angle=rng()*Math.PI, cs=Math.cos(angle)/r,sn=Math.sin(angle)/r;
    const roll=rng(), rgb=tones[roll<.34?0:roll<.54?1:roll<.84?2:roll<.982?3:4];
    const value=(rng()-.5)*8-1;
    for(let y=Math.ceil(cy-r-1);y<=cy+r+1;y++) for(let x=Math.ceil(cx-r-1);x<=cx+r+1;x++) {
      const u=(x-cx)*cs+(y-cy)*sn,v=((y-cy)*cs-(x-cx)*sn)/aspect;
      const edge=1-Math.max(Math.abs(u),Math.abs(v),.72*Math.abs(u+v),.81*Math.abs(u-v));
      const a=clamp01(.5+edge*r);
      if(!a) continue;
      const i=(y&mask)*n+(x&mask),k=i*4;
      put(s,i,lerp(s.color[k],rgb[0]+value,a),lerp(s.color[k+1],rgb[1]+value,a),
        lerp(s.color[k+2],rgb[2]+value,a),lerp(s.height[i],.00045+.00065*clamp01(edge*3),a),.91);
    }
  }
}

function mineral(s) {
  const {n,rng,item}=s, [,base,rough]=specs[item], soil=item==='redsoil';
  const crumbs=soil && noiseTile(n,{cells:96,octaves:2,seed:6734});
  for(let i=0;i<n*n;i++) {
    const m=s.noise[i]-.5,grain=rng()-.5;
    if(soil) {
      // Patch-sized colour lives in metre coordinates. Here the relief is
      // packed crumbs, shallow interrupted fissures and individual grains.
      const clod=smooth(clamp01((crumbs[i]-.36)*3.8));
      const crack=clamp01(1-Math.abs(m-.08)*48)*smooth(clamp01((crumbs[i]-.53)*7));
      const side=crumbs[i]-crumbs[(i&~(n-1))|((i-1)&(n-1))];
      const v=grain*26+(clod-.5)*19+side*25-14*crack;
      put(s,i,base[0]+v,base[1]+v,base[2]+v,
        m*.006+.0038*clod+grain*.0018-crack*.0018,rough+m*.038);
    } else {
      const value=m*24+grain*14-(n===512?23:11);
      put(s,i,base[0]+value,base[1]+value,base[2]+value,m*.0018+grain*.0007,rough+m*.035);
    }
  }
  if(soil) {
    chips(s,9600,4,12,32,.0018); chips(s,3600,9,20,37,.0025); chips(s,540,16,40,41,.0036);
    for(let k=0;k<64;k++) blade(s,rng()*n,rng()*n,(.003+.011*rng())*n,.002*n,rng()*6.28,.0005*n,[165,142,108],.002);
  } else {
    chips(s,n===512?18000:12500,8,21,49,.004); chips(s,5800,14,40,55,.006);
  }
}
function concrete(s) {
  const {n,rng}=s, lines=Array.from({length:n},()=>rng()-.5);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const i=y*n+x, f=s.noise[i]-.5;
    const phase=y+f*1.5+.42*Math.sin(2*Math.PI*x/n*5);
    const j=Math.floor(phase),line=lerp(lines[j&(n-1)],lines[(j+1)&(n-1)],phase-j);
    const d=Math.min(x+.5,y+.5,n-x-.5,n-y-.5)*3/n, px=3/n;
    const joint=clamp01((.004-d)/px+.5), dirt=clamp01(1-d/.021);
    const pore=rng()>.993?rng():0, grain=(rng()-.5)*4;
    const v=f*15+line*6-27*joint-6*dirt-14*pore+grain;
    put(s,i,176+v,168+v,153+v,f*.0015+line*.00065-.004*joint-.0009*pore,.90+line*.035+.04*dirt);
  }
}
// Match the irradiance of the averaged mip to the target sRGB swatch.
const linearByte = Float32Array.from({length:256},(_,i) =>
  i<=10 ? i/3294.6 : ((i/255+.055)/1.055)**2.4);
function correctMean(color,target) {
  let r=0,g=0,b=0;
  for(let k=0;k<color.length;k+=4) {
    r+=linearByte[color[k]]; g+=linearByte[color[k+1]]; b+=linearByte[color[k+2]];
  }
  const offsets=[r,g,b].map((sum,c)=>Math.round(target[c]-
    255*(1.055*(sum*4/color.length)**(1/2.4)-.055)));
  const [dr,dg,db]=offsets;
  if(!dr && !dg && !db) return;
  for(let k=0;k<color.length;k+=4) {
    color[k]+=dr; color[k+1]+=dg; color[k+2]+=db;
  }
}

export function buildGround(ctx,{item,detail='high'}) {
  if(!GROUND_ITEMS.includes(item)) throw new Error('Unknown ground surface: '+item);
  const [tile,,roughness,dustColor,dustStrength]=specs[item],n=sizeFor(ctx,detail);
  const seed=6411+177*GROUND_ITEMS.indexOf(item);
  const s={n,item,tile,rng:makeRng(seed),color:new Uint8Array(n*n*4),rough:new Uint8Array(n*n),
    height:new Float32Array(n*n),noise:noiseTile(n,{cells:item==='lawn'?72:26,octaves:3,seed:seed+12})};
  if(item==='paver') drawPaver(s);
  else if(item==='lawn') lawn(s);
  else if(item==='concreteapron') concrete(s);
  else if(item==='asphalt') asphalt(s);
  else mineral(s);
  if(item!=='paver' && item!=='concreteapron') {
    removeLowFrequencies(s.color,n,4,3);
    if(item==='redsoil') removeLowFrequencies(s.height,n,1,1);
  }
  if(item!=='concreteapron') correctMean(s.color,specs[item][1]);
  const surface=makeSurface(ctx,{name:item,tileMetres:tile,size:n,color:s.color,rough:s.rough,roughness,
    normal:normalFromHeight(s.height,n,tile/n),macro:{dustColor,dustStrength,patch:patches[item],
      shadeColor:item==='concreteapron'?[133,127,117]:null,shadeStrength:.21,
      blocks:item==='paver'?paverBlocks:null,detile:item!=='paver',
      patternFade:item==='paver'?{pixel:[.04,.11],distance:[14,42]}:null,
      brightness:item==='lawn'?.12:item==='redsoil'?.14:.085,roughness:.018}});
  return item==='paver' ? {...surface,laneAxis:'v',notes:PAVER_NOTES} : surface;
}
