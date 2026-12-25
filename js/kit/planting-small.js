// Small verge and reception plants, in metres. Atlas coordinates run from
// the attachment at v=0 to the growing tip at v=1, including in the pixel buffer.
export const ITEMS = ['palm', 'shrub', 'grassclump', 'pottedplant'];
const tau = Math.PI * 2;
const whiteUV = [.981, .75];
const cache = new WeakMap();
const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul = (a,k) => [a[0]*k,a[1]*k,a[2]*k];
const mix = (a,b,t) => add(a,mul(sub(b,a),t));
const unit = a => mul(a,1/(Math.hypot(...a)||1));
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const offset = (p,a,r,y=0) => add(p,[r*Math.cos(a),y,r*Math.sin(a)]);
const up = [0,1,0];
function random(seed) {
  let s = seed|0;
  return () => {
    s = (s + 0x6d2b79f5)|0;
    let z = Math.imul(s ^ s>>>15, s|1);
    z ^= z + Math.imul(z ^ z>>>7, z|61);
    return ((z ^ z>>>14)>>>0)/4294967296;
  };
}
const linear = Array.from({length:256},(_,i) => {
  const v=i/255;
  return v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4;
});
const rgb = (r,g,b) => [linear[r],linear[g],linear[b]];
const bark=rgb(119,100,72), straw=rgb(171,148,91), olive=rgb(111,117,57);
const tint = k => [k,k,k];
const tileUV = (tile,u,v) => [((tile%4)+.04+.92*u)/4,((tile>>2)+.04+.92*v)/2];

