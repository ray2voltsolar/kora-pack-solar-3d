import { Bag, FINISH as F, finishItem, dusty } from './vehicles-mats.js';
import { pressing, shapes, tau } from './vehicles-motorcycle-shapes.js';

const black=[.037,.041,.046], frame=[.043,.048,.049], seat=[.031,.029,.028];
const alloy=[.39,.405,.41], chrome=[.61,.64,.67], cast=[.077,.082,.084];
const amber=[.83,.225,.012], red=[.46,.009,.006], lens=[.65,.72,.73];
const rubber=[.022,.023,.023], tyre=dusty(rubber,{amount:.09,top:.26});

// At distance the tyre crown needs twice the angular resolution of the
// bead. Join two crown sectors to one bead sector without a T junction.
function distantWheel(T,bag,z,y,w){
  const point=(x,r,a)=>[x,y+r*Math.cos(a),z+r*Math.sin(a)];
  for(const sign of [-1,1]){
    const pos=[],col=[],fin=[];
    function tri(a,b,c,tone,finish=F.cast){
      for(const p of sign>0?[a,b,c]:[a,c,b]){pos.push(...p);col.push(...tone);fin.push((finish+.5)/8);}
    }
    for(let i=0;i<12;i++){
      const a=i*tau/12,b=(i+1)*tau/12;
      const A=point(0,y,a),M=point(0,y,(a+b)/2),B=point(0,y,b);
      const C=point(sign*w,.222,a),D=point(sign*w,.222,b);
      const E=point(sign*w*.78,.209,a),G=point(sign*w*.78,.209,b);
      const tone=tyre(0,(A[1]+B[1])/2,z);
      for(const t of [[A,M,C],[M,D,C],[M,B,D]])tri(...t,tone,F.rubber);
      tri(C,D,E,alloy);tri(D,G,E,alloy);
    }
    for(let i=0;i<5;i++){
      const a=i*tau/5;
      const A=point(sign*.027,.053,a),B=point(sign*.027,.053,a+tau/5);
      if(i>0 && i<4)tri(point(sign*.027,.053,0),A,B,cast);
      tri(A,point(0,.221,a+.34),B,frame);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    const start=bag.p.length/3;bag.add(g,{color:frame,finish:F.cast});
    for(let i=0;i<col.length;i++)bag.c[3*start+i]=col[i];
    for(let i=0;i<fin.length;i++)bag.u[2*(start+i)]=fin[i];
  }
}

export function buildMotorcycle(ctx,{detail='high',color=black}={}) {
  const T=ctx.THREE, trim=new Bag(T), steering=new Bag(T), hi=detail!=='low';
  const fixed=shapes(T,trim), fork=shapes(T,steering);
  const {rod,box,loft,pipe}=fixed;
  for(const front of [true,false]){
    const s=front?fork:fixed, z=front?-.67:.64, y=front?.300:.305, w=front?.0375:.0475;
    if(!hi){distantWheel(T,front?steering:trim,z,y,w);continue;}
    const rim=.229;
    const profile=[
      [-w*.64,.208],[-w*.87,rim,alloy,F.alloy],[-w,y-.022,tyre],
      [0,y,tyre],[w,y-.022,tyre],
      [w*.87,rim,tyre],[w*.64,.208,alloy,F.alloy],[-w*.64,.208,frame,F.alloy]
    ];
    for(const band of profile) if(band[2]===tyre) band[2]=(x,py,pz)=>{
      const sector=Math.round(Math.atan2(pz-z,py-y)*24/tau);
      const shade=(sector+(x>0?1:0))%3===0?.84:1;
      return tyre(x,py,pz).map(c=>c*shade);
    };
    s.wheel(z,y,profile,28);
    for(let i=0;i<5;i++){
      const a=i*tau/5;
      s.rod([0,y+.03*Math.cos(a),z+.03*Math.sin(a)],
        [0,y+.222*Math.cos(a+.16),z+.222*Math.sin(a+.16)],.023,frame,F.alloy,4,.014,true);
    }
    if(hi) {
      s.rod([-.058,y,z],[.058,y,z],front?.043:.088,cast,F.cast,10);
      if(front){
        s.rod([.044,y,z],[.05,y,z],.123,[.22,.225,.22],F.alloy,18);
        const ring=[.077,.121].map(r=>Array.from({length:25},(_,i)=>[.051,y+r*Math.cos(tau*i/24),z+r*Math.sin(tau*i/24)]));
        steering.grid(ring,{color:alloy,finish:F.alloy});
        s.box([.052,y+.073,z+.071],[.034,.088,.045],cast);
      }
      s.rod([-.084,y,z],[.084,y,z],.017,chrome,F.chrome,5);
    }
  }
  // Fender arches follow the tyre shoulders and roll off at both edges.
  function fender(bag,z,y,r,w,start,end,col,n) {
    const rows=Array.from({length:n+1},(_,i)=>{
      const a=start+(end-start)*i/n;
      return [-1,-.7,0,.7,1].map(t=>{
        const radius=r-.019*t*t;
        return [t*w,y+radius*Math.cos(a),z+radius*Math.sin(a)];
      });
    });
    bag.grid(rows,{color:col,finish:F.gloss}); 
    bag.grid(rows.map(row=>[row[0],row[4]].map(([x,y,z])=>[x,y-.004,z])),{color:frame,flip:true});
  }
  if(hi) fender(steering,-.67,.30,.345,.056,-1.23,1.42,dusty(alloy,{amount:.15,top:.62}),11);
  for(const side of [-1,1]){
    const x=side*.067;
    fork.rod([x,.291,-.67],[x,.568,-.546],.023,alloy,F.alloy,hi?9:3,.025,true);
    fork.rod([x,.554,-.552],[x,.886,-.403],.017,chrome,F.chrome,hi?8:3,.017,true);
    if(hi)fork.rod([x,.31,-.668],[side*.047,.5,-.41],.005,chrome,F.chrome,4,.005,true);
  }
  if(hi)for(const [y,z] of [[.742,-.47],[.854,-.42]])fork.box([0,y,z],[.17,.028,.06],cast,F.cast);
  // Tank, saddle, battery covers and rear body use independent longitudinal sections.
  const tank=[[-.458,.806,.06,.048],...(hi?[[-.414,.831,.133,.094]]:[]),[-.326,.84,.163,.12],
    ...(hi?[[-.21,.838,.158,.114]]:[]),...(hi?[[-.105,.823,.13,.095]]:[]),[.031,.772,.089,.053],...(hi?[[.066,.765,.071,.034]]:[])];
  loft(tank,color,F.gloss,hi?12:4,.81);
  loft([[.008,.766,.083,.03],...(hi?[[.085,.766,.112,.027]]:[]),[.21,.768,.125,.026],
    ...(hi?[[.34,.785,.128,.033]]:[]),[.415,.81,.123,.032],...(hi?[[.65,.828,.124,.035]]:[]),...(hi?[[.792,.834,.092,.028]]:[]),[.823,.837,.065,.017]],
    seat,F.fabric,hi?8:4,.61);
  if(hi){
    loft([[.006,.699,.065,.049],[.104,.667,.12,.084],[.213,.647,.119,.086],[.37,.698,.097,.072],[.46,.745,.07,.031]],(x,y,z)=>color.map(c=>c+(Math.abs(x)>.093 && y>.69?.019:0)),F.gloss,8,.69);
    loft([[.286,.722,.088,.036],[.414,.751,.116,.047],[.674,.771,.118,.051],[.862,.794,.086,.034],[.898,.805,.063,.018]],color,F.gloss,8,.69);
    for(const s of [-1,1]){
      // Interpolate the stripe directly on the polygonal tank between adjacent latitudes.
      const stripe=tank.slice(1,-1).map(([z,y,w,h],k)=>{
        const t=.37-k*.165;
        return [-.002,.002].map(d=>{
          const level=t+d/h;
          const ratio=Math.abs(level)/(.5**.81);
          const x=w*(1+ratio*(Math.cos(Math.PI/6)**.81-1));
          return [s*(x+.0016),y+level*h,z];
        });
      });
      trim.grid(stripe,{color:alloy,finish:F.alloy,flip:s>0});
      pipe([[s*.114,.77,.077],[s*.126,.776,.214],[s*.126,.795,.344],[s*.124,.828,.512],[s*.122,.843,.665],[s*.09,.845,.791]],.0024,[.09,.083,.077],F.fabric,4);
    }
    rod([0,.946,-.265],[0,.96,-.265],.035,alloy,F.alloy,8);
    // Crown and returned shoulders share a circular centre with the rear axle.
    const guardPoint=(a,x,r)=>[x,.305+r*Math.cos(a),.64+r*Math.sin(a)];
    const guardEnd=55*Math.PI/180;
    const profile=[[-.065,.334],[-.064,.344],[-.049,.348],[0,.35],[.049,.348],[.064,.344],[.065,.334]];
    const guard=Array.from({length:10},(_,i)=>{
      const a=-.91+(guardEnd+.91)*i/9;
      return profile.map(([x,r])=>guardPoint(a,x,r));
    });
    trim.grid(guard,{color:frame});
    trim.grid(guard.map(row=>[row[0],row[6]]),{color:black,flip:true});
    // A short flexible extension continues tangentially from the moulded tip.
    const flap=[0,.081].map(d=>profile.map(([x,r])=>{
      const [px,y,z]=guardPoint(guardEnd,x,r-.003);
      return [px*(1-d*1.8),y-d*Math.sin(guardEnd),z+d*Math.cos(guardEnd)];
    }));
    trim.grid(flap,{color:rubber,finish:F.rubber});
    trim.grid(flap.map(row=>[row[0],row[6]]),{color:rubber,finish:F.rubber,flip:true});
    const angle=-Math.PI/2+guardEnd;
    const mount=guardPoint(guardEnd,0,.351);
    const plateY=mount[1]-.024*Math.sin(guardEnd),plateZ=mount[2]+.024*Math.cos(guardEnd);
    box([0,plateY-.004*Math.cos(guardEnd),plateZ-.004*Math.sin(guardEnd)],
      [.108,.052,.008],frame,F.plastic,[angle,0,0]);
    box([0,plateY,plateZ],[.17,.10,.004],black,F.plastic,[angle,0,0]);
    for(const x of [-.052,.052]){
      const y=plateY+.014*Math.cos(angle),z=plateZ+.014*Math.sin(angle);
      rod([x,y,z],[x,y-.005*Math.sin(angle),z+.005*Math.cos(angle)],.005,alloy,F.alloy,5);
    }
    // A stamped saddle below the cowl fastens the guard above the wheel.
    loft([[.49,.702,.031,.058],[.61,.697,.048,.049],[.728,.698,.048,.061],
      [.793,.727,.036,.046],[.836,.763,.021,.021]],frame,F.plastic,5,.7);
    pressing(T,trim,[0,.794,.889],[[-.024,.079,.029],[.006,.085,.03],
      [.017,.076,.027],[.024,.048,.004]],16,.55,
      (x,y,z)=>{
        const line=Math.exp(-((y-.794)**2)/.000024);
        return z<.891?[.11,.004,.004]:[.23+.20*line,.005+.014*line,.004+.007*line];
      },F.lamp);
    pipe([[-.113,.796,.633],[-.145,.86,.71],[-.119,.873,.829],[0,.872,.854],[.119,.873,.829],[.145,.86,.71],[.113,.796,.633]],.012,chrome,F.chrome);
  }
  // Air-cooled engine, clutch, crankcase and forward-tilted barrel.
  if(hi)box([0,.357,-.102],[.192,.174,.218],dusty(cast,{amount:.12,top:.55}),F.cast,[-.10,0,0]);
  if(!hi){
    loft([[-.009,.701,.081,.06],[.149,.675,.12,.094],[.36,.71,.105,.082],[.885,.792,.072,.045]],color,F.plastic,3,.78);
    // One closed casting carries the crankcase bulge, canted barrel and
    // light fin edges. Five levels also keep the exhaust and swingarm rooted.
    const levels=[[.268,-.102,-.102,.052],[.348,-.213,.083,.083],[.437,-.223,-.067,.066],
      [.552,-.249,-.102,.079],[.741,-.281,-.145,.066]];
    const casing=levels.map(([y,front,back,w])=>[[-w,y,front],[w,y,front],[w,y,back],[-w,y,back]]);
    const tones=[cast,[.11,.117,.119],[.185,.193,.194],cast,[.21,.219,.22]];
    const tint=(x,y)=>tones[levels.findIndex(row=>Math.abs(row[0]-y)<.001)];
    for(let face=0;face<4;face++){
      const next=(face+1)%4;
      const rows=casing.map(row=>[row[face],row[next]]);
      if(face%2){
        const tip=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([rows[0][0],rows[1][0],rows[1][1]].flat(),3));
        trim.add(tip,{color:tint,finish:F.cast});
        rows.shift();
      }
      trim.grid(rows,{color:tint,finish:F.cast});
    }
    const lid=casing[4];trim.grid([[lid[0],lid[1]],[lid[3],lid[2]]],{color:cast,finish:F.cast});
    steering.grid(Array.from({length:5},(_,i)=>{const a=-1.23+2.65*i/4;
      return [-.054,.054].map(x=>[x,.3+.339*Math.cos(a),-.67+.339*Math.sin(a)]);
    }),{color:alloy,finish:F.alloy});
    const tail=[[.76,.773,.07],[.89,.708,.067],[.974,.610,.064],[1.046,.495,.048]];
    trim.grid(tail.map(([z,y,w])=>[[-w,y-.02,z],[0,y,z],[w,y-.02,z]]),{color:frame});
    trim.grid([.748,.786].map(y=>[[.052,y+.028,.886],[-.052,y+.028,.886]]),{color:red,finish:F.lamp});
    rod([0,.302,.64],[0,.808,.48],.021,alloy,F.cast,3,.018,true);
    rod([0,.302,.64],[0,.381,.02],.027,frame,F.cast,3,.026,true);

    for(const sign of [-1,1])trim.grid([[[sign*.039,.382,.016],[sign*.043,.391,.078]],[[sign*.044,.681,.316],[sign*.044,.697,.41]]],{color:frame,flip:sign<0});
    rod([-.07,.349,.06],[-.239,.033,.22],.014,frame,F.cast,3,.014,true);
    rod([.065,.332,-.11],[.142,.238,.18],.022,cast,F.cast,3,.022,true);
  }
  if(hi){
    rod([0,.633,-.222],[0,.776,-.277],.035,frame,F.cast,6,.025,true);
    rod([0,.728,-.40],[0,.707,.17],.041,frame,F.cast,6,.046,true);
    rod([0,.398,-.145],[0,.638,-.224],.079,cast,F.cast,10,.079,true);
    for(let i=0;i<8;i++){
      const y=.448+i*.024,z=-.162-i*.007;
      rod([0,y,z],[0,y+.009,z-.003],i>5?.091:.085,alloy,F.cast,7,.083,true);
    }
    for(const s of [-1,1]){
      rod([s*.073,.348,-.113],[s*.126,.348,-.113],.085,cast,F.cast,10,.072);
      rod([s*.125,.348,-.113],[s*.13,.348,-.113],.057,[.16,.17,.17],F.alloy,8);
      pipe([[s*.047,.799,-.39],[s*.061,.503,-.383],[s*.064,.252,-.265],[s*.069,.225,-.121],[s*.08,.233,.129],[s*.085,.477,.145]],.022,frame,F.cast);
      rod([s*.077,.415,.083],[s*.077,.305,.64],.026,frame,F.alloy,6,.026,true);
      rod([s*.075,.41,.091],[s*.108,.743,.543],.017,frame,F.cast,6,.017,true);
      rod([s*.074,.716,.09],[s*.087,.749,.547],.018,frame,F.cast,6,.018,true);
      const lower=new T.Vector3(s*.093,.325,.566), upper=new T.Vector3(s*.109,.698,.467);
      rod(lower.toArray(),upper.toArray(),.016,chrome,F.chrome,8,.016,true);
      const pts=[];
      for(let i=0;i<=24;i++){
        const t=i/24,a=t*tau*5.5,p=lower.clone().lerp(upper,.17+.71*t);
        pts.push(new T.Vector3(p.x+.029*Math.cos(a),p.y+.0075*Math.sin(a),p.z+.028*Math.sin(a)));
      }
      trim.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),24,.0055,3,false),{color:alloy,finish:F.alloy});
      for(const [y,z] of [[.277,.129],[.427,.456]])
        rod([s*.075,y,z],[s*.208,y,z],.017,rubber,F.rubber,5,.017,true);
    }
    loft([[-.025,.552,.052,.053],[.015,.543,.083,.077],
      [.129,.542,.092,.087],[.197,.558,.069,.062]],black,F.plastic,8,.56);
    rod([0,.63,-.214],[0,.664,-.224],.087,cast,F.cast,8);
    rod([0,.588,-.186],[0,.578,-.11],.037,rubber,F.rubber,8,.032,true);
    rod([0,.578,-.119],[0,.569,-.046],.039,alloy,F.cast,8,.035,true);
    rod([0,.571,-.051],[0,.554,.008],.034,rubber,F.rubber,8,.048,true);
    rod([0,.526,-.086],[0,.608,-.086],.038,[.22,.236,.234],F.cast,8,.032);
    rod([0,.609,-.086],[0,.632,-.086],.031,cast,F.cast,8,.024);
    pipe([[.067,.58,-.239],[.086,.539,-.32],[.089,.336,-.32],[.102,.228,-.247],[.13,.203,-.06],[.147,.246,.24]],.021,[.24,.222,.19],F.alloy);
    pipe([[-.11,.681,-.333],[-.232,.597,-.321],[-.218,.351,-.29],[-.09,.307,-.279],[.09,.307,-.279],[.218,.351,-.29],[.232,.597,-.321],[.11,.681,-.333]],.014,chrome,F.chrome);
    box([-.092,.36,.358],[.048,.089,.572],frame,F.gloss,[.135,0,0]);
    pipe([[-.133,.508,.329],[-.154,.613,.49],[-.152,.611,.705],[-.141,.476,.843],[-.132,.353,.782],[-.128,.343,.501],[-.133,.508,.329]],.009,alloy,F.alloy);
    for(let i=0;i<4;i++)rod([-.143,.366,.524+i*.058],[-.15,.602,.516+i*.058],.0045,alloy,F.alloy,4,.0045,true);
    for(const [s,y,z,tip] of [[1,.327,.073,.248],[-1,.292,.1,-.039],[1,.262,.128,-.059]])
      pipe([[s*.105,y,z],[s*.16,y+.016,z],[s*.171,y+.045,tip],[s*.202,y+.045,tip]],.009,alloy,F.alloy,5);
    pipe([[-.082,.25,.151],[-.233,.038,.216],[-.25,.038,.242]],.012,frame,F.cast);
    box([-.249,.037,.233],[.05,.011,.069],cast,F.cast,[0,0,-.14]);
    pipe([[-.076,.237,.11],[-.078,.187,.324],[.078,.187,.324],[.076,.237,.11]],.012,frame,F.cast);
  }
  rod([.139,.227,.164],[.157,.37,.791],.036,frame,F.alloy,hi?10:4,.049,!hi);
  if(hi) rod([.164,.239,.214],[.182,.359,.742],.037,chrome,F.chrome,8,.041);
  // Bar, controls and optical group turn as one steering assembly.
  // Stations taper back around the instrument pods. The bezel and reflector
  // meet the leading station along the same rounded trapezoid.
  const outline=hi?Array.from({length:16},(_,i)=>{
    const a=tau*(i+.5)/16, v=Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.57;
    return [(.88+.12*v)*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.57,v];
  }):[[1,1],[-1,1],[-.68,-1],[.68,-1]];
  const ring=(z,y,w,h)=>[...outline,outline[0]].map(([u,v])=>[w*u,y+h*v,z+.015*v+.005*u*u]);
  const lip=ring(-.615,.869,.084,.065);
  steering.grid([ring(-.423,.889,.044,.039),...(hi?[ring(-.532,.886,.103,.087),ring(-.608,.87,.096,.077)]:[]),lip],{color,finish:F.gloss});
  const bezel=ring(-.618,.869,.08,.061);
  if(hi)steering.grid([lip,bezel],{color:cast,finish:F.chrome});
  const centre=ring(-.623,.869,.011,.008);
  if(hi){
    steering.grid([bezel,centre],{color:(x,y)=>{
      const r=Math.min(1,Math.hypot(x/.079,(y-.869)/.061));
      const flute=.026*Math.cos(x*157)*Math.sin(r*Math.PI);
      const shade=.12+.33*(1-r*r)+flute;
      return [shade*.96,shade,shade*1.025];
    },finish:F.lamp});
  }
  const lensCap=new T.BufferGeometry();
  lensCap.setAttribute('position',new T.Float32BufferAttribute((hi?centre:lip).slice(0,-1).flat(),3));
  lensCap.setIndex(Array.from({length:outline.length-2},(_,i)=>[0,i+2,i+1]).flat());
  steering.add(lensCap,{color:[.44,.45,.46],finish:F.lamp});
  if(hi){
    const visor=[[-.595,.955,.077],[-.551,.978,.08],[-.523,.983,.076]];
    const rows=visor.map(([z,y,w])=>[[-w,y-.006,z],[0,y+.002,z-.004],[w,y-.006,z]]);
    steering.grid(rows,{color:[.021,.027,.035],finish:F.gloss});
    steering.grid([rows[2],rows[2].map(([x,y,z])=>[x,y-.004,z+.001])],{color:frame});
    steering.grid(rows.map(row=>row.map(([x,y,z])=>[x,y-.004,z])),{color:frame,flip:true});
    // The rear return surrounds the headstock when seen from the saddle.
    const rear=ring(-.423,.889,.044,.039);
    steering.grid([rear,ring(-.424,.889,.015,.015)],{color:frame,flip:true});
  }
  for(const s of [-1,1]){
    if(hi)fork.rod([s*.06,.853,-.412],[s*.068,.85,-.518],.012,frame,F.cast,4,.012,true);
    const grip=[s*.371,1.019,-.369];
    const path=[[0,.884,-.407],[s*.09,.89,-.413],[s*.165,.986,-.459],[s*.245,1.015,-.447],grip];
    if(hi)fork.pipe(path,.011,chrome,F.chrome);
    else fork.rod(path[0],grip,.014,frame,F.cast,3,.014,true);
    if(hi){
      fork.rod([s*.273,1.016,-.426],grip,.018,rubber,F.rubber,8);
      fork.box([s*.254,1.014,-.438],[.043,.047,.046],black);
      fork.pipe([[s*.243,1.019,-.453],[s*.278,1.028,-.489],[s*.358,1.022,-.473]],.006,alloy,F.alloy,5);
      fork.pipe([[s*.23,1.015,-.45],[s*.193,.977,-.417],[s*.113,.848,-.467],[s*.055,.745,-.474]],.004,black,F.rubber,4);
      fork.rod([s*.055,.906,-.532],[s*.055,.976,-.512],.046,black,F.plastic,7,.046,true);
      fork.rod([s*.055,.976,-.512],[s*.055,.98,-.511],.04,[.104,.124,.13],F.lamp,8);
      for(const [b,z,y] of [[fork,-.555,.818],[fixed,.821,.775]]){
        b.rod([s*.067,y,z],[s*.164,y,z],.009,black,F.rubber,5,.009,true);
        const bulb=new T.SphereGeometry(1,6,3).scale(.028,.017,.022);
        const bp=bulb.attributes.position;
        for(let i=0;i<bp.count;i++)bp.setZ(i,bp.getZ(i)+s*.24*bp.getX(i));
        (b===fork?steering:trim).add(bulb.translate(s*.169,y,z),{color:amber,finish:F.lamp});
      }
    }
    fork.rod(hi?[s*.221,1.009,-.445]:[s*.246,.974,-.382],[s*.305,1.154,-.466],.0065,chrome,F.chrome,hi?6:3,.0065,true);
    if(hi){
      pressing(T,steering,[s*.319,1.162,-.466],[[-.013,.047,.022],
        [-.006,.066,.033],[.012,.061,.029],[.011,.056,.025]],
        14,.73,(x,y,z)=>Math.abs(z+.455)<.0001?[.37,.43,.46]:black,F.gloss,s*.23);
    }else{
      steering.add(new T.SphereGeometry(1,3,2).scale(.065,.034,.014)
        .rotateZ(s*.23).translate(s*.319,1.162,-.466),{color:black});
    }
  }
  const sg=steering.geometry().translate(0,0,.449).rotateY(12*Math.PI/180).translate(0,0,-.449);
  // Preserve per-vertex finishes through steering and lean transforms.
  for(const [dst,src] of [[steering.p,'position'],[steering.n,'normal']]){
    const vals=sg.attributes[src].array; for(let i=0;i<vals.length;i++)dst[i]=vals[i];
  }
  trim.merge(steering);
  for(let i=0;i<trim.p.length/3;i++){
    if(trim.u[2*i] !== (F.gloss+.5)/8)continue;
    const sky=Math.max(0,trim.n[3*i+1]);
    for(let k=0;k<3;k++)trim.c[3*i+k]+=[.009,.014,.023][k]*sky;
  }
  const result=finishItem(ctx,'motorcycle',{trim},{w:0,l:0,h:0},detail);
  const g=result.parts[0].geometry;g.rotateZ(8*Math.PI/180);g.computeBoundingBox();
  g.translate(0,-g.boundingBox.min.y,0);g.computeBoundingBox();
  // Seat the three contacts on level paving, blending the small adjustment
  // out over the bottom of each tyre and the end of the stand.
  const pos=g.attributes.position, contact=[Infinity,Infinity,Infinity];
  const zone=z=>z<-.3?0:z>.4?1:2;
  for(let i=0;i<pos.count;i++){
    const k=zone(pos.getZ(i));contact[k]=Math.min(contact[k],pos.getY(i));
  }
  const blendHeight=.12;
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i);
    if(y<blendHeight){
      const foot=contact[zone(pos.getZ(i))];
      const weight=(blendHeight-y)/(blendHeight-foot);
      pos.setY(i,Math.max(0,y-foot*weight));
    }
  }

  g.computeBoundingBox();g.computeBoundingSphere();
  const d=g.boundingBox.getSize(new T.Vector3());result.size={w:d.x,l:d.z,h:d.y};return result;
}
