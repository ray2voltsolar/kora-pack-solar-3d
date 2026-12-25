import {FINISH as F} from './vehicles-mats.js';
import {steps,mix,surface} from './vehicles-cars-shape.js';
const rubber=[.018,.019,.021],well=[.012,.014,.016],alloy=[.46,.49,.51], lip=[.63,.66,.68];
export function fitWheels({s,item,trim,high}){
  const sal=item==='saloon',suv=item==='suv',r=s.tyre,R=s.rim;
  for(const z of s.wheels)for(const side of [-1,1]){
    const outer=s.width/2-.025, n=high?36:12;
    const at=(rad,offset,theta)=>[side*(outer+offset),r+rad*Math.cos(theta),z+rad*Math.sin(theta)];
    function turn(profile,color,finish,reverse=false,segments=n){
      surface(trim,profile.map(([rad,x])=>steps(segments).map(t=>at(rad,x,t*2*Math.PI))),color,finish,(side<0)!==reverse);
    }
    function disc(rad,x,segments,col,finish,back=false){
      const normal=back?-side:side;
      const first=trim.p.length/3;
      for(let i=-1;i<segments;i++){
        trim.p.push(...at(i<0?0:rad,x,2*Math.PI*i/segments));trim.n.push(normal,0,0);
        trim.c.push(...col);trim.u.push((finish+.5)/8,.5);
      }
      for(let i=0;i<segments;i++){
        const a=first+1+i,b=first+1+(i+1)%segments;
        trim.i.push(first,normal>0?a:b,normal>0?b:a);
      }
    }
    const tyreStart=trim.c.length;
    turn(high?[[R,-.008],[R+.006,-.004],[R+.008,-.004],[r,-.030],[r,-s.tread+.018]]:
      [[r,-.014],[r,-s.tread]],rubber,F.rubber);
    
    if(!high){
      disc(r,-.014,12,rubber,F.rubber);
      disc(R,-.012,10,[.32,.34,.35],F.alloy);
      continue;
    }
    // A continuous bead and machined lip nest into the tyre shoulder.
    for(let i=tyreStart+3*37;i<tyreStart+6*37;i++)trim.c[i]=.076;
    turn([[R*.91,-.019],[R*.95,-.003],[R+.003,-.004]],lip,F.alloy,false,32);
    turn([[R*.91,-.061],[R*.91,-.019]],well,F.cast,false,32);
    disc(R*.94,-.061,16,well,F.cast);
    disc(R*.62,-.047,20,[.21,.22,.225],F.cast);
    const count=sal?5:suv?6:8;
    for(let i=0;i<count;i++)for(const branch of (sal?[-1,1]:[1])){
      const theta=2*Math.PI*i/count;
      const rows=[[.19,.19,sal?.17:.36,-.013],[.55,.13,sal?.093:suv?.25:.27,-.016],
        [.979,.17,sal?.071:suv?.17:.20,-.005]].map(([rad,sweep,half,x])=>
        [[-1,-.016],[-.86,0],[.86,0],[1,-.016]].map(([u,depth])=>
          at(R*rad,x+depth,theta+branch*sweep+half*u)));
      const first=trim.c.length;
      surface(trim,rows,alloy,F.alloy,side<0);
      for(let k=first;k<trim.c.length;k+=3){
        const wall=((k-first)/3)%4;
        if(wall===0 || wall===3)for(let j=0;j<3;j++)trim.c[k+j]*=.36;
      }
    }
    if(!sal && !suv)turn([[R*.71,-.011],[R*.78,-.004],[R*.955,-.005]],alloy,F.alloy,false,32);
    turn([[R*.207,-.006],[R*.246,-.008],[R*.29,-.015]],alloy,F.alloy,false,16);
    disc(R*.209,-.006,16,lip,F.alloy);
  }
}