function paintAtlas(size) {
  const data=new Uint8Array(size*size*4), pixels=new Uint32Array(data.buffer);
  const pack=(c,a=255) => (a<<24)|(Math.min(255,c[2])<<16)|(Math.min(255,c[1])<<8)|Math.min(255,c[0]);
  const tileW=size/4, tileH=size/2;
  // Scan-convert convex polygons directly into bottom-first RGBA rows.
  function paintCell(tile,size,pixels,grassMip=0){
    const tileW=size/4,tileH=size/2;
    const x0=(tile%4)*tileW,y0=(tile>>2)*tileH;
    const r=random(5701+tile*437);
    const colour=tile<3||tile===6?[214,220,203]:tile===3?[70,88,62]:[255,255,255];
    const solid=tile===7, fill=pack(tile===5?[107,112,61]:colour,solid?255:0);
    for(let y=y0;y<y0+tileH;y++)pixels.fill(fill,y*size+x0,y*size+x0+tileW);
    if(solid){
      for(let y=0;y<tileH;y++)for(let x=0;x<tileW;x++)
        if(x<tileW*.04||x>=tileW*.96||y<tileH*.04||y>=tileH*.96)pixels[(y+y0)*size+x0+x]&=0xffffff;
    }
    let cellHalf=0;
    function polygon(points,col){
      const p=points.map(([x,y])=>{
        y=Math.max(0,Math.min(1,y));
        if(tile===6)x=(cellHalf+.03+.94*x)*.5;
        return [(.055+.89*Math.max(0,Math.min(1,x)))*tileW,(.055+.89*y)*tileH];
      });
      const yy=p.map(q=>q[1]);
      const first=Math.max(0,Math.ceil(Math.min(...yy)-.5)),last=Math.min(tileH,Math.ceil(Math.max(...yy)-.5));
      for(let y=first;y<last;y++){
        let left=Infinity,right=-Infinity;
        for(let i=0;i<p.length;i++){
          const a=p[i],b=p[(i+1)%p.length], scan=y+.5;
          if((a[1]>scan)===(b[1]>scan))continue;
          const x=a[0]+(b[0]-a[0])*(scan-a[1])/(b[1]-a[1]);
          left=Math.min(left,x);right=Math.max(right,x);
        }
        if(right>left)pixels.fill(col,(y+y0)*size+x0+Math.max(0,Math.ceil(left-.5)),
          (y+y0)*size+x0+Math.min(tileW,Math.ceil(right-.5)));
      }
    }
    function stroke(a,b,width,col){
      const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1;
      const nx=-dy/d*width,ny=dx/d*width;
      polygon([[a[0]+nx,a[1]+ny],[b[0]+nx,b[1]+ny],[b[0]-nx,b[1]-ny],[a[0]-nx,a[1]-ny]],col);
    }
    function leaf(a,b,w,shade){
      const dx=b[0]-a[0],dy=b[1]-a[1];
      const mid=[a[0]+dx*.51,a[1]+dy*.51+.014],n=unit([-dy,dx,0]);
      const c=mul(colour,shade);
      for(const side of [-1,1]){
        const width=side*w*(side===1?.85:1);
        polygon([a,[a[0]+dx*.32+n[0]*width,a[1]+dy*.32+n[1]*width],
          [a[0]+dx*.67+n[0]*width*.84,a[1]+dy*.67+n[1]*width*.84],b,mid],
          pack(mul(c,side===1?1.13:.86)));
      }
      stroke(a,mid,w*.09,pack(mul(c,1.28)));
    }
    if(solid){
      // Keep the neutral swatch at the right. The remaining space carries
      // one folded oval leaf for the two-triangle distant entrance foliage.
      for(let y=0;y<tileH;y++)for(let x=0;x<tileW*.77;x++)
        pixels[(y+y0)*size+x0+x]&=0xffffff;
      const mid=[.365,.54];
      for(const sign of [-1,1]){
        const edge=[[.365,.012],[.365+sign*.087,.17],[.365+sign*.215,.36],
          [.365+sign*.285,.51],[.365+sign*.202,.68],[.365+sign*.085,.86],[.365,.99]];
        polygon([...edge,mid],pack(sign===1?[232,232,230]:[246,246,243]));
      }
      for(let y=y0+Math.ceil(tileH*.06);y<y0+tileH*.94;y++){
        const left=x0+Math.ceil(tileW*.78),right=x0+Math.floor(tileW*.891);
        for(let x=left;x<=right;x++){
          const distance=Math.abs((x-x0)/tileW-.835);
          const value=Math.round(240+15*Math.max(0,1-distance/.012));
          pixels[y*size+x]=pack([value,value,value]);
        }
      }
      stroke([.365,.04],[.365,.86],.004,pack([255,255,244]));
      return;
    }
    if(tile<3||tile===6){
      // Each fork has its own direction and internode spacing. The open
      // sprays share a neutral pigment so all three can grow on each shrub.
      const dense=tile===6;
      const forks=dense?7:4;
      for(cellHalf=0;cellHalf<(dense?2:1);cellHalf++){
        for(let j=0;j<forks;j++){
          const base=[.45+.10*r(),dense?.06+.32*r():.02+.13*r()];
          const sign=(j%2)*2-1;
          const tip=[.5+sign*(j<2?.08+.08*r():.28+.12*r()),j<2?.78+.13*r():.48+.29*r()];
          stroke([.5,.008],base,.009,pack([181,170,134]));
          stroke(base,tip,.008,pack([171,174,130]));
          const leaves=dense?6:tile===2?3+(j%2):4+(j%2);
          for(let k=0;k<leaves;k++){
            const f=(k+.15+.4*r())/leaves;
            const a=[base[0]+(tip[0]-base[0])*f,base[1]+(tip[1]-base[1])*f];
            const side=k%2?sign:-sign,dx=side*(.09+.12*r()),dy=.07+.13*r();
            leaf(a,[a[0]+dx,a[1]+dy],(dense?.060:.037)+.034*r(),.77+.31*r());
          }
        }
        if(tile===2){
          stroke([.50,.015],[.50,.81],.008,pack([172,175,137]));
          leaf([.50,.81],[.56,.99],.049,1.03);
        }
        if(cellHalf===1){
          const joint=[.52,.77];
          stroke([.53,.55],joint,.010,pack([175,174,138]));
          for(const [x,y] of [[.40,.83],[.55,.88],[.65,.80]]){
            polygon([joint,[(joint[0]+x)*.5-.026,(joint[1]+y)*.5+.02],[x,y],
              [(joint[0]+x)*.5+.018,(joint[1]+y)*.5-.015]],pack([255,141,254]));
          }
        }
      }
      return;
    }
    if(tile===5){
      // At the first two mips several fine blades merge into one resolved
      // blade. Carry its full width into the last texel of the point.
      const blades=44,group=grassMip?Math.max(1,Math.round(80/tileW)):1;
      for(let j=0;j<blades;j++){
        const x=.40+.20*r(),spread=(r()-.5)*.90,h=.42+.55*r()-.32*Math.abs(spread);
        const dry=r()<.42,w=.018+.016*r();
        if(j%group)continue;
        let prev;
        for(const t of [0,.2,.4,.6,.8,1-1/(tileH*h),1]){
          const cx=x+spread*t**1.32,y=h*(1.25*t-.25*t*t);
          const width=t===1?0:Math.max(w*(1-.22*t),grassMip?1.16/(tileW*.89):0);
          const row=[[cx-width,y],[cx+width,y]];
          if(prev)polygon([...prev,row[1],row[0]],pack(mix(dry?[126,111,67]:[78,87,45],
            dry?[172,150,97]:[138,137,78],t)));
          prev=row;
        }
      }
      return;
    }
    const pine=tile===3,count=pine?11:21;
    const axis=t=>[.5+.014*Math.sin(t*5)*Math.sin(Math.PI*t),t];
    const ink=pack(pine?[82,94,67]:[197,197,167]);
    for(let j=0;j<count;j++){
      stroke(axis(j/count),axis((j+1)/count),.005+.014*(1-j/count),ink);
      for(const sign of [-1,1]){
        const t=.007+.91*(j+.28+.2*sign)/count,a=axis(t);
        const width=pine?.49-.04*t:(.19+.27*Math.sin(Math.PI*t))*(1-t**5);
        const sweep=Math.min((1-t)*.83,pine?.135:.19+.09*Math.sin(Math.PI*t));
        const end=[a[0]+sign*width,a[1]+sweep];
        const mid=[a[0]+sign*width*.52,a[1]+sweep*.44];
        const w=(pine?.093:.026)*(.88+.18*r())*(1-(pine?.10:.35)*t);
        polygon([[a[0],a[1]-.008],[mid[0],mid[1]-w*.63],end,
          [mid[0],mid[1]+w],[a[0],a[1]+w*.54]],pack(mul(colour,.85+.15*r())));
      }
    }
    polygon([[.476,.90],[.50,1],[.526,.92],[.50,.84]],ink);
  }
  for(let tile=0;tile<8;tile++)paintCell(tile,size,pixels);
  // Carry neighbouring ink under the cutout boundary before bilinear sampling.
  for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
    const i=y*size+x;
    if(pixels[i]>>>24)continue;
    let p=pixels[i-1];
    if(!(p>>>24))p=pixels[i+1];
    if(!(p>>>24))p=pixels[i-size];
    if(!(p>>>24))p=pixels[i+size];
    if(p>>>24)pixels[i]=p&0xffffff;
  }
  const levels=[{data,width:size,height:size}];
  const coverage=new Float64Array(8);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    if(data[(y*size+x)*4+3]>=115)coverage[(y>=tileH?4:0)+Math.floor(x/tileW)]++;
  }
  for(let i=0;i<8;i++)coverage[i]/=tileW*tileH;
  const meanCoverage=coverage.reduce((a,b)=>a+b)/8;
  for(let w=size/2;w>=1;w/=2){
    const src=levels.at(-1).data,dst=new Uint8Array(w*w*4);
    const cw=w/4,ch=w/2;
    for(let y=0;y<w;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4,a=(y*w*4+x*2)*4,b=a+4,c=a+w*8,d=c+4;
      const sum=src[a+3]+src[b+3]+src[c+3]+src[d+3];
      for(let k=0;k<3;k++)dst[i+k]=sum ?
        (src[a+k]*src[a+3]+src[b+k]*src[b+3]+src[c+k]*src[c+3]+src[d+k]*src[d+3])/sum : src[a+k];
      const border=cw>=8&&(x%cw===0||x%cw===cw-1||y%ch===0||y%ch===ch-1);
      dst[i+3]=border?0:Math.round(sum/4);
    }
    if(w===size/2||w===size/4){
      // Keep the filtered edge and colour of the same blades at the finer
      // level. The consolidated tufts supply the opaque centre at this level.
      const fine=dst.slice((ch*w)*4);
      paintCell(5,w,new Uint32Array(dst.buffer),1);
      for(let y=0;y<ch;y++)for(let x=cw;x<2*cw;x++){
        const j=(y*w+x)*4,i=j+ch*w*4,ink=dst[i+3],old=fine[j+3];
        if(!ink)for(let k=0;k<3;k++)dst[i+k]=fine[j+k];
        dst[i+3]=Math.round(.58*ink+.42*old);
      }
    }
    // Preserve each species' ink coverage independently until atlas cells merge.
    const cells=w>=4?8:1;
    for(let tile=0;tile<cells;tile++){
      const width=cells===1?w:cw,height=cells===1?w:ch;
      const x0=(tile%4)*width,y0=(tile>>2)*height,hist=new Uint32Array(256);
      for(let y=y0;y<y0+height;y++)for(let x=x0;x<x0+width;x++)hist[dst[(y*w+x)*4+3]]++;
      const target=Math.round(width*height*(cells===1?meanCoverage:coverage[tile]));
      let threshold=255,above=0;
      while(threshold>1 && above+hist[threshold]<target)above+=hist[threshold--];
      const keep=target-above,ties=hist[threshold],scale=115/threshold;
      let error=0;
      for(let y=y0;y<y0+height;y++)for(let x=x0;x<x0+width;x++){
        const i=(y*w+x)*4+3,a=dst[i];
        if(a===threshold){
          error+=keep;
          dst[i]=error>=ties?(a===255?255:115):114;
          if(error>=ties)error-=ties;
        }else if(a!==255)dst[i]=Math.min(255,Math.floor(a*scale));
      }
    }
    levels.push({data:dst,width:w,height:w});
  }
  return levels;
}

