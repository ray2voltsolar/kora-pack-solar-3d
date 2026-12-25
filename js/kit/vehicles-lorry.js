import { Bag, FINISH as F, finishItem, dusty } from './vehicles-mats.js';
import { pressing, shapes, tau } from './vehicles-motorcycle-shapes.js';

const graphite=[.045,.05,.052], gasket=[.022,.025,.026], chassis=[.074,.077,.075];
const steel=[.31,.321,.31], zinc=[.49,.51,.51], body=[.65,.665,.648], edge=[.51,.53,.515];
const lens=[.66,.706,.714], amber=[.81,.207,.012], red=[.54,.015,.011];
const tyre=dusty([.031,.032,.031],{amount:.13,top:.48});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

// Single exposed face of an axial pressing; the hub covers the middle.
function disc(T,bag,x,y,z,r,sign,n,color,finish){
  const p=[[x,y,z]],ix=[];
  for(let i=0;i<n;i++){
    p.push([x,y+r*Math.cos(tau*i/n),z+r*Math.sin(tau*i/n)]);
    const a=i+1,b=(i+1)%n+1; ix.push(0,sign>0?a:b,sign>0?b:a);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p.flat(),3));
  g.setIndex(ix);bag.add(g,{color,finish});
}
function runningGear(T,bag,hi) {
  const {box,rod,wheel}=shapes(T,bag);
  for(const z of [-2.55,1.45]) {
    const rear=z>0;
    for(const sign of [-1,1]){
      const centre=rear?.948:.925;
      // Profile starts at the inboard bead. The face of the dish sits inside
      // the outer bead, leaving the characteristic deep shadow at the rim.
      for(const mid of hi&&rear?[centre,centre-.242]:[centre]){
        const visible=mid===centre;
        const sections=hi&&visible?[
          [-.105,.235],
          [-.068,.42,tyre],[.068,.42,tyre],[.105,.387,tyre],[.115,.326,tyre],[.104,.235,tyre]
        ] : hi ? [[-.112,.248],[-.10,.42,tyre],[.10,.42,tyre],[.112,.248,tyre]] : [[rear?-.357:-.115,.42],[.115,.42,tyre]];
        const steps=hi?(visible?26:14):28;
        const bands=sections.map(([x,r,col])=>[sign*(mid+x),r,col]);
        if(sign<0){
          bands.reverse();
          for(let i=bands.length-1;i>0;i--)bands[i][2]=bands[i-1][2]||tyre;
        }
        if(hi) for(const b of bands)if(b[1]>.385){
          b[2]=(x,y,pz)=>{const a=Math.atan2(pz-z,y-.42);
            return tyre(x,y,pz).map(c=>c*(Math.round(a*steps/tau)%2?.9:1.12));};
        }
        wheel(z,.42,bands,steps);
        if(hi && (rear?!visible:visible)){
          const inset=rear?.112:.105;
          disc(T,bag,sign*(mid-inset+.003),.42,z,rear?.259:.246,-sign,12,chassis,F.cast);
        }
        if(!visible)continue;
        const axle=(offset,r,a)=>[sign*(mid+offset),.42+r*Math.cos(a),z+r*Math.sin(a)];
        if(!hi){
          disc(T,bag,sign*(mid-(rear?.357:.115)),.42,z,.42,-sign,28,tyre,F.rubber);
          disc(T,bag,sign*(mid+.115),.42,z,.42,sign,28,tyre,F.rubber);
          disc(T,bag,sign*(mid+.118),.42,z,.243,sign,12,steel,F.alloy);
          continue;
        }
        const rim=[[.104,.252],[.113,.24],[.052,.204]].map(([x,r])=>[sign*(mid+x),r,zinc,F.alloy]);
        if(sign<0)rim.reverse();
        wheel(z,.42,rim,24);
        // Each sector of the pressed disc wraps around a recessed hand hole.
        for(let i=0;i<8;i++){
          const a=i*tau/8, arc=tau/16;
          const outline=[[-1,-1],[0,-1],[1,-1],[1,1],[0,1],[-1,1]];
          const point=(ang,r,d)=>axle(d,r,a+ang);
          const perimeter=outline.map(([u,v])=>point(u*arc,.161+v*.044,.052-.018*(1-v)/2));
          const hole=outline.map(([u,v])=>point(u*(v?.114:.163),.162+v*(u?.018:.024),.046));
          bag.grid([[...perimeter,perimeter[0]],[...hole,hole[0]]],{color:steel,finish:F.cast,flip:sign<0});
        }
        for(let i=0;i<6;i++){
          const p=axle(.047,.09,i*tau/6);
          rod(p,[p[0]+sign*.019,p[1],p[2]],.018,[.25,.219,.176],F.cast,6,.014,true);
          disc(T,bag,p[0]+sign*.019,p[1],p[2],.014,sign,6,steel,F.cast);
        }
        disc(T,bag,sign*(mid+.045),.42,z,.12,sign,24,steel,F.cast);
        rod(axle(.046,0,0),axle(rear?.135:.099,0,0),rear?.077:.069,steel,F.cast,10,.055);
        disc(T,bag,sign*(mid+.006),.42,z,.237,sign,20,graphite,F.cast);
      }
    }
  }
  for(const s of [-1,1]){
    box([s*.421,.699,.025],[.063,.192,6.68],chassis);
    if(hi)for(const y of [.606,.79])box([s*.395,y,.025],[.115,.028,6.68],chassis);
  }
  for(const s of [-1,1])box([s*.423,.845,.933],[.126,.108,5.14],chassis);
  if(!hi){
    for(const z of [-2.55,1.45])rod([-.94,.42,z],[.94,.42,z],.11,chassis,F.cast,4,.11,true);
    return;
  }
  for(const z of [-2.91,-1.59,-.56,.67,1.95,3.06])box([0,.7,z],[.83,.106,.075],chassis);
  for(const z of [-2.55,1.45]){
    rod([-.948,.42,z],[.948,.42,z],.074,chassis,F.cast,8,.074,true);
    for(const s of [-1,1]){
      for(let k=0;k<2;k++){
        const half=.59-k*.102,y=.458+k*.018;
        const points=[[s*.414,y+.114,z-half],[s*.414,y+.033,z-half*.55],[s*.414,y,z],[s*.414,y+.033,z+half*.55],[s*.414,y+.114,z+half]];
        for(let j=1;j<points.length;j++)rod(points[j-1],points[j],.036,chassis,F.cast,4,.036,true);
      }
      for(const off of [-.59,.59])box([s*.414,.594,z+off],[.08,.144,.05],steel);
    }
  }
  bag.add(new T.SphereGeometry(1,10,4).scale(.185,.145,.136).translate(0,.432,1.45),{color:chassis,finish:F.cast});
  rod([0,.561,-2.42],[0,.436,1.48],.047,chassis,F.cast,8,.047,true);
  rod([.674,.619,-1.28],[.674,.619,-.20],.218,[.265,.277,.268],F.alloy,12);
  for(const z of [-1.1,-.39])rod([.674,.619,z-.027],[.674,.619,z+.027],.221,graphite,F.alloy,12,.221,true);
  box([.68,.831,-1.04],[.075,.029,.075],gasket);
  box([-.668,.625,-1.02],[.415,.333,.583],graphite);
  rod([-.665,.606,-.58],[-.665,.606,-.013],.147,chassis,F.cast,12);
  rod([.388,.492,-1.95],[.388,.491,.28],.035,steel,F.cast,8);
  rod([.388,.491,.28],[.559,.456,.357],.035,steel,F.cast,8);
  rod([0,.433,2.72],[0,.655,2.72],.414,tyre,F.rubber,28);
  rod([0,.425,2.72],[0,.447,2.72],.237,steel,F.cast,12);
  for(const s of [-1,1]){
    for(const y of [.404,.59])box([s*1.007,y,-.52],[.05,.076,2.57],edge,F.alloy);
    for(const z of [-1.52,.468])box([s*.987,.679,z],[.052,.641,.046],steel);
    box([s*.865,.396,1.958],[.447,.454,.034],gasket,F.rubber);
  }
}

