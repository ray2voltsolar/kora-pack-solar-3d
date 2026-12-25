// Plan geometry is in three.js world X/Z, in metres.
const EPS = 1e-9;
const SEAM = 0.02;
const STEP = 0.07;
const flatFloor = () => 0;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
const cross = (x, z, u, v) => x * v - z * u;
const turns = [15, -15, 30, -30, 45, -45, 60, -60, 75, -75].map(deg => {
  const a = deg * Math.PI / 180;
  return [Math.cos(a) ** 2, Math.sin(a) * Math.cos(a)];
});

function isPoint(p) {
  return Array.isArray(p) ? typeof p[0] === 'number' : p != null && 'x' in Object(p);
}

export function normalisePolygons(input) {
  if (!Array.isArray(input)) return [];
  const result = [];
  for (const ring of isPoint(input[0]) ? [input] : input) {
    if (!Array.isArray(ring)) continue;
    const poly = [];
    for (const p of ring) {
      if (!isPoint(p)) continue;
      const x = Array.isArray(p) ? p[0] : p.x;
      const z = Array.isArray(p) ? p[p.length >= 3 ? 2 : 1] : p.z;
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      const last = poly[poly.length - 1];
      if (!last || last[0] !== x || last[1] !== z) poly.push([x, z]);
    }
    if (poly.length < 3) continue;
    const [ox, oz] = poly[0];
    const last = poly[poly.length - 1];
    if (last[0] === ox && last[1] === oz) poly.pop();
    let area = 0;
    for (let i = 1; i + 1 < poly.length; ++i) {
      area += cross(poly[i][0]-ox, poly[i][1]-oz, poly[i+1][0]-ox, poly[i+1][1]-oz);
    }
    if (Math.abs(area) > EPS * EPS) result.push(area < 0 ? poly.reverse() : poly);
  }
  return result;
}

export function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax=poly[j][0], az=poly[j][1], bx=poly[i][0], bz=poly[i][1];
    if (x >= Math.min(ax,bx)-EPS && x <= Math.max(ax,bx)+EPS &&
        z >= Math.min(az,bz)-EPS && z <= Math.max(az,bz)+EPS &&
        Math.abs(cross(x-ax,z-az,bx-ax,bz-az)) <= EPS * Math.hypot(bx-ax,bz-az)) return true;
    if ((az > z) !== (bz > z) && x < ax + (z-az)*(bx-ax)/(bz-az)) inside = !inside;
  }
  return inside;
}

function segment(ax, az, bx, bz) {
  const dx = bx-ax, dz = bz-az, len = Math.hypot(dx,dz);
  return { ax, az, bx, bz, dx, dz, len, ux: dx/len, uz: dz/len,
    minX: Math.min(ax,bx), maxX: Math.max(ax,bx), minZ: Math.min(az,bz), maxZ: Math.max(az,bz) };
}

function edges(poly) {
  return poly.map(([x,z],i) => segment(x,z,...poly[(i+1)%poly.length]));
}

function nearby(a,b,pad) {
  return a.maxX+pad >= b.minX && b.maxX+pad >= a.minX &&
    a.maxZ+pad >= b.minZ && b.maxZ+pad >= a.minZ;
}

function along(e,x,z) { return (x-e.ax)*e.ux + (z-e.az)*e.uz; }
function side(e,x,z) { return cross(e.ux,e.uz,x-e.ax,z-e.az); }
function nearPoint(e,x,z,r) {
  return x >= e.minX-r && x <= e.maxX+r && z >= e.minZ-r && z <= e.maxZ+r;
}

// Fill only the facing portions of edges separated by a construction tolerance.
// This also gives contains() a real footprint inside a narrow seam.
function seamBridge(a,b) {
  if (a.ux*b.ux+a.uz*b.uz >= -EPS || !nearby(a,b,SEAM+EPS)) return;
  const start = along(a,b.ax,b.az), end = along(a,b.bx,b.bz);
  const d0 = -side(a,b.ax,b.az), d1 = -side(a,b.bx,b.bz);
  let lo = Math.max(0,end), hi = Math.min(a.len,start);
  const slope = (d1-d0)/(end-start);
  if (Math.abs(slope) > EPS) {
    const t0 = start-d0/slope, t1 = start+(SEAM-d0)/slope;
    lo = Math.max(lo,Math.min(t0,t1));
    hi = Math.min(hi,Math.max(t0,t1));
  } else if (d0 < -EPS || d0 > SEAM+EPS) return;
  if (hi-lo <= EPS) return;
  const depth = t => Math.max(0,d0+(t-start)*slope);
  if (Math.max(depth(lo),depth(hi)) <= EPS) return;
  const pt = (t,d) => [a.ax+t*a.ux+d*a.uz,a.az+t*a.uz-d*a.ux];
  return normalisePolygons([pt(lo,0),pt(lo,depth(lo)),pt(hi,depth(hi)),pt(hi,0)])[0];
}