function materials(T,size){
  if(!cache.has(T))cache.set(T,new Map());
  const sizes=cache.get(T);
  if(sizes.has(size))return sizes.get(size);
  const levels=paintAtlas(size),map=new T.DataTexture(levels[0].data,size,size);
  map.mipmaps=levels;map.generateMipmaps=false;map.colorSpace=T.SRGBColorSpace;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.anisotropy=4;map.needsUpdate=true;
  const opts={map,vertexColors:true,side:T.DoubleSide,alphaTest:.45};
  const leaves=new T.MeshStandardMaterial({...opts,roughness:.89});
  // Standard, not Lambert: only the standard material receives scene.environment,
  // so a Lambert LOD goes dark at the swap under the app's sky light.
  const low=new T.MeshStandardMaterial({...opts,roughness:.89});
  for(const m of [leaves,low]){
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
        'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
        .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * 0.12;');
    };
    m.customProgramCacheKey=()=>'planting-small-rounded-v2';
  }
  const wood=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,side:T.DoubleSide});
  wood.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * 0.12;');
  };
  wood.customProgramCacheKey=()=>'planting-small-wood-v2';
  const result={leaves,low,wood};
  sizes.set(size,result);return result;
}

class Surface {
  constructor(){this.p=[];this.n=[];this.c=[];this.uv=[];this.indices=[];}
  vertex(p,n,c,uv=whiteUV){
    const i=this.p.length/3;
    this.p.push(...p);this.n.push(...unit(n));this.c.push(...c);this.uv.push(...uv);return i;
  }
  tri(a,b,c){this.indices.push(a,b,c);}
  quad(a,b,c,d){this.indices.push(a,b,d,b,c,d);}
  finish(T){
    const geo=new T.BufferGeometry();
    for(const [name,array,n] of [['position',this.p,3],['normal',this.n,3],['color',this.c,3],['uv',this.uv,2]])
      geo.setAttribute(name,new T.Float32BufferAttribute(array,n));
    geo.setIndex(this.indices);geo.computeBoundingBox();geo.computeBoundingSphere();return geo;
  }
}