function cargo(T,bag,hi) {
  const {box,rod}=shapes(T,bag), z0=-1.65,z1=3.52, mid=(z0+z1)/2;
  box([0,hi?2.089:2.09,mid-(hi?.038:0)],[hi?2.12:2.192,hi?2.17:2.22,hi?5.059:5.17],body);
  for(const s of [-1,1]){
    if(hi){
      const rows=[[],[],[]], colors=[[],[],[]];
      for(let i=0;i<25;i++){
        const pitch=(5.09/25);
        const stripe=Math.pow((Math.sin(i*61.13+s)*437.46)%1,2);
        for(const [u,x,shade] of [[0,1.065,.88],[.30,1.065,.88],[.45,1.09,1],[.83,1.09,1]]){
          for(let j=0;j<3;j++){
            rows[j].push([s*x,[1.069,1.46+stripe*.17,3.131][j],z0+.04+(i+u)*pitch]);
            colors[j].push(mix(body,[.31,.23,.158],(j===0?.22+stripe*.14:j===1?stripe*.045:.006)+(1-shade)*1.02+(j===2?.075:0)).map(c=>c*(s>0?1-(1-shade)*2.05:1)));
          }
        }
      }
      for(let j=0;j<3;j++){
        rows[j].push([s*1.065,[1.069,1.52,3.131][j],z1-.04]);colors[j].push(colors[j][0]);
      }
      // The bends in pressed sheet have distinct normals on either side. Share
      // the three vertical vertices along a facet to carry the dust gradient.
      const positions=[],tones=[],indices=[];
      for(let k=1;k<rows[0].length;k++){
        // A middle sample at each valley carries the upward dust fade.
        // The broad crowns need only their four corner samples.
        const polygon=[[0,k-1],...(k%4===1?[[1,k-1]]:[]),[2,k-1],[2,k],...(k%4===0?[[1,k]]:[]),[0,k]];
        const index=(j,column)=>{
          positions.push(...rows[j][column]);tones.push(...colors[j][column]);return positions.length/3-1;
        };
        const ids=polygon.map(([j,col])=>index(j,col));
        // Start the fan opposite the subdivided vertical edge.
        const start=k%4===1?ids.length-1:0;
        for(let n=1;n<ids.length-1;n++){
          const a=ids[start],b=ids[(start+n)%ids.length],c=ids[(start+n+1)%ids.length];
          indices.push(...(s>0?[a,b,c]:[a,c,b]));
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);
      const start=bag.c.length;
      bag.add(g,{color:body,finish:F.cast});
      for(let i=0;i<tones.length;i++)bag.c[start+i]=tones[i];
    }
    if(!hi){
      const strips=Array.from({length:27},(_,i)=>z0+.022+(z1-z0-.044)*i/26);
      bag.grid([.996,3.173].map(y=>strips.map(z=>[s*1.098,y,z])),{
        flip:s<0,color:(x,y,z)=>body.map(c=>c*((Math.round((z-z0-.022)*26/(z1-z0-.044))%2?.83:.93)*(y<1?.86:1)))});
    }
    if(hi)for(const y of [1.028,3.162])box([s*1.074,y,mid],[.052,y>2?.076:.098,5.17],edge,F.cast);
    if(hi)for(const z of [z0+.035,z1-.035])box([s*1.072,2.083,z],[.056,2.23,.071],edge,F.cast);
    if(hi){
      for(let i=0;i<18;i++){
        const z=z0+.17+i*.285;
        bag.grid([1.025,1.064].map(y=>[-.128,.128].map(d=>[s*1.1008,y,z+d])),{color:i%2?red:lens,finish:F.lamp,flip:s<0});
      }
      for(const z of [z0+.08,z1-.08])for(const y of [1.066,3.134])
        box([s*1.098,y,z],[.012,.126,.159],steel,F.alloy);
    }
  }
  if(!hi){
    box([0,.957,3.419],[2.037,.145,.174],chassis);
    for(const s of [-1,1])bag.grid([.899,.994].map(y=>[.59,.954].map(x=>[s*x,y,3.507])),{color:red,finish:F.lamp,flip:s>0});
    for(const x of [-.808,-.252,0,.252,.808]){
      const centre=x===0, half=centre?.009:.014;
      bag.grid([centre?1.01:1.112,centre?3.18:3.073].map(y=>
        [x+half,x-half].map(px=>[px,y,3.522])),{color:centre?graphite:steel,finish:F.cast});
    }
    return;
  }
  for(const y of [1.026,3.162])box([0,y,3.472],[2.147,.076,.096],edge,F.cast);
  for(let i=0;i<18;i++){
    const z=z0+.16+i*.285;
    bag.grid([-.033,-.016,.016,.033].map((d,k)=>[-1.046,1.046].map(x=>[x,k===0||k===3?3.172:3.195,z+d])),{color:body,finish:F.cast});
  }
  for(let z=-1.47;z<3.5;z+=.49)box([0,.948,z],[2.1,.114,.072],chassis,F.cast);
  for(const s of [-1,1]){
    box([s*.521,2.091,3.434],[1.041,2.16,.035],gasket);
    box([s*.517,2.091,3.452],[.981,2.073,.023],body,F.cast);
    for(const x of [.252,.808]){
      rod([s*x,1.112,3.492],[s*x,3.073,3.492],.016,[.37,.39,.38],F.alloy,6,.016,true);
      for(const y of [1.14,2.42,3.055]){
        box([s*x,y,3.474],[.078,.043,.053],steel,F.alloy);
        
      }
      rod([s*x,1.632,3.492],[s*(x-.143),1.598,3.504],.012,steel,F.alloy,5,.012,true);
    }
    for(let k=0;k<4;k++){
      const y=1.313+k*.53;
      box([s*.956,y,3.471],[.194,.06,.025],steel,F.alloy);
      rod([s*1.03,y-.053,3.477],[s*1.03,y+.053,3.477],.025,zinc,F.alloy,6,.025,true);
    }
    // Small reflectors above the lower door rail remain visible above the lamp brackets.
    bag.grid([1.17,1.218].map(y=>[.551,.684].map(x=>[s*x,y,3.466])),{color:red,finish:F.lamp,flip:s>0});
    box([s*.751,.946,3.392],[.383,.173,.076],chassis);
    box([s*.742,.846,3.412],[.496,.173,.12],graphite);
    for(const [x,c] of [[.608,lens],[.74,red],[.884,amber]])
      box([s*x,.851,3.479],[.12,.095,.023],c,F.lamp);
    for(let i=0;i<4;i++)box([s*(.141+i*.26),1.087,3.468],[.236,.04,.007],i%2?red:lens,F.lamp);
    box([s*.43,.609,3.305],[.08,.49,.09],chassis);
  }
  box([0,.419,3.319],[2.04,.112,.113],edge,F.alloy);
}

function cab(T,paint,trim,glass,hi,color) {
  const p=shapes(T,paint),t=shapes(T,trim);
  const front=(x,y)=>-3.473+.215*clamp(y-1.44,0,.92)+.046*(Math.abs(x)/1.01)**2+.016*clamp((1.06-y)/.22);
  const width=y=>1.022-.036*clamp((y-1.45)/.88)-.013*clamp((1.02-y)/.22);
  const back=-1.77, radius=.112;
  function outline(y,inset=0){
    const w=width(y)-inset, a=[];
    for(const [sx,sz,start] of [[1,-1,-Math.PI/2],[1,1,0],[-1,1,Math.PI/2],[-1,-1,Math.PI]]){
      for(let i=0;i<=(hi?3:1);i++){
        const angle=start+(Math.PI/2)*i/(hi?3:1),x=sx*(w-radius)+radius*Math.cos(angle);
        const z=(sz<0?front(x,y)+inset+radius:back-inset-radius)+radius*Math.sin(angle);
        a.push([x,y,z]);
      }
      if(sz<0&&sx<0||sz>0&&sx>0)a.push([0,y,sz<0?front(0,y)+inset:back-inset]);
    }
    return [...a,a[0]];
  }
  const roof=outline(2.42,.075);
  paint.grid([outline(.91),...(hi?[outline(1.00),outline(1.404),outline(1.458)]:[outline(1.44)]),outline(2.329),...(hi?[outline(2.39,.027)]:[]),roof],{color});

  // Close the roof at the exact perimeter, including its rounded corners.
  const vertices=roof.slice(0,-1),cap=new T.BufferGeometry(), ix=[];
  vertices.push([0,2.421,-2.53]);
  for(let i=0;i<vertices.length-1;i++)ix.push(vertices.length-1,(i+1)%(vertices.length-1),i);
  cap.setAttribute('position',new T.Float32BufferAttribute(vertices.flat(),3));cap.setIndex(ix);paint.add(cap,{color});
  const wind=(u,v,seal=0)=>{
    const y=1.475+.765*v+.023*u*u*(1-v);
    const x=u*(.94-.046*v-seal);
    return [x,y,front(x,y)-.009-seal*.28];
  };
  // Reflect a single oblique bank of sky. Vary the row heights across
  // the glass so the reflection can stay soft with few vertices.
  function pane(sample,flip,columns){
    const levels=hi?(flip===null?[0,.14,.33,.56,.77,1]:[0,.31,.52,.72,1]):[0,.54,1];
    const rows=levels.map(v=>columns.map(u=>{
      const h=v+.22*(u-.5)*Math.sin(Math.PI*v);
      return sample(u,h);
    }));
    glass.grid(rows,{flip,color:(x,y,z)=>{
      const u=flip===null?(x/.92+1)/2:clamp((z+3.22)/1.31);
      const v=clamp((y-1.49)/.72);
      const band=Math.max(0,1-Math.abs(v-.52-.22*(u-.5))/.20);
      if(hi && flip===null){
        const sky=1-Math.cos(v*Math.PI/2);
        const diagonal=Math.exp(-((v-.52-.28*(u-.5))**2)/.025);
        const dash=Math.exp(-((v-.12)**2)/.012);
        return mix([.036,.044,.052],[.114,.135,.154],sky)
          .map(c=>c+.016*diagonal-.009*dash);
      }
      return mix([.022,.028,.034],[.098,.115,.133],v).map(c=>c+.015*band);
    }});
  }
  const xs=hi?[-1,-.72,-.43,0,.43,.72,1]:[-1,0,1];
  trim.grid([0,1].map(v=>xs.map(u=>wind(u,v))),{color:gasket});
  pane((u,v)=>wind(2*u-1,.032+.936*v,.025),null,xs.map(x=>(x+1)/2));
  for(const s of [-1,1]){
    const sidePoint=(z,y,d)=>[s*(width(y)+d),y,z];
    const zf=y=>front(.98,y)+.151;
    function sideGlass(v,u,d){
      const y=1.483+v*.745+.033*(1-v)*Math.max(0,1-3*u);
      return sidePoint(zf(y)+.021+u*(-1.914-zf(y)-.021),y,d);
    }
    trim.grid([0,1].map(v=>[0,1].map(u=>sideGlass(v,u,.004))),{color:gasket,flip:s<0});
    pane((u,v)=>sideGlass(.039+.929*v,.018+.963*u,.008),s<0,hi?[0,.28,.63,1]:[0,1]);
    if(hi){
      t.rod(sideGlass(.014,.266,.013),sideGlass(.984,.266,.013),.012,graphite,F.plastic,5);
      const sill=.713,doorRadius=.581;
      const cut=Math.asin((sill-.42)/doorRadius);
      const sweep=Array.from({length:19},(_,i)=>{
        const a=cut+(Math.PI-2*cut)*i/18;
        return [-2.55+doorRadius*Math.cos(a),.42+doorRadius*Math.sin(a)];
      });
      const door=[[-3.186,sill],[-3.187,1.423],[-3.074,2.274],[-1.885,2.274],[-1.885,sill],...sweep,[-3.186,sill]];
      const path=door.slice(0,-1);
      const joint=path.map(([z,y],i)=>{
        const prev=path[(i+path.length-1)%path.length],next=path[(i+1)%path.length];
        const normal=(dz,dy)=>{const n=Math.hypot(dz,dy);return [-dy/n,dz/n];};
        const a=normal(z-prev[0],y-prev[1]),b=normal(next[0]-z,next[1]-y);
        const scale=.0035/(1+a[0]*b[0]+a[1]*b[1]);
        return [-1,1].map(dir=>{
          const py=y+dir*scale*(a[1]+b[1]),pz=z+dir*scale*(a[0]+b[0]);
          return [s*(py<.914?1.024:width(py)+.004),py,pz];
        });
      });
      trim.grid([...joint,joint[0]],{color:[.075,.082,.084],flip:s>0});
      t.box(sidePoint(-2.016,1.399,.012),[.025,.057,.157],gasket);
      t.box(sidePoint(-2.019,1.414,.025),[.025,.018,.117],steel,F.alloy);
      t.rod(sidePoint(-3.206,1.429,.009),sidePoint(-1.897,1.429,.009),.008,edge,F.cast,5);
    }
    const mx=s*1.215;
    if(hi){
      for(const y of [1.755,2.076])
        t.pipe([sidePoint(zf(y)+.025,y,.01),[s*1.099,y+.018,zf(y)-.026],[mx,y+.021,-3.284]],.014,graphite,F.cast,6);
    }else t.rod(sidePoint(-3.11,1.91,.004),[mx,1.91,-3.28],.022,graphite,F.cast,3,.022,true);
    if(hi){
      pressing(T,trim,[mx,1.936,-3.282],[[-.044,.048,.165],[-.032,.061,.182],
        [.031,.061,.182],[.044,.054,.17],[.042,.049,.163]],16,.42,
        (x,y,z)=>Math.abs(z+3.24)<.0002?mix([.21,.265,.281],[.45,.53,.56],clamp((y-1.77)/.33)):graphite,F.gloss);
    }else t.box([mx,1.936,-3.282],[.122,.364,.089],graphite);
    if(hi){
      t.box([s*.66,2.373,-3.237],[.118,.038,.056],amber,F.lamp);
      // Front arch panel follows the wheel clearance radius down to the steps.
      const floor=.645,r=.466,cut=Math.asin((floor-.42)/r);
      const arc=Array.from({length:19},(_,i)=>cut+(Math.PI-2*cut)*i/18);
      const edge=arc.map(a=>[s*1.02,.42+r*Math.sin(a),-2.55-r*Math.cos(a)]);
      const skirt=[[s*1.02,floor,-3.356],...edge,[s*1.02,floor,-1.825]];
      paint.grid([skirt,skirt.map(([x,y,z])=>[x,.916,z])],{color,flip:s<0});
      const flare=edge.map(([x,y,z])=>[x+s*.029,y,z]);
      trim.grid([flare,arc.map(a=>[s*1.046,.42+.497*Math.sin(a),-2.55-.497*Math.cos(a)])],{color:graphite,flip:s<0});
      trim.grid([flare,edge.map(([x,y,z])=>[x-s*.21,y,z])],{color:gasket,flip:s>0});
      for(const index of [0,skirt.length-1]){
        const [x,y,z]=skirt[index];
        paint.grid([[.834,1.02],[.834,1.02]].map((widths,i)=>widths.map(w=>[s*w,i?.916:floor,z])),{color,flip:(index===0)===(s<0)});
      }
      for(const y of [.459,.64])t.box([s*.935,y,-3.191],[.218,.045,.326],graphite,F.rubber);
      t.box([s*.794,.655,-3.185],[.072,.494,.338],chassis);
    }
  }
  function face(bag,x0,x1,y0,y1,offset,c,finish,curve=hi?6:2){
    bag.grid([y0,y1].map(y=>Array.from({length:curve+1},(_,i)=>{
      const x=x0+(x1-x0)*i/curve;return [x,y,front(x,y)-offset];
    })),{color:c,finish});
  }
  // Pressed nose, radiator opening and bumper are at different depths.
  const apron=(y,w,depth,base)=>{
    const cross=[[-1,.112],[-.981,.052],[-.91,.012],[-.61,.004],[0,0],[.61,.004],[.91,.012],[.981,.052],[1,.112]];
    return [[-w,y,base+depth],...cross.map(([u,d])=>[u*w,y,base+d]),[w,y,base+depth],[-w,y,base+depth]];
  };
  if(hi){
    paint.grid([apron(.712,.977,.294,-3.476),apron(.752,1.006,.294,-3.484),apron(.966,1.005,.294,-3.471)],{color});
    const lip=apron(.507,.941,.326,-3.47).slice(1,-2);
    paint.grid([lip,lip.map(([x,y])=>[x,y,-3.144])],{color,flip:true});
    paint.grid([apron(.507,.941,.326,-3.47),apron(.54,.987,.326,-3.507),apron(.689,1.004,.326,-3.521),apron(.721,.983,.326,-3.487)],{color});
  }else{
    p.box([0,.834,-3.342],[1.919,.338,.217],color);
    p.box([0,.636,-3.331],[1.988,.228,.32],color);
  }
  t.box([0,.615,-3.522],[1.132,.11,.016],graphite);
  if(hi){
    const opening=[[.958,.607],[.978,.67],[1.264,.727],[1.33,.698],[1.355,.66]];
    trim.grid(opening.map(([y,w])=>[-1,-.65,0,.65,1].map(u=>[w*u,y,front(w*u,y)-.012])),{color:gasket});
    for(const s of [-1,1]){
      const reveal=opening.map(([y,w])=>[0,1].map(t=>{
        const x=s*(w+.018*t),py=y+(y-1.16)*.04*t;
        return [x,py,front(x,py)-.012-.005*t];
      }));
      trim.grid(reveal,{color:s>0?[.073,.077,.077]:[.125,.13,.13],flip:s<0});
    }
    t.box([0,.889,-2.607],[1.901,.055,1.58],graphite);
  }else{
    face(trim,-.703,.703,.971,1.334,.014,gasket,F.plastic);
    for(let i=0;i<4;i++)face(trim,-.646,.646,1.006+i*.078,1.022+i*.078,.021,steel,F.alloy,2);
  }
  if(hi){
    for(let i=0;i<4;i++){
      const y=1.003+i*.079;
      const span=.613+i*.017;
      face(trim,-span,span,y,y+.023,.026,graphite,F.plastic);
      face(trim,-span,span,y+.022,y+.031,.029,steel,F.alloy);
    }
    // Pressed ledge below the screen with a rolled leading edge, then a
    // narrow shut line which follows the folded front service flap.
    const ledge=[[1.391,.003],[1.406,.016],[1.433,.017],[1.454,.003]];
    paint.grid(ledge.map(([y,d])=>[-.91,-.75,0,.75,.91].map(x=>[x,y,front(x,y)-d*(1-.34*Math.abs(x))])),{color});
    const flap=[[-.83,1.383],[-.85,1.363],[-.827,1.014],[-.796,.973],[0,.973],[.796,.973],[.827,1.014],[.85,1.363],[.83,1.383],[.415,1.383],[0,1.383],[-.415,1.383]];
    const seam=flap.map(([x,y])=>[-1,1].map(t=>{
      const px=x*(1+.0035*t),py=1.18+(y-1.18)*(1+.016*t);
      return [px,py,front(px,py)-.006];
    }));
    trim.grid([...seam,seam[0]],{color:[.14,.15,.15]});

    for(const x of [-.463,.429]){
      t.rod([x-.15,1.494,front(x,1.494)-.029],[x+.106,1.616,front(x,1.616)-.029],.008,graphite,F.cast,6);
      t.rod([x-.122,1.567,front(x,1.567)-.03],[x+.326,1.659,front(x,1.659)-.03],.009,gasket,F.rubber,5);
    }
    face(trim,-.918,.918,2.205,2.273,.032,graphite,F.plastic);
  }
  for(const s of [-1,1]){
    if(hi){
      // Sample the same folded apron that carries the lamps, including
      // the return around the cab corner. Each lens stands 2–5 mm proud.
      const pressing=(x,y,fog)=>{
        const bands=fog?[[.54,.987,-3.507],[.689,1.004,-3.521]]:[[.752,1.006,-3.484],[.966,1.005,-3.471]];
        const t=clamp((y-bands[0][0])/(bands[1][0]-bands[0][0]));
        const w=bands[0][1]*(1-t)+bands[1][1]*t,base=bands[0][2]*(1-t)+bands[1][2]*t;
        const u=Math.abs(x)/w;
        const breakpoints=[[0,0],[.61,.004],[.91,.012],[.981,.052],[1,.112]];
        const i=Math.max(1,breakpoints.findIndex(p=>p[0]>=u));
        const [u0,d0]=breakpoints[i-1],[u1,d1]=breakpoints[i];
        return base+d0+(d1-d0)*clamp((u-u0)/(u1-u0));
      };
      function optic(cx,cy,rx,ry,fog){
        const n=fog?12:16;
        const loop=(w,h,exponent,dx,lift)=>Array.from({length:n+1},(_,i)=>{
          const a=tau*i/n,u=Math.cos(a),v=Math.sin(a);
          const x=cx+dx+w*Math.sign(u)*Math.pow(Math.abs(u),exponent);
          const y=cy+h*Math.sign(v)*Math.pow(Math.abs(v),exponent);
          return [s*x,y,pressing(x,y,fog)-lift];
        });
        const seal=loop(rx,ry,.34,0,.003),bowl=loop(rx-.009,ry-.008,.34,0,.005);
        const cup=loop(ry*.78,ry*.78,1,-rx*.17,.006),bulb=loop(ry*.21,ry*.21,1,-rx*.17,.008);
        trim.grid([seal,bowl],{color:graphite,flip:s<0});
        trim.grid([bowl,cup],{color:(x,y)=>mix([.076,.089,.10],[.28,.31,.32],clamp((y-cy)/ry+.49)),finish:F.lamp,flip:s<0});
        trim.grid([cup,bulb],{color:(x,y)=>mix([.17,.2,.22],lens,clamp(.69-(y-cy)/ry)),finish:F.lamp,flip:s<0});
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(bulb.slice(0,-1).flat(),3));
        g.setIndex(Array.from({length:n-2},(_,i)=>s>0?[0,i+2,i+1]:[0,i+1,i+2]).flat());trim.add(g,{color:lens,finish:F.lamp});
      }
      optic(.71,.853,.154,.076,false);
      optic(.76,.616,.099,.037,true);
      const corner=[.87,.911,.961,.985,1.001];
      const wrap=[.804,.814,.903,.914].map((y,i)=>{
        const end=i===0||i===3;
        const row=corner.map((x,k)=>[s*(x+(end&&k===0?.009:0)),y,pressing(x,y,false)-.004]);
        row.push([s*1.008,y,-3.328-(end?.011:0)]);return row;
      });
      trim.grid(wrap,{color:(x,y)=>amber.map(v=>v*(y>.81&&y<.91?.98:.64)),finish:F.lamp,flip:s<0});
    }else{
      const flatLamp=(a,b,y0,y1,shade)=>trim.grid([y0,y1].map(y=>[a,b].map(x=>[s*x,y,-3.46])),{color:shade,finish:F.lamp,flip:s<0});
      flatLamp(.554,.954,.774,.937,graphite);
      trim.grid([.803,.921].map(y=>[.576,.847].map(x=>[s*x,y,-3.463])),{color:lens,flip:s<0});
      trim.grid([.803,.921].map(y=>[.856,.946].map(x=>[s*x,y,-3.463])),{color:amber,flip:s<0});
    }

  }
}
export function buildLorry(ctx,{detail='high',color=[.70,.70,.68]}={}){
  const T=ctx.THREE,paint=new Bag(T),trim=new Bag(T),glass=new Bag(T),hi=detail!=='low';
  runningGear(T,trim,hi);cargo(T,trim,hi);cab(T,paint,trim,glass,hi,color);
  const item=finishItem(ctx,'lorry',{paint,trim,glass},{w:0,l:0,h:0},detail);
  const bounds=new T.Box3();
  for(const part of item.parts)bounds.union(part.geometry.boundingBox);
  const d=bounds.getSize(new T.Vector3());item.size={w:d.x,l:d.z,h:d.y};return item;
}
