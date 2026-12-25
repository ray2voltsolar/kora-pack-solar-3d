const hz=30, rad=Math.PI/180, pad=2 // standstill and speed filter in seconds
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi))
const mix = (a, b, f) => a + (b - a) * f
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const ease = f => f * f * (3 - 2 * f)
const seconds = s => Math.max(2, Number.isFinite(s.seconds) ? s.seconds : 2)
const keys = ['x', 'y', 'z', 'yaw', 'pitch']

// Half-weight endpoints centre the box.
function smooth(a,width,dt) {
  const n=a.length, r=Math.round(width/(2*dt))
  const sum = new Float64Array(n+2*r+1)
  for (let pass=0; pass<2; pass++) {
    for (let i=1;i<sum.length;i++) sum[i]=sum[i-1]+a[clamp(i-1-r,0,n-1)]
    for (let i=0;i<n;i++) {
      const h=i+2*r
      a[i]=(sum[h+1]+sum[h]-sum[i+1]-sum[i])/(4*r)
    }
  }
}

function target(points,f,out) {
  const k=clamp(f,0,1)*(points.length-1), i=Math.floor(k)
  const a=points[i], b=points[i+1] || a
  return out.set(mix(a[0],b[0],k-i), mix(a[1],b[1],k-i), mix(a[2],b[2],k-i))
}

// Unit chord turn per metre.
function bendTable(curve,arc,v) {
  const n=arc.length, bend=new Float64Array(n)
  if (!curve) return bend
  const point=v.clone(), dir=v.clone(), prev=v.clone()
  curve.getPoint(0,point)
  for (let i=1;i<n;i++) {
    curve.getPoint(i/(n-1),v)
    dir.subVectors(v,point).normalize()
    const width=arc[i]-arc[Math.max(0,i-2)]
    if (i>1 && width && dir.lengthSq() && prev.lengthSq())
      bend[i-1]=2*dir.distanceTo(prev)/width
    prev.copy(dir)
    point.copy(v)
  }
  // Spread curvature peaks along both neighbouring chords.
  for (const step of [1,-1]) {
    for (let i=step>0?1:n-2; i>=0 && i<n; i+=step) {
      const j=i-step, k=48*Math.floor(Math.min(i,j)/48)
      const radius=Math.max(.5,.02*(arc[k+48]-arc[k]))
      bend[i]=Math.max(bend[i],bend[j]*Math.exp(-Math.abs(arc[i]-arc[j])/(2*radius)))
    }
  }
  return bend
}