// Carry one reference direction along the entire branch to avoid ring twists.
function tube(g,points,radii,sides,colors,cap=false){
  const axis=unit(sub(points.at(-1),points[0])),ref=Math.abs(axis[0])<.8?[1,0,0]:up;
  let previous=[];
  for(let j=0;j<points.length;j++){
    const dir=unit(sub(points[Math.min(j+1,points.length-1)],points[Math.max(0,j-1)]));
    const horizontalRoot=j===0 && points[0][1]===-.05;
    if(horizontalRoot){dir[0]=0;dir[1]=1;dir[2]=0;}
    const u=unit(cross(dir,ref)),v=cross(dir,u), ring=[];
    for(let i=0;i<sides;i++){
      const a=tau*i/sides,n=add(mul(u,Math.cos(a)),mul(v,Math.sin(a)));
      ring.push(g.vertex(add(points[j],mul(n,radii[j])),n,colors[j]));
    }
    if(j)for(let i=0;i<sides;i++){
      const k=(i+1)%sides;g.quad(previous[i],previous[k],ring[k],ring[i]);
    }
    previous=ring;
  }
  if(cap){
    const c=g.vertex(points.at(-1),axis,colors.at(-1));
    for(let i=0;i<sides;i++)g.tri(previous[i],previous[(i+1)%sides],c);
  }
}
function canopyNormal(p,centre,plane=up){
  return add(add(mul(unit(sub(p,centre)),.70),mul(up,.25)),mul(plane,.08));
}
// Two strips follow the bend at high detail. The distant card bends
// along a diagonal and retains the lateral branch tips at all four corners.
function spray(g,root,tip,width,az,roll,tile,centre,light,low,flower=false){
  const dir=unit(sub(tip,root)),crosswise=[-Math.sin(az),0,Math.cos(az)];
  const face=unit(cross(crosswise,dir));
  const side=add(mul(crosswise,Math.cos(roll)),mul(face,Math.sin(roll)));
  const bow=width*(.25+.09*Math.sin(roll));
  let prev;
  for(const t of (low?[0,1]:[0,.54,1])){
    const mid=add(mix(root,tip,t),mul(face,bow*Math.sin(Math.PI*t)));
    const row=[-1,1].map(s=>{
      const p=add(add(mid,mul(side,s*width)),mul(face,s*t*width*.25));
      return g.vertex(p,canopyNormal(p,centre),mul(light,.72+.35*t),tileUV(tile,tile===6?((flower?1:0)+.03+.94*(s+1)/2)*.5:(s+1)/2,t));
    });
    if(prev)g.quad(prev[0],prev[1],row[1],row[0]);
    prev=row;
  }
}