function unionGeometry(polys) {
  const groups = polys.map(edges);
  const initial = groups.length;
  for (let i = 0; i < initial; ++i) for (let j = 0; j < i; ++j) {
    for (const a of groups[i]) for (const b of groups[j]) {
      const bridge = seamBridge(a,b);
      if (bridge) { polys.push(bridge); groups.push(edges(bridge)); }
    }
  }
  const boundary = [];
  for (let i = 0; i < groups.length; ++i) for (const a of groups[i]) {
    const cuts = [0,a.len];
    for (let j = 0; j < groups.length; ++j) if (j !== i) for (const b of groups[j]) {
      if (!nearby(a,b,SEAM)) continue;
      const det = cross(a.ux,a.uz,b.ux,b.uz);
      if (Math.abs(det) > EPS) {
        const t = cross(b.ax-a.ax,b.az-a.az,b.ux,b.uz)/det;
        const u = cross(b.ax-a.ax,b.az-a.az,a.ux,a.uz)/det;
        if (u >= -EPS && u <= b.len+EPS && t > 0 && t < a.len) cuts.push(t);
      }
      if (Math.abs(side(a,b.ax,b.az)) <= SEAM+EPS) cuts.push(clamp(along(a,b.ax,b.az),0,a.len));
    }
    cuts.sort((x,y) => x-y);
    for (let k = 1; k < cuts.length; ++k) {
      const l = cuts[k-1], h = cuts[k];
      if (h-l <= EPS) continue;
      const t = (l+h)/2;
      // Gaps are already filled. A tiny probe preserves thin exposed slivers.
      const x = a.ax+t*a.ux+a.uz*1e-7, z = a.az+t*a.uz-a.ux*1e-7;
      if (polys.some((p,j) => i !== j && pointInPolygon(x,z,p))) continue;
      boundary.push(segment(a.ax+l*a.ux,a.az+l*a.uz,a.ax+h*a.ux,a.az+h*a.uz));
    }
  }
  return boundary;
}