export function buildTimeline({ THREE, stops }) {
  if (!stops?.length) throw Error('The tour has no stops.')
  const knots = [], spans = [], v = new THREE.Vector3()
  for (const [i,s] of stops.entries()) {
    const id=s?.id || '#'+(i+1)
    for (const field of ['path','look']) {
      const pts=s?.[field] ?? []
      if (!Array.isArray(pts) || (field==='path' && !pts.length) ||
          [...pts].some(p=>!Array.isArray(p) || p.length!==3 || ![...p].every(Number.isFinite)))
        throw Object.assign(Error('Stop '+id+' has invalid '+field+' coordinates.'),{stop:id})
    }
    let first
    for (const point of s.path) {
      v.fromArray(point)
      if (!knots.length || v.distanceTo(knots.at(-1))>.05) knots.push(v.clone())
      first ??= 48*(knots.length-1)
    }
    spans.push({first,last:48*(knots.length-1),sec:seconds(s)})
  }
  const curve=knots.length>1 ? new THREE.CatmullRomCurve3(knots) : null
  if (curve) curve.arcLengthDivisions = 48*(knots.length-1)
  const arc = curve?.getLengths() || [0], length = arc.at(-1)
  const bends=bendTable(curve,arc,v), times=[pad], metres=[0]
  function pace(first,last,start,sec) {
    if (first===last) {times.push(start+sec); metres.push(arc[last]); return}
    const mean=(arc[last]-arc[first])/sec, limit=clamp(.3*mean,.8,4)
    const cost=bends.subarray(first,last+1).map(k=>Math.sqrt(k/limit))
    // Bisect cruise seconds per metre.
    function integrate(cruise,save) {
      let t=0, prev=Math.max(cost[0],cruise)
      for (let i=first+1;i<=last;i++) {
        const next=Math.max(cost[i-first],cruise)
        t+=(arc[i]-arc[i-1])*(prev+next)/2
        if (save) {times.push(start+t*save); metres.push(arc[i])}
        prev=next
      }
      return t
    }
    let lo=0, hi=1/mean
    if (integrate(0)<sec) for (let k=0;k<23;k++) {
      const mid=(lo+hi)/2
      if (integrate(mid)>sec) hi=mid
      else lo=mid
    }
    integrate(lo,sec/integrate(lo))
  }
  let duration=pad, prevSpeed=0
  const rows = spans.map((p,i) => {
    const {id,title,caption,still=.5} = stops[i]
    p.a=arc[p.first]; p.b=arc[p.last]
    const speed = (p.b-p.a)/p.sec, gap = p.a-metres.at(-1)
    const start = duration
    p.move = start + (gap ? clamp(gap/Math.max(speed,prevSpeed,1.4),1,8) : 0)
    if (gap) pace(spans[i-1].last,p.first,start,p.move-start)
    pace(p.first,p.last,p.move,p.sec)
    prevSpeed = speed
    duration = p.move+p.sec
    const end = duration + (i === stops.length-1 ? pad : 0)
    return {id,title,caption,start:i ? start : 0,end,jump:i ? p.move+1 : 0,
      still:still === 1 ? end : p.move+p.sec*clamp(still,0,1)}
  })
  duration += pad
  times.push(Infinity); metres.push(length)
  function indexAt(t) {
    let i=rows.length-1
    while (i>0 && !(t>=rows[i].start)) i--
    return i
  }
  const n = Math.ceil(duration*hz)+1, dt = duration/(n-1)
  const dist = new Float64Array(n)
  let station=0
  for (let i=0; i<n; i++) {
    const t=i*dt
    while (times[station+1]<=t) station++
    const next=station+1
    dist[i]=mix(metres[station],metres[next],
      clamp((t-times[station])/(times[next]-times[station]),0,1))
  }
  smooth(dist,pad,dt)
  // Settle filter tails at dwell stops.
  for (const p of spans) if (p.first===p.last) {
    const end=p.move+p.sec
    for (let i=Math.max(0,Math.ceil((p.move-pad)/dt)); i<n && i*dt<end+pad;i++) {
      const f=clamp(Math.max(p.move-i*dt,i*dt-end)/pad,0,1)
      dist[i]=mix(p.a,dist[i],ease(f))
    }
  }
  const tables = keys.map((_,k) => k<3 ? new Float32Array(n) : new Float64Array(n))
  const [x,y,z,yaw,pitch]=tables
  for (let i=0; i<n; i++) {
    if (curve) curve.getPointAt(clamp(dist[i]/length,0,1),v)
    else v.copy(knots[0])
    x[i]=v.x; y[i]=v.y; z[i]=v.z
  }
  for (const [k,a] of [x,y,z].entries()) {
    smooth(a,.4,dt)
    a.fill(knots[0][keys[k]],0,3)
    a.fill(knots.at(-1)[keys[k]],n-3)
  }
  const tangent = curve?.getTangentAt(1) || new THREE.Vector3(0,0,-1)
  let heading = 0
  for (let i=0; i<n; i++) {
    const t=i*dt, j=indexAt(t), p=spans[j], look=stops[j].look, ahead=dist[i]+7
    if (look?.length) target(look,(t-p.move)/p.sec,v)
    else if (ahead>=length) v.copy(knots.at(-1)).addScaledVector(tangent,ahead-length)
    else curve.getPointAt(ahead/length,v)
    const dx=v.x-x[i], dy=v.y-y[i], dz=v.z-z[i], flat=Math.hypot(dx,dz)
    if (Math.hypot(flat,dy)>=.3 && flat>1e-4*Math.max(1,Math.abs(dy)))
      heading += wrap(Math.atan2(-dx,-dz)-heading)
    yaw[i]=heading
    pitch[i]=clamp(Math.atan2(dy,flat),-75*rad,75*rad)
  }
  const wanted=[yaw.slice(),pitch.slice()]
  for (const a of [yaw,pitch]) {
    const step=(a===yaw ? 45 : 28)*rad*dt, forward=a.slice()
    for (let i=1;i<n;i++) forward[i]=clamp(a[i],forward[i-1]-step,forward[i-1]+step)
    let back=a[n-1]
    for (let i=n-1;i>=0;i--) {
      back=clamp(a[i],back-step,back+step)
      a[i]=(back+forward[i])/2
    }
    smooth(a,.9,dt)
  }
  function sample(t,out) {
    t=clamp(t||0,0,duration)
    for (let k=0;k<5;k++) {
      const f=Math.min(n-1,(t+(k>=3 ? .35 : 0))/dt), i=Math.floor(f), a=tables[k]
      out[keys[k]]=mix(a[i],a[Math.min(i+1,n-1)],f-i)
    }
    return out
  }
  // Land once the turn settles.
  for (let i=1,q={}; i<rows.length; i++) {
    const row=rows[i], middle=(spans[i].move+row.end)/2
    for (; row.jump<middle; row.jump+=.1) {
      const k=Math.min(n-1,Math.round(row.jump/dt))
      sample(row.jump,q)
      if (Math.hypot(wanted[0][k]-q.yaw,wanted[1][k]-q.pitch)<12*rad) break
    }
    row.jump=Math.min(row.jump,middle)
  }
  return {duration,stops:rows,indexAt,sample}
}