export function dressEnds({s,item,trim,high,base,endPoint,belt,first,last,range}){
  const sal=item==='saloon', suv=item==='suv';
  for(const rear of [false,true]){
    const h=belt(rear?last:first)-s.sill;
    // Profiles give lower and upper edges in the local bumper section.
    function island(points,color,finish,offset,side=1,bag=trim,levels=1){
      const samples=[];
      for(let i=0;i<points.length;i++){
        if(i){
          const last=points[i-1],curr=points[i];
          const n=high?14:3;
          for(let k=Math.floor(last[0]*n)+1;k<curr[0]*n-1e-6;k++){
            const t=(k/n-last[0])/(curr[0]-last[0]);
            if(t>1e-6)samples.push(last.map((v,j)=>mix(v,curr[j],t)));
          }
        }
        samples.push(points[i]);
      }
      const rows=steps(levels).map(t=>samples.map(([u,lo,hi])=>endPoint(rear,u*side,s.sill+h*mix(lo,hi,t),offset)));
      surface(bag,rows,color,finish,rear!==(side<0));
    }
    function full(points,...args){
      island([...points.slice(1).reverse().map(([u,a,b])=>[-u,a,b]),...points],...args);
    }
    const dark=[.014,.019,.022],brushed=[.42,.45,.46],silver=[.32,.40,.45];
    // Each optical unit is one swept lens. Parallel slices give the blunt
    // ends a finite radius while the centre of the lens rises into the wing.
    function lamp(back,side){
      const start=back?(sal?.40:.58):(sal?.45:suv?.548:.52);
      const end=back?.985:.975;
      const sections=steps(high?(back?12:16):4).map(v=>{
        const t=(1-Math.cos(Math.PI*v))/2;
        const u=mix(start,end,t);
        const mid=back?(sal?.77+.06*t:.735+.07*t):suv?.731+.063*t:.72+.17*t-.025*Math.sin(t*Math.PI);
        const radius=(back?(sal?.096:.235):sal?.115:suv?.172:.108)*
          (.036+.964*Math.sin(Math.PI*v)**(suv?.34:.83))*(1-(suv?.09:.22)*t);
        return [u,mid-radius,mid+radius];
      });
      if(back && (sal || !suv)){
        const shape=sal?[[.39,.81,.82],[.418,.69,.86],[.47,.66,.86],[.81,.65,.86],[.95,.69,.86],[.979,.74,.844]]:
          [[.694,.555,.86],[.715,.525,.89],[.753,.48,.935],[.881,.48,.949],[.955,.54,.916],[.977,.61,.875]];
        sections.splice(0,sections.length,...shape);
      }
      if(!back && sal){
        sections.forEach((p,i)=>{
          const t=i/(sections.length-1);
          p[2]=.813+.101*t+.027*Math.sin(t*Math.PI);
          p[1]=p[2]-(.020+.232*Math.min(1,t*10+.70)*(1-t**3));
        });
      }
      if(back && high){
        // Insert every bumper meridian before fitting a flush lens to the corner.
        for(let u=Math.ceil(sections[0][0]*14)/14;u<sections.at(-1)[0];u+=1/14){
          const j=sections.findIndex(p=>p[0]>=u);
          if(j<=0 || Math.abs(sections[j][0]-u)<1e-5)continue;
          const a=sections[j-1],b=sections[j];
          sections.splice(j,0,a.map((v,k)=>mix(v,b[k],(u-a[0])/(b[0]-a[0]))));
        }
        const levels=[0,.26,.30,!sal?.49:.38,!sal?.53:.42,.78,1];
        const rows=levels.map(t=>sections.map(([u,lo,hi])=>
          endPoint(true,u*side,s.sill+h*(t===.78?Math.min(hi-.001,Math.max(mix(lo,hi,.56),.81)):mix(lo,hi,t)),suv?.010:.004)));
        const first=trim.c.length;
        surface(trim,rows,[.21,.008,.014],F.lamp,side>0);
        const clear=!sal?[.34,.36,.36]:[.49,.028,.035];
        const tones=[[.115,.005,.011],[.24,.008,.013],clear,clear,[.22,.007,.014],[.36,.013,.022],[.13,.004,.009]];
        for(let row=0;row<rows.length;row++)for(let j=0;j<sections.length;j++){
          const k=first+3*(row*sections.length+j);
          for(let c=0;c<3;c++)trim.c[k+c]=tones[row][c]*(.84+.16*Math.sin(Math.PI*j/(sections.length-1)));
        }
        return;
      }
      const lensStart=trim.c.length;
      island(sections,back?(high?[.21,.008,.014]:[.27,.011,.015]):high?[.041,.052,.058]:[.085,.10,.107],F.lamp,high?.008:.016,side,trim,high?(suv?3:2):1);
      if(!high)return;
      // Tint the optical chamber along its depth. The upper brow shadows the
      // reflectors, while the bottom of the lens catches the pale road.
      const levels=suv?3:2, columns=(trim.c.length-lensStart)/(3*(levels+1));
      for(let k=lensStart;k<trim.c.length;k+=3){
        const index=(k-lensStart)/3,t=Math.floor(index/columns)/levels,u=(index%columns)/(columns-1);
        const shine=(back?.78:.76)+.45*Math.cos(Math.PI*t)+.43*Math.exp(-((u-.42)**2)/.026);
        for(let j=0;j<3;j++)trim.c[k+j]*=shine;
      }
      const stripe=(points,lo,hi,col,off)=>island(points.map(([u,a,b])=>
        [u,mix(a,b,lo),mix(a,b,hi)]),col,F.lamp,off,side);
      const field=sections.slice(2,-2);
      stripe(field,sal?.88:.115,sal?.978:.184,[.76,.80,.83],.015);
      if(sal)stripe(sections,.19,.70,[.25,.28,.31],.012);
      // Stamped reflector facets separated by dark partitions.
      for(const [a,b] of [[5,8],[9,12],[13,16]]){
        const facet=sections.slice(a,b+1).map(([u,lo,hi],i)=>{
          const t=i/(b-a),arc=Math.sin(t*Math.PI);
          return [u,mix(lo,hi,.32+.20*t-.08*arc),mix(lo,hi,.36+.23*t+.27*arc)];
        });
        island(facet,[.31,.33,.34],F.chrome,.013,side);
      }
      for(const u of (sal?[.59,.73]:[.66])){
        const y=suv?.75:.720+.168*(u-start)/(end-start), r=suv?.043:sal?.039:.031;
        const dome=range(.05,Math.PI-.05,10).map(a=>[u-r*Math.cos(a),y-r*1.3*Math.sin(a),y+r*1.3*Math.sin(a)]);
        island(dome,[.33,.35,.36],F.lamp,.017,side);
        const first=trim.c.length;
        island(dome.map(([v,a,b])=>[mix(u,v,.88),mix(y,a,.88),mix(y,b,.88)]),[.039,.047,.052],F.gloss,.020,side);
        for(let k=first;k<trim.c.length;k+=3){
          const i=(k-first)/3%11, f=.67+.86*Math.exp(-((i-7)**2)/3);
          for(let j=0;j<3;j++)trim.c[k+j]*=f;
        }
      }
    }
    if(suv){
      full(range(0,1,high?8:3).map(u=>[u,.001,.13/h]),[.037,.04,.042],F.plastic,.012,1,trim,high?2:1);
      if(high)full([[0,.025,.12],[.38,.025,.12],[.55,.057,.109]],[.38,.40,.40],F.alloy,.020);
      if(rear && high)full([[0,.169,.195],[.49,.169,.195],[.76,.184,.211]],[.062,.065,.067],F.rubber,.020);
    }
    if(!rear){
      const grille=sal?[]:
        suv?[[0,.41,.945],[.39,.42,.945],[.49,.46,.941],[.53,.506,.927],[.548,.565,.907],[.55,.62,.877]]:
        [[0,.64,.79],[.36,.67,.82],[.49,.75,.855],[.52,.815,.843]];
      if(sal){
        // Rounded trapezoid in physical face coordinates. Its flanks slope
        // inward by 90 mm between the top and bottom blade.
        const span=endPoint(false,.5,s.sill+h*.72)[0]/.5;
        const yTop=.853, yBottom=yTop-.210/h;
        for(const [x,low,top] of [[0,0,0],[.338,0,0],[.361,.004,0],[.38,.018,0],
          [.40,.053,0],[.42,.095,0],[.442,.147,.006],[.454,.169,.018],[.46,.182,.032]]){
          grille.push([x/span,yBottom+low/h,yTop-top/h]);
        }
      }
      full(grille,high?brushed:dark,F.chrome,high?.009:.027,1,trim,suv && high?3:1);
      if(!high){
        const blade=grille.filter((_,i)=>i<grille.length-1).map(([u,a,b])=>[u*.87,mix(a,b,.48),mix(a,b,.57)]);
        full(blade,brushed,F.alloy,.033);
      }
      if(high){
        const inset=grille.map(([u,a,b])=>[u*(sal?.978:.993),mix(a,b,sal?.048:.017),mix(a,b,sal?.952:.983)]);
        full(inset,dark,F.gloss,.012,1,trim,suv?3:2);
        if(sal)for(const u of range(-.323,.323,17)){
          island([[u-.0025,.563,.810],[u+.0025,.563,.810]],[.038,.045,.047],F.cast,.014,1,trim,2);
        }
        for(const t of (suv?[.23,.50,.77]:sal?[.33,.68]:[.58])){
          if(sal){
            const center=mix(inset[0][1],inset[0][2],t);
            const blade=[];
            for(const [u,a,b] of inset){
              if(b<center || a>center)break;
              blade.push([u,Math.max(a,center-.011/h),Math.min(b,center+.011/h)]);
            }
            const next=inset[blade.length],prev=inset[blade.length-1];
            if(next)blade.push([mix(prev[0],next[0],(center-prev[1])/(next[1]-prev[1])),center-.001,center+.001]);
            full(blade,brushed,F.chrome,.017);
          }else full(inset.map(([u,a,b])=>[u*.96,mix(a,b,t)-.014,mix(a,b,t)+.016]),brushed,F.chrome,.016);
        }

      }
      full(sal?[[0,.135,.247],[.23,.14,.248],[.349,.18,.228]]:
        suv?[[0,.14,.31],[.44,.143,.314],[.60,.20,.30]]:
        [[0,.115,.515],[.39,.141,.50],[.60,.20,.42],[.65,.32,.38]],dark,F.plastic,.010,1,trim,high?3:1);
      if(high){
        const path=range(0,sal?.92:.83,12).map(u=>{
          const y=.107+.025*Math.exp(-((u-.38)**2)/.012)+.089*(u/.92)**6;
          return [u,y,y+.015];
        });
        if(!suv)full(path,sal?brushed:suv?[.46,.48,.48]:base,suv?F.alloy:F.chrome,.017);
        if(!sal && !suv){
          for(const y of [.20,.30,.40])full([[0,y,y+.012],[.33,y+.008,y+.020],[.50,y+.025,y+.037]],[.071,.076,.078],F.cast,.017);
          full([[0,.078,.112],[.40,.086,.125],[.64,.143,.177]],base,F.gloss,.019);
        }
      }
      for(const side of [-1,1]){
        lamp(false,side);
        const intake=sal?range(.012,Math.PI-.012,high?14:4).map(a=>{
          const t=(1-Math.cos(a))/2, mid=.20+.089*t, h=.116*Math.sin(a)**.64;
          return [.426+.455*t,mid-h*.58,mid+h*(.60+.57*t)];
        }):[[.68,.21,.31],[.76,.174,.387],[.90,.19,.399],[.954,.23,.346]];
        if(high || sal)island(intake,dark,F.plastic,.012,side);
        if(high && sal){
          island(intake.map(([u,a,b])=>[u,mix(a,b,.12),mix(a,b,.20)]),[.078,.088,.092],F.alloy,.019,side);
          island(intake.map(([u,a,b])=>[u,mix(a,b,.63),mix(a,b,.70)]),[.047,.053,.056],F.cast,.018,side);
        }
        if(suv && high)for(const [rad,col,offset] of [[1,[.035,.043,.048],.017],[.40,silver,.020]]){
          island(range(-.99,.99,8).map(k=>[.826+k*.055*rad,.282-.085*rad*Math.sqrt(1-k*k),.282+.085*rad*Math.sqrt(1-k*k)]),col,F.lamp,offset,side);
        }
      }
    } else {
      const recess=range(0,Math.PI/2-.006,high?8:3).map(a=>{
        const h=.079*Math.cos(a)**.30;
        return [.225*Math.sin(a)**.30,.55-h,.55+h];
      });
      if(high)full(recess,base.map(v=>v*.72),F.gloss,.006);
      if(high)full(recess.map(([u,a,b])=>[u*.978,mix(a,b,.09),mix(a,b,.90)]),base.map(v=>v*.91),F.gloss,.0045);
      if(high){
        const bridge=sal?[[0,.753,.753+.014/h],[.398,.753,.753+.014/h]]:
          [[0,.658,.676],[.40,.661,.679],[.60,.696,.714]];
        full(bridge,brushed,F.chrome,.014);
      }
      for(const side of [-1,1]){
        lamp(true,side);
      }
      if(!suv)full([[0,.045,.212],[.62,.06,.215],[.91,.103,.252],[.98,.145,.219]],dark,F.plastic,.012,1,trim,high?2:1);
      
      if(!sal || !high)continue;
      for(const side of [-1,1]){
        const outline=range(.018,Math.PI-.018,6).map(a=>{
          const x=.669-.119*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.52;
          const r=.044*Math.sin(a)**.52;
          return [x,.132-r,.132+r];
        });
        island(outline,lip,F.chrome,.018,side);
        island(outline.map(([u,a,b])=>[mix(.669,u,.89),mix(.132,a,.72),mix(.132,b,.72)]),well,F.cast,.021,side);
      }
    }
  }
}