function palm({wood,leaf,low,r,seed}){
  const h=1.79+.16*r(), lean=(r()-.5)*.10,theta=tau*r();
  const at=y=>[lean*Math.max(0,y)/h,y,.025*Math.sin(y/h*Math.PI)];
  const ys=[-.05,.05],rs=[.051,.052],cs=[rgb(84,76,61),rgb(118,109,88)];
  if(!low)for(let i=1;i<=12;i++){
    const y=(h-.28)*i/13;
    ys.push(y,y+.009);rs.push(.0405+.003*(1-i/13),.039);cs.push(rgb(139,130,106),rgb(119,112,90));
  }
  if(low){ys.push(h-.28);rs.push(.040);cs.push(rgb(132,123,101));}
  ys.push(h-.24,h-.12,h+.07);rs.push(.039,.047,.032);
  cs.push(rgb(121,120,83),rgb(113,132,64),rgb(135,145,75));
  tube(wood,ys.map(at),rs,low?5:9,cs);
  for(let j=0;j<12;j++){
    r=random(Math.imul(seed,8329)+j*3881);
    const age=j/11, az=theta+j*2.4+(r()-.5)*.36, twist=(r()-.5)*.53;
    const length=1.28+.18*r(), base=at(h+.035-.14*age);
    const angle=1.42-1.17*age+(r()-.5)*.15, bend=.54+1.10*age;
    // Integrate a rotating tangent so the midrib length stays physical.
    const path=t=>offset(base,az+twist*t,
      length*(Math.sin(angle)-Math.sin(angle-bend*t))/bend,
      length*(Math.cos(angle-bend*t)-Math.cos(angle))/bend);
    const dry=j===11, col=dry?rgb(142,112,68):mix(rgb(145,151,66),rgb(102,106,45),age);
    const steps=low?4:8;
    const points=Array.from({length:steps+1},(_,k)=>path(k/steps));
    if(low){
      let prev;
      for(let k=0;k<=steps;k++){
        const t=k/steps,p=points[k],w=.159+.050*Math.sin(Math.PI*t);
        const tangent=unit(sub(path(t+.001),p)),side=unit(cross(tangent,up)),normal=unit(cross(side,tangent));
        const ring=[-1,0,1].map(s=>{
          const v=add(add(p,mul(side,w*s)),mul(normal,-Math.abs(s)*w*.55));
          return leaf.vertex(v,canopyNormal(v,base),[col[0]*.92,col[1]*.91,col[2]*.97],tileUV(4,(s+1)/2,.02+.96*t));
        });
        if(k)for(let i=0;i<2;i++)leaf.quad(prev[i],prev[i+1],ring[i+1],ring[i]);
        prev=ring;
      }
      continue;
    }
    tube(wood,points,points.map((_,k)=>.010*(1-k/steps)+.0014),4,points.map(()=>mul(col,.90)));
    const pairs=23+Math.floor(2*r());
    for(let i=0;i<pairs;i++)for(const sign of [-1,1]){
      if(r()<.028)continue;
      const t=.067+.90*(i+.48+sign*.16)/pairs,p=path(t);
      const span=.15+(.14+.04*r())*Math.sin(Math.PI*t)**1.5;
      const tangent=unit(sub(path(t+.003),p)), lateral=unit(cross(tangent,up));
      const above=unit(cross(lateral,tangent)),sweep=(45+10*r())*Math.PI/180;
      const bank=.44+.20*r(),across=add(mul(lateral,sign*Math.cos(bank)),mul(above,-Math.sin(bank)));
      const blade=add(mul(tangent,Math.cos(sweep)),mul(across,Math.sin(sweep)));
      const mid=add(p,mul(blade,span*.44)),tip=add(add(p,mul(blade,span)),mul(up,-span*.10));
      const bladeWidth=add(mul(tangent,-Math.sin(sweep)),mul(across,Math.cos(sweep)));
      const width=.015+.0025*r(),edge=mul(unit(add(bladeWidth,mul(above,.48))),width),n=canopyNormal(mid,base);
      const colour=mul(col,.71+.42*r());
      const root=leaf.vertex(p,n,mul(colour,.59)),end=leaf.vertex(tip,n,colour);
      const l=leaf.vertex(add(mid,edge),n,mul(colour,1.10)),rr=leaf.vertex(sub(mid,edge),n,mul(colour,.85));
      leaf.tri(root,l,rr);leaf.tri(l,end,rr);
    }
  }
}