export function createPlayer({timeline,reducedMotion=()=>false}) {
  let t=0,state='paused',ramp=0,held=false,dirty=true
  let yaw=0,pitch=0,fade=1,base=0
  const pose={}, next={}
  function settle(value) {
    state=value; yaw*=ease(fade); pitch*=ease(fade); fade=1
  }
  function restart() {
    t=yaw=pitch=ramp=0
    state='playing'; fade=1
  }
  return {
    pose,get t(){return t},get index(){return timeline.indexAt(t)},get state(){return state},
    restart, play(){
      if (state==='ended') return restart()
      if (state==='playing') return
      state='playing'; yaw=wrap(yaw); fade=1
    },
    pause(){
      if (state==='playing') settle('paused')
    },
    seek(v){
      t=clamp(v||0,0,timeline.duration); yaw=pitch=0; dirty=true
      if (state==='ended') state='paused'
    },
    hold(on){held=on},
    look(dYaw,dPitch){
      if (state==='playing') return
      yaw+=dYaw; pitch=clamp(pitch+dPitch,-80*rad-base,80*rad-base)
    },
    update(dt){
      dt=Number.isFinite(dt) ? clamp(dt,0,.1) : 0
      const reduced=reducedMotion(), playing=state==='playing'
      if (!held) {
        ramp=reduced ? +playing : clamp(ramp+dt*(playing ? 1/.7 : -2),0,1)
        t=Math.min(timeline.duration,t+dt*ease(ramp))
        if (t===timeline.duration && (playing || ramp)) {settle('ended'); ramp=0}
      }
      if (state==='playing') fade=reduced ? 0 : Math.max(0,fade-dt/.8)
      if (reduced && state==='playing') yaw=pitch=0
      timeline.sample(reduced ? timeline.stops[timeline.indexAt(t)].still : t,next)
      base=next.pitch
      next.yaw+=yaw*ease(fade)
      next.pitch=clamp(base+pitch*ease(fade),-80*rad,80*rad)
      let changed=dirty
      for (let k=0;k<5;k++) if (Math.abs(next[keys[k]]-pose[keys[k]])>1e-6) changed=true
      if (changed) Object.assign(pose,next)
      dirty=false
      return changed
    }
  }
}