export function createWalkSpace({ polygons, colliders = [], heightAt = flatFloor,
    level = 'ground', radius = 0.30, margin = 0.15, bodyHeight = 1.75,
    stepHeight = 0.25, maxClimb = 0.35 }) {
  const polys = normalisePolygons(polygons);
  const empty = !polys.length;
  const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const poly of polys) for (const [x,z] of poly) {
    bounds.minX = Math.min(x,bounds.minX); bounds.maxX = Math.max(x,bounds.maxX);
    bounds.minZ = Math.min(z,bounds.minZ); bounds.maxZ = Math.max(z,bounds.maxZ);
  }
  if (empty) bounds.minX = bounds.maxX = bounds.minZ = bounds.maxZ = 0;
  const centre = [(bounds.minX+bounds.maxX)/2,(bounds.minZ+bounds.maxZ)/2];
  const boundary = unionGeometry(polys);
  function contains(x,z) {
    if (!nearPoint(bounds,x,z,EPS)) return false;
    for (let i = 0; i < polys.length; ++i) if (pointInPolygon(x,z,polys[i])) return true;
    return false;
  }

  let lastHeight = 0;
  function floorAt(x,z) {
    try {
      const y = heightAt(x,z);
      if (Number.isFinite(y)) lastHeight = y;
    } catch { /* Host height maps can have gaps at eaves. */ }
    return lastHeight;
  }
  let low = Infinity, high = -Infinity;
  if (level === 'roof' && colliders.some(b => !b.level)) {
    const sample = (x,z) => {
      const y = floorAt(x,z);
      low = Math.min(low,y); high = Math.max(high,y);
    };
    for (const poly of polys) for (const [x,z] of poly) sample(x,z);
    for (let x=bounds.minX; x<=bounds.maxX; ++x) for (let z=bounds.minZ; z<=bounds.maxZ; ++z) {
      if (contains(x,z)) sample(x,z);
    }
  }
  const boxes = [];
  for (const b of colliders) {
    if (b.level && b.level !== level) continue;
    const y0 = b.y0 ?? -Infinity, y1 = b.y1 ?? Infinity;
    if (!b.level && level === 'roof' && y0 < low-0.5 && y1 <= high+0.3) continue;
    const c = Math.cos(b.angle ?? 0), s = Math.sin(b.angle ?? 0);
    const ex = Math.abs(c)*b.hx+Math.abs(s)*b.hz+radius;
    const ez = Math.abs(s)*b.hx+Math.abs(c)*b.hz+radius;
    boxes.push({ ...b, c,s,y0,y1, minX:b.cx-ex, maxX:b.cx+ex, minZ:b.cz-ez, maxZ:b.cz+ez });
  }
  let px, pz;
  // Shared scalar scratch: both the predicate and the solver use identical contacts.
  function contacts(x,z,push) {
    px=x; pz=z;
    let hit=false;
    for (let i=0; i<boundary.length; ++i) {
      const e=boundary[i];
      if (!nearPoint(e,px,pz,margin)) continue;
      const t=clamp(along(e,px,pz),0,e.len);
      const dx=px-(e.ax+t*e.ux), dz=pz-(e.az+t*e.uz);
      const d=Math.hypot(dx,dz);
      if (d >= margin-EPS) continue;
      if (!push) return true;
      hit=true;
      if (d < EPS || side(e,px,pz)<0 && t>0 && t<e.len) {
        px=e.ax+t*e.ux-margin*e.uz; pz=e.az+t*e.uz+margin*e.ux;
      } else { px+=dx*(margin/d-1); pz+=dz*(margin/d-1); }
    }
    for (let i=0; i<boxes.length; ++i) {
      const b=boxes[i];
      if (!nearPoint(b,px,pz,0)) continue;
      const feet=floorAt(px,pz);
      if (b.y0 >= feet+bodyHeight || b.y1 <= feet+stepHeight) continue;
      const x=px-b.cx, z=pz-b.cz;
      const lx=b.c*x-b.s*z, lz=b.s*x+b.c*z;
      let dx=lx-clamp(lx,-b.hx,b.hx), dz=lz-clamp(lz,-b.hz,b.hz);
      const d=Math.hypot(dx,dz);
      if (d>0 && d >= radius-EPS) continue;
      if (!push) return true;
      hit=true;
      if (d>0) {dx*=radius/d-1; dz*=radius/d-1;}
      else if (b.hx-Math.abs(lx) < b.hz-Math.abs(lz)) dx=(lx<0?-1:1)*(b.hx+radius)-lx;
      else dz=(lz<0?-1:1)*(b.hz+radius)-lz;
      px+=b.c*dx+b.s*dz; pz+=-b.s*dx+b.c*dz;
    }
    return hit;
  }
  function isFree(x,z) { return contains(x,z) && !contacts(x,z,false); }

  function attempt(x,z,dx,dz,y) {
    let tx=x+dx, tz=z+dz;
    for (let i=0;i<8;++i) {
      if (!contacts(tx,tz,true)) break;
      tx=px; tz=pz;
    }
    if (!contains(tx,tz) || contacts(tx,tz,false) || Math.abs(floorAt(tx,tz)-y)>maxClimb+EPS) return false;
    px=tx; pz=tz;
    return true;
  }

  function move(x,z,dx,dz,out={}) {
    if (!Number.isFinite(x)) x=centre[0];
    if (!Number.isFinite(z)) z=centre[1];
    if (!Number.isFinite(dx)) dx=0;
    if (!Number.isFinite(dz)) dz=0;
    if (!isFree(x,z)) {
      const start=nearestFree(x,z);
      if (start) { x=start.x; z=start.z; }
      else { out.x=x; out.z=z; out.y=floorAt(x,z); out.moved=0; out.blocked=true; return out; }
    }
    const sx=x, sz=z;
    let traveled=0, blocked=false, y=floorAt(x,z);
    // A substep shorter than the body radius cannot cross a wall's centre plane.
    const n=Math.ceil(Math.hypot(dx,dz)/Math.min(STEP,Math.max(0.005,radius)));
    for (let i=0;i<n;++i) {
      const vx=dx/n, vz=dz/n;
      let ok=attempt(x,z,vx,vz,y);
      if (!ok) {
        blocked=true;
        for (let j=0;j<turns.length;++j) {
          const a=turns[j][0], b=turns[j][1];
          if (attempt(x,z,a*vx-b*vz,b*vx+a*vz,y)) { ok=true; break; }
        }
      }
      if (!ok) break;
      const dist=Math.hypot(px-x,pz-z);
      if (dist<EPS) { blocked=true; break; }
      if (Math.abs(px-x-vx)+Math.abs(pz-z-vz)>EPS) blocked=true;
      traveled+=dist; x=px; z=pz; y=floorAt(x,z);
    }
    if (Math.hypot(x-sx,z-sz)<0.0001) { x=sx; z=sz; traveled=0; y=floorAt(x,z); }
    out.x=x; out.z=z; out.y=y; out.moved=traveled; out.blocked=blocked;
    return out;
  }

  function nearestFree(x,z) {
    if (empty) return null;
    if (!Number.isFinite(x)) x=centre[0];
    if (!Number.isFinite(z)) z=centre[1];
    let best=Infinity, bx, bz;
    function offer(tx,tz) {
      const d=Math.hypot(tx-x,tz-z);
      if (d<best && isFree(tx,tz)) {best=d; bx=tx; bz=tz;}
    }
    offer(x,z);
    if (best===0) return {x,z,y:floorAt(x,z)};
    let lower=Infinity;
    for (const e of boundary) {
      const t=clamp(along(e,x,z),0,e.len);
      const ex=e.ax+t*e.ux, ez=e.az+t*e.uz;
      lower=Math.min(lower,Math.hypot(ex-x,ez-z));
      offer(ex-margin*e.uz,ez+margin*e.ux);
      // Adjacent edge constraints can both be active at a vertex.
      contacts(ex-margin*e.uz,ez+margin*e.ux,true);
      offer(px,pz);
    }
    if (contains(x,z)) lower=0;
    for (const b of boxes) {
      const lx=b.c*(x-b.cx)-b.s*(z-b.cz), lz=b.s*(x-b.cx)+b.c*(z-b.cz);
      const alwaysSolid=(b.y0===-Infinity && b.y1===Infinity) ||
        (heightAt===flatFloor && b.y0<bodyHeight && b.y1>stepHeight);
      // A convex solid containing every site vertex covers the whole walk space.
      if (alwaysSolid && polys.every(poly=>poly.every(([tx,tz])=>{
        const ux=b.c*(tx-b.cx)-b.s*(tz-b.cz), uz=b.s*(tx-b.cx)+b.c*(tz-b.cz);
        return Math.abs(ux)<b.hx && Math.abs(uz)<b.hz;
      }))) return null;
      const u=clamp(lx,-b.hx,b.hx), v=clamp(lz,-b.hz,b.hz);
      const boxPoint=(a,d) => offer(b.cx+b.c*a+b.s*d,b.cz-b.s*a+b.c*d);
      for (const sign of [-1,1]) {
        boxPoint(sign*(b.hx+radius),v); boxPoint(u,sign*(b.hz+radius));
      }
      const d=Math.hypot(lx-u,lz-v);
      if (d>0) boxPoint(u+(lx-u)*radius/d,v+(lz-v)*radius/d);
      if (d===0 && alwaysSolid) {
        lower=Math.max(lower,Math.min(b.hx-Math.abs(lx),b.hz-Math.abs(lz))+radius);
      }
    }
    // Concentric square rings clipped to the site, including queries far outside it.
    // Face projections above usually settle the nearest point without a grid search.
    if (best>lower+0.24) {
      const pitch=0.16;
      const ox=clamp(x,bounds.minX,bounds.maxX), oz=clamp(z,bounds.minZ,bounds.maxZ);
      const nx=Math.ceil(Math.max(ox-bounds.minX,bounds.maxX-ox)/pitch);
      const nz=Math.ceil(Math.max(oz-bounds.minZ,bounds.maxZ-oz)/pitch);
      offer(ox,oz);
      for (let k=1;k<=Math.max(nx,nz) && k*pitch<=best+pitch;++k) {
        if (k<=nz) for (let j=-Math.min(nx,k);j<=Math.min(nx,k);++j) {
          offer(ox+j*pitch,oz-k*pitch); offer(ox+j*pitch,oz+k*pitch);
        }
        if (k<=nx) for (let j=-Math.min(nz,k-1);j<=Math.min(nz,k-1);++j) {
          offer(ox-k*pitch,oz+j*pitch); offer(ox+k*pitch,oz+j*pitch);
        }
      }
    }
    // A sub-grid pocket can be bounded entirely by other obstacles. Its
    // corners are intersections of offset faces or rounded end caps.
    if (best>lower+0.24) {
      const faces=[], caps=[];
      function offsetFace(ax,az,bx,bz,pad) {
        const e=segment(ax,az,bx,bz);
        if (!e.len) return;
        const nx=-e.uz*pad, nz=e.ux*pad;
        const face=segment(ax+nx,az+nz,bx+nx,bz+nz);
        if (nearPoint(face,x,z,best)) faces.push(face);
        const d=Math.hypot(x-ax,z-az);
        if (d<=best+Math.abs(pad)) {
          caps.push({x:ax,z:az,r:Math.abs(pad)});
          if (d>0) offer(ax+(x-ax)*Math.abs(pad)/d,az+(z-az)*Math.abs(pad)/d);
        }
      }
      for (const e of boundary) offsetFace(e.ax,e.az,e.bx,e.bz,margin);
      for (const b of boxes) {
        const corners=[[-b.hx,-b.hz],[b.hx,-b.hz],[b.hx,b.hz],[-b.hx,b.hz]].map(
          ([u,v])=>[b.cx+b.c*u+b.s*v,b.cz-b.s*u+b.c*v]);
        for (let i=0;i<4;++i) offsetFace(...corners[i],...corners[(i+1)%4],-radius);
      }
      for (let i=0;i<faces.length;++i) {
        const a=faces[i];
        offer(a.ax,a.az); offer(a.bx,a.bz);
        for (let j=0;j<i;++j) {
          const b=faces[j];
          if (!nearby(a,b,EPS)) continue;
          const det=cross(a.ux,a.uz,b.ux,b.uz);
          if (Math.abs(det)<EPS) continue;
          const t=cross(b.ax-a.ax,b.az-a.az,b.ux,b.uz)/det;
          if (t>=-EPS && t<=a.len+EPS) offer(a.ax+t*a.ux,a.az+t*a.uz);
        }
        for (const cap of caps) {
          if (!nearPoint(a,cap.x,cap.z,cap.r)) continue;
          const d=side(a,cap.x,cap.z), h=cap.r*cap.r-d*d;
          if (h < -EPS) continue;
          const mid=along(a,cap.x,cap.z), half=Math.sqrt(Math.max(0,h));
          for (const t of [mid-half,mid+half]) {
            if (t>=-EPS && t<=a.len+EPS) offer(a.ax+t*a.ux,a.az+t*a.uz);
          }
        }
      }
      for (let i=0;i<caps.length;++i) for (let j=0;j<i;++j) {
        const a=caps[i], b=caps[j], dx=b.x-a.x, dz=b.z-a.z;
        if (Math.abs(dx)>a.r+b.r || Math.abs(dz)>a.r+b.r) continue;
        const dist=Math.hypot(dx,dz);
        if (dist<EPS || dist>a.r+b.r+EPS || dist<Math.abs(a.r-b.r)-EPS) continue;
        const mid=(a.r*a.r-b.r*b.r+dist*dist)/(2*dist);
        const half=Math.sqrt(Math.max(0,a.r*a.r-mid*mid));
        for (const sign of [-1,1]) offer(a.x+(mid*dx-sign*half*dz)/dist,
          a.z+(mid*dz+sign*half*dx)/dist);
      }
    }
    return best<Infinity ? {x:bx,z:bz,y:floorAt(bx,bz)} : null;
  }
  return {empty,bounds,centre,contains,isFree,floorAt,move,nearestFree};
}