function shrub({wood,leaf,r,low,variant,seed}){
  const phase=tau*r(),scale=.92+.14*r();
  const pigment=[rgb(101,115,66),rgb(158,158,91),rgb(110,123,78)][variant];
  const bract=rgb(132,79,98);
  for(let i=0;i<7;i++){
    const rng=random(seed*4373+i*8647);
    const az=phase+i*2.40+(rng()-.5)*.46,core=i===0||i===4;
    const height=(core?.83+.14*rng():.63+.19*rng())*scale;
    const foot=offset([0,-.05,0],az,.032+.046*rng());
    const crown=offset(foot,az,(core?.065:.22+.09*rng())*scale,height);
    if(!low)tube(wood,[foot,crown],[.011,.002],3,[bark,bark]);
    for(let j=0;j<6;j++){
      const t=.16+.146*j,root=mix(foot,crown,t),dir=az+(j%2?1:-1)*(.48+.96*rng());
      const shoot=j===4&&i%3===0;
      const len=(core?.105:.15)+.10*Math.sin(t*Math.PI)+.045*rng()+(shoot?.055:0);
      const end=offset(root,dir,len,.08+.09*rng());
      const centre=mix(foot,crown,t*.79),flower=variant===2&&(j===5||j===3&&i%3===0);
      if(!low){
        const side=offset(root,dir+1.57,.006);
        wood.tri(wood.vertex(side,up,bark),wood.vertex(offset(root,dir-1.57,.006),up,bark),wood.vertex(end,up,bark));
      }
      const count=4+(j%2);
      for(let k=0;k<count;k++){
        const a=dir+(core&&k>=2?Math.PI:0)+(k===0?0:(k%2?1:-1)*(.5+.98*rng()));
        const start=mix(root,end,k===0?.86:.27+.55*rng());
        const angle=.12+.96*rng(),length=.20+.10*rng(),roll=(rng()-.5)*1.62;
        const tip=offset(start,a,length*Math.cos(angle),length*Math.sin(angle));
        const choice=Math.floor(rng()*3),tile=(flower||shoot)&&k===0?2:choice,w=.074+.039*rng(),light=mul(pigment,.80+.19*t+.12*rng());
        if(low){
          if(k>0)continue;
          const jitter=(roll/1.62)*Math.PI/3;
          const cap=j>=4||core;
          // Two boughs in three fan up and outward like the leafy shoots of
          // the near mesh; the rest close the crown over the stems.
          const fan=!core && (i+j)%3!==0;
          const bottom=offset(mix(root,end,core?.23:.87),dir,fan?(cap?.02:-.03):(cap?.19:.105),-.055);
          const tilt=(cap?.99:.57)+jitter*.73;
          const top=offset(bottom,dir,(fan?.62:-1)*.325*Math.sin(tilt),.325*Math.cos(tilt*(fan?.62:1)));
          spray(leaf,bottom,top,.150,dir+jitter,roll*.63,6,centre,light,true,flower);
        }else{
          spray(leaf,start,tip,w,a,roll,tile,centre,light,false);
        }
        if(flower&&k===0&&!low){
          // Centre of the terminal leaf at v=.81 on the bent second strip.
          const face=unit(cross([-Math.sin(a),0,Math.cos(a)],unit(sub(tip,start))));
          const base=add(mix(start,tip,.81),mul(face,w*(.25+.09*Math.sin(roll))*Math.sin(Math.PI*.54)*(.19/.46)));
          for(let b=0;b<3;b++){
            const yaw=a+b*tau/3,m=offset(base,yaw,.014,.008),n=canopyNormal(m,centre);
            leaf.tri(leaf.vertex(base,n,bract),leaf.vertex(offset(m,yaw+1.57,.012),n,bract),
              leaf.vertex(offset(base,yaw,.027,.016),n,mul(bract,1.13)));
          }
        }
      }
    }
  }
  if(low)for(let j=0;j<3;j++){
    const a=phase+j*2.4,base=offset([0,-.05,0],a,.035);
    const side=a+Math.PI/2,tip=offset(base,a,.105,.29);
    const left=leaf.vertex(offset(base,side,-.009),up,bark),right=leaf.vertex(offset(base,side,.009),up,bark);
    const crown=leaf.vertex(tip,up,bark),back=leaf.vertex(offset(base,a,-.012),up,bark);
    leaf.tri(left,right,crown);leaf.tri(right,back,crown);
  }
}

function grass({wood,leaf,r,low}){
  const phase=r()*tau,scale=.91+.067*r(),oliveBase=rgb(78,87,45);
  const centres=Array.from({length:8},(_,k)=>offset([0,-.05,0],phase+k*2.4,.128*Math.sqrt(k/7)*scale));
  if(low){
    for(let j=0;j<14;j++){
      const k=j%8,a=phase+k*2.4+(j>=8?1.5:0)+(r()-.5)*1.2;
      const edge=k/7,p=mul(centres[k],.84),h=(.296+.094*r()-.095*edge)*scale;
      p[1]=-.05;
      const reach=(.035+.125*edge+.040*r())*scale,w=.0435+.014*r();
      const droop=.58+.30*edge+(j>=8?.10:0);
      let prev;
      for(let i=0;i<=3;i++){
        const t=i/3,q=offset(p,a,reach*t**1.55,.05*t+h*(1.63*t-droop*t*t));
        const row=[-1,1].map(s=>{
          const fan=.25+.75*t;
          const v=offset(q,a+1.57,s*w*fan);
          return leaf.vertex(v,canopyNormal(v,p),mul([.645,.73,.588],.87+.13*t),tileUV(5,.5+s*fan*.5,t));
        });
        if(prev)leaf.quad(prev[0],prev[1],row[1],row[0]);
        prev=row;
      }
    }
    return;
  }
  for(let k=0;k<8;k++)for(let j=0;j<25;j++){
    const edge=k/7,az=phase+k*2.4,a=az+(r()-.5)*(tau-1.85*edge);
    const p=offset(centres[k],r()*tau,.018*r()),outer=j%2===0;
    const short=edge>.4&&j%6===0, reach=(.027+.185*r()+.069*edge)*scale*(outer?1:.60);
    const h=(.21+.21*r())*scale*(short?.49:1-.17*edge);
    const curve=outer?.84+.54*r():.62+.17*r(),yaw=(r()-.5)*.41,side=a+1.57+(r()-.5)*1.3;
    const dry=r()<.40,w=(.0022+.0039*r())*(dry?.70:1);
    const base=mul(dry?rgb(126,111,67):oliveBase,.73+.21*r()),end=mul(dry?straw:olive,.88+.26*r());
    const steps=outer?3:2;let prev;
    for(let i=0;i<=steps;i++){
      const t=i/steps,q=offset(p,a+yaw*t,reach*t**1.52,.05*t+h*(1.63*t-curve*t*t));
      const n=canopyNormal(add(q,[0,.03,0]),centres[k]),col=mix(base,end,t);
      if(i===steps){leaf.tri(prev[0],prev[1],leaf.vertex(q,n,col));break;}
      const row=[-1,1].map(s=>leaf.vertex(offset(q,side,s*w*(1-t*.82)),n,col));
      if(prev)leaf.quad(prev[0],prev[1],row[1],row[0]);
      prev=row;
    }
  }
  for(let i=0;i<2;i++){
    const a=phase+i*2.4,p=centres[i+2],end=offset(p,a,.11+.06*r(),.50*scale);
    tube(wood,[p,end],[.0016,.0007],3,[olive,straw]);
    for(let j=0;j<7;j++){
      const q=mix(p,end,.83+.023*j),b=a+j*2.4,m=offset(q,b,.009,.008);
      const n=canopyNormal(q,p);
      leaf.tri(leaf.vertex(q,n,straw),leaf.vertex(offset(m,b+1.57,.0024),n,straw),
        leaf.vertex(offset(q,b,.016,.024),n,straw));
    }
  }
}