export function checkStops({THREE,stops,colliders=[],groundHeightAt=()=>0}) {
  const result=[], ids=new Set(), fmt=(v,n=1)=>v.toFixed(n)
  const add=(stop,level,message)=>result.push({stop,level,message})
  for (const [i,s] of (stops || []).entries()) {
    const id=s?.id || '#'+(i+1)
    if (!s?.id || ids.has(id)) add(id,'error','The stop id is missing or repeated.')
    ids.add(id)
    for (const key of ['title','caption']) if (!s?.[key]?.trim()) add(id,'error','The stop is missing its '+key+'.')
  }
  let tour
  try { tour=buildTimeline({THREE,stops}) }
  catch (e) { add(e.stop || '', 'error', e.message); return result }
  const a={}, v=new THREE.Vector3(), b=v.clone()
  tour.stops.forEach((row,j)=>{
    const s=stops[j], worst=new Map()
    const warn=message=>add(row.id,'warning',message)
    function report(kind,value,message,error=false) {
      if (!(worst.get(kind)?.value>=value)) worst.set(kind,{value,message,error})
    }
    if (j) {
      const gap=v.fromArray(s.path[0]).distanceTo(b.fromArray(stops[j-1].path.at(-1)))
      if (gap>.05) warn(`Gap travel covers ${fmt(gap,2)} m starting at ${fmt(row.start)} s.`)
    }
    const read=(s.title+' '+s.caption).trim().split(/\s+/).length/2.6+1, sec=seconds(s)
    if (read>sec) warn(`The caption needs ${fmt(read)} s to read, but the stop lasts ${fmt(sec)} s.`)
    tour.sample(row.still,a)
    if (s.look?.length) {
      target(s.look,s.still??.5,v).sub(a)
      b.setFromSphericalCoords(1,Math.PI/2-a.pitch,a.yaw+Math.PI)
      const angle=v.lengthSq() ? b.angleTo(v)/rad : 0
      if (angle>20) warn(`The view is ${fmt(angle)} degrees away from the look point in the still picture at ${fmt(row.still)} s. Allow more time for the turn.`)
    }
    const count=Math.ceil((row.end-row.start)*hz), dt=(row.end-row.start)/count
    const before=v.clone(), after=v.clone()
    for (let i=0;i<=count;i++) {
      const t=row.start+i*dt
      tour.sample(t,a)
      const height=a.y-groundHeightAt(a.x,a.z)
      const time=fmt(t)+' s'
      if (height<.4) report('Ground',-height,`Ground clearance is ${fmt(height,2)} m at ${time}. Allow at least 0.40 m.`,true)
      tour.sample(t-.1,before)
      tour.sample(t+.1,after)
      const accel=100*before.add(after).sub(a).sub(a).length()
      if (accel>(height<4?4:9)) report('Harsh movement',accel,
        `The camera changes its movement too sharply at ${time} (${fmt(accel)} m/s2). Use a wider arc or more seconds.`)
      if (i) {
        const speed=b.distanceTo(a)/dt
        if (speed>(height<4?5:20)) report('Speed',speed,
          `The camera moves at ${fmt(speed)} m/s at ${time}. Keep within ${height<4?5:20} m/s.`)
      }
      b.copy(a)
      for (const c of colliders) {
        const dx=a.x-c.cx,dz=a.z-c.cz,cos=Math.cos(c.angle||0),sin=Math.sin(c.angle||0)
        const depth=Math.min(c.hx+.25-Math.abs(dx*cos-dz*sin),
          c.hz+.25-Math.abs(dx*sin+dz*cos),a.y-(c.y0??-Infinity)+.25,
          (c.y1??Infinity)-a.y+.25)
        if (depth>0) report('Collider',depth,
          `Collider clearance is ${fmt(.25-depth,2)} m at ${time}. Allow at least 0.25 m.`,true)
      }
    }
    for (const f of worst.values()) add(row.id,f.error?'error':'warning',f.message)
  })
  return result
}