function nurseryPot(g,low){
  // Profile includes the return on the rolled lip and the recessed soil.
  const profile=low?[[.131,0],[.18,.34],[.164,.322]]:
    [[.124,0],[.133,.012],[.142,.083],[.171,.304],[.178,.309],[.181,.328],[.177,.339],[.164,.340],[.161,.315]];
  const shades=low?[76,68,56]:[80,82,72,65,69,74,79,66,56];
  const sides=low?5:12, soil=rgb(78,63,47);
  let prev=[];
  for(let j=0;j<profile.length;j++){
    const [radius,y]=profile[j],ring=[];
    for(let i=0;i<sides;i++){
      const a=tau*i/sides,c=shades[j],dust=(j<3?1+.09*Math.sin(a*3):1);
      const n=j===profile.length-2&&!low?up:[Math.cos(a),.07,Math.sin(a)];
      ring.push(g.vertex(offset([0,y,0],a,radius),n,mul(rgb(c,c,c-1),dust)));
    }
    if(j)for(let i=0;i<sides;i++){const k=(i+1)%sides;g.quad(prev[k],prev[i],ring[i],ring[k]);}
    prev=ring;
  }
  const [radius,y]=profile.at(-1),center=g.vertex([0,y-.009,0],up,mul(soil,.8));
  const edge=prev.map((_,i)=>g.vertex(offset([0,y,0],tau*i/sides,radius),up,mul(soil,.82+.14*Math.sin(i*2.8))));
  if(low){
    for(let i=1;i<sides-1;i++)g.tri(edge[0],edge[i+1],edge[i]);
  }else for(let i=0;i<sides;i++)g.tri(center,edge[(i+1)%sides],edge[i]);
}

// A broad, folded lamina with changing width and a pendent drip tip.
function broadLeaf(g,p,a,len,width,rise,droop,col,low){
  const side=a+Math.PI/2;
  const point=t=>offset(p,a+.085*t,len*t,rise*t+len*.19*Math.sin(Math.PI*t)-droop*t*t);
  // A shared normal at each rib vertex smooths the two sides of the fold.
  const normal=(t,s)=>unit([Math.cos(a)*(.25+t*.63)-Math.sin(a)*s*.30,
    .91+rise/len*.24,Math.sin(a)*(.25+t*.63)+Math.cos(a)*s*.30]);
  if(low){
    const uv=(u,v)=>tileUV(7,.365+.36*u,v),mid=point(.49);
    const start=g.vertex(p,normal(0,0),mul(col,.96),uv(0,0));
    const tip=g.vertex(point(1),normal(1,0),mul(col,1.11),uv(0,1));
    const edges=[-1,1].map(s=>g.vertex(offset(mid,side,s*width*1.20,-width*.31),
      normal(.49,s),mul(col,1.17),uv(s,.51)));
    g.tri(start,edges[0],tip);g.tri(start,tip,edges[1]);return;
  }
  const root=g.vertex(p,normal(0,0),mul(col,.73),[(3+.835)/4,.53]);
  const end=g.vertex(point(1),normal(1,0),mul(col,.94),[(3+.835)/4,.96]);
  let prev;
  for(const t of [.17,.38,.60,.81]){
    const mid=point(t),w=width*Math.sin(Math.PI*t)**.90*(1.12-.25*t);
    const row=[-1,0,1].map(s=>{
      const v=offset(mid,side,s*w,-Math.abs(s)*w*(s===1?.46:.32));
      return g.vertex(v,normal(t,s),mul(col,s===0?1.36:s===1?.90:1.01),
        [(3+.835+s*.048)/4,.53+.43*t]);
    });
    if(prev)for(let k=0;k<2;k++)g.quad(prev[k],prev[k+1],row[k+1],row[k]);
    else {g.tri(root,row[0],row[1]);g.tri(root,row[1],row[2]);}
    prev=row;
  }
  g.tri(prev[0],end,prev[1]);g.tri(prev[1],end,prev[2]);
}

function pineBranch(g,p,a,length,roll,col,low){
  const centre=t=>offset(p,a+.07*t,length*t,length*((.16+roll*.38)*t-.16*Math.sin(Math.PI*t)));
  if(low){
    const side=a+Math.PI/2,w=.067;
    const row=(t,half)=>[-1,1].map(s=>{
      const q=offset(centre(t),side,s*half,half*(.28+s*(roll+.26*t)));
      return g.vertex(q,canopyNormal(q,p,up),col,tileUV(3,(s+1)/2,t));
    });
    const base=row(0,w),tip=row(1,w*.38);
    g.quad(base[0],base[1],tip[1],tip[0]);return;
  }
  const green=mul(rgb(70,88,62),col[0]),side=a+Math.PI/2;
  const vertex=(q,k)=>g.vertex(q,canopyNormal(q,p,up),mul(green,k));
  const ridge=[0,.50].map(t=>[-1,1].map(s=>vertex(offset(centre(t),side,s*(.0035-.0028*t)),.85+t*.21)));
  g.quad(ridge[0][0],ridge[0][1],ridge[1][1],ridge[1][0]);
  g.tri(ridge[1][0],ridge[1][1],vertex(centre(1),1.08));
  for(let j=0;j<9;j++)for(const sign of [-1,1]){
    const t=(j+.48+sign*.14)/9,q=centre(t),span=.089-.029*t;
    const mid=q,tip=offset(offset(q,side,sign*span*.76),a,span*.60,span*(.21+sign*roll));
    g.tri(vertex(offset(mid,a,-.008-length*.029,-.003),.89),vertex(offset(mid,a,.008+length*.029,.004),1.02),vertex(tip,1.12));
  }
}

function entrance({wood,leaf,low,r,variant,seed}){
  nurseryPot(wood,low);
  const pine=variant===1,h=(pine?1.72:1.55)*(.945+.10*r()),phase=tau*r(),lean=(r()-.5)*.09;
  const axis=t=>[lean*t+.015*Math.sin(7*t)*t,.308+(h-.308)*t,.023*Math.sin(5*t+phase)*t];
  const trunk=Array.from({length:low?2:7},(_,i)=>axis(i/(low?1:6)));
  tube(wood,trunk,trunk.map((_,i)=>.014-.012*i/(trunk.length-1)),low?3:5,trunk.map(()=>rgb(112,98,76)));
  for(let tier=0;tier<(pine?6:5);tier++){
    const f=tier/(pine?5:4),t=.255+(pine?.72:.60)*f+(r()-.5)*.055;
    const az=phase+tier*2.29+r()*.36,branches=pine?5:(tier%2?4:6);
    for(let j=0;j<branches;j++){
      const rng=random(seed*2393+tier*7829+j*1511);
      const a=az+j*tau/branches+(rng()-.5)*.56,p=axis(t+(rng()-.5)*.044);
      if(pine){
        pineBranch(leaf,p,a,(.45-.29*f)*(.91+.19*rng()),(rng()-.5)*.63,
          tint(.82+.18*f+.13*rng()),low);
      }else{
        const joint=offset(p,a,.045+.085*rng(),.01+.03*rng());
        if(!low)tube(wood,[p,joint],[.0038,.0016],3,[rgb(112,98,76),rgb(112,98,76)]);
        const len=.18+(.24-.12*f)*(.23+.77*rng());
        const colour=tier===0&&(j===0||j===4)?rgb(111,111,67):rgb(86,100,68);
        const lift=(rng()-.38)*.10,droop=.042+.136*rng();
        broadLeaf(leaf,low?p:joint,a,len+(low?Math.hypot(...sub(joint,p)):0),len*(.14+.073*rng()),
          lift+(low?joint[1]-p[1]:0),droop,mul(colour,.83+.37*rng()),low);
      }
    }
  }
  if(!pine)for(let j=0;j<3;j++){
    const a=phase+j*2.4,p=axis(.91+j*.012);
    broadLeaf(leaf,p,a,.070+.066*r(),.021+.016*r(),.14+.053*r(),.043,rgb(107,118,77),low);
  }
}

export async function build(ctx,{item,detail='high',seed=1}){
  const T=ctx.THREE, low=detail==='low', type=ITEMS.indexOf(item);
  if(type<0)throw new Error('Unknown small planting item: '+item);
  const mat=materials(T,ctx.isPhone?256:512);
  const wood=new Surface(),leaf=low?wood:new Surface();
  const variant=((seed-1)%3+3)%3;
  [palm,shrub,grass,entrance][type]({wood,leaf,low,variant,seed,r:random(Math.imul(seed,1627)+type*8513)});
  const parts=[],bounds=new T.Box3();let tris=0;
  function part(g,name,material){
    if(!g.indices.length)return;
    const geometry=g.finish(T);
    parts.push({name,material,geometry,castShadow:true,receiveShadow:true});
    bounds.union(geometry.boundingBox);tris+=geometry.index.count/3;
  }
  part(wood,low?item:item+'-structure',low?mat.low:mat.wood);
  if(!low)part(leaf,item+'-foliage',mat.leaves);
  const extent=bounds.getSize(new T.Vector3());
  return {name:item,parts,size:{w:extent.x,l:extent.z,h:extent.y},tris};
}
