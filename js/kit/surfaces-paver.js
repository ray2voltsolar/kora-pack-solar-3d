// ============================================================================
//  PAVER: zigzag interlocking blocks as laid on the driveway (stills 05, 06 and 11).
//
//  The V axis runs ALONG the drive, U across it. Lay the UVs in metres / tileMetres with +V in the direction of travel.
//  Measured by rectifying stills 05 and 06: blocks twice as long as wide, long axis along the drive, the zigzag long
//  joints running through without a break. Along a column the blocks alternate red and grey; each column is half a block
//  behind its neighbour, always to the same side. So a colour band is one block length deep, its red blocks meet along
//  their zigzag edges, and the band crosses the drive as a staircase, falling to the right when seen along +V.
//  Negate U for a lane where it falls to the left.
// ============================================================================
import {clamp01, lerp, smooth} from './surfaces-core.js';

const WIDTH = .1125, LENGTH = .225, TOOTH = .078, SKEW = .02;
const RED = [154,96,85], GREY = [152,141,125], DUST = [174,153,129];

// Shared by the picture and the shader. Three teeth to a block, symmetrical about its middle: the same block fits the
// next column when it is turned round, although that column is shifted by half a block.
const tooth = v => TOOTH * Math.max(-1, Math.min(1, 6.8*Math.abs(3*v - Math.floor(3*v) - .5) - 1.7));
const endLine = u => SKEW * Math.sin(2*Math.PI*u);

// Colour of a dusty block at unit luminance, for laying one colour in place of the other.
const pigment = rgb => {
  const lin = rgb.map((v,c) => ((lerp(v,DUST[c],.22)/255 + .055) / 1.055) ** 2.4);
  const luma = .2126*lin[0] + .7152*lin[1] + .0722*lin[2];
  return {hue:'vec3(' + lin.map(v => (v/luma).toFixed(4)).join(',') + ')',luma};
};
const red = pigment(RED), grey = pigment(GREY), swap = grey.luma/red.luma;

// One tone per real block, not per texture repeat: some faded, a few laid in the wrong colour. The alpha channel of the
// colour map holds the block face, so the joints keep their own colour. It fades out before a block is a pixel wide.
export const paverBlocks = `
    vec2 kitSlot = kitM / vec2(${WIDTH},${LENGTH});
    vec2 kitStep = fwidth(kitSlot);
    float kitFace = sampledDiffuseColor.a * (1. - smoothstep(.30,.85,max(kitStep.x,kitStep.y)));
    kitSlot.x -= ${TOOTH} * clamp(6.8*abs(fract(3.*kitSlot.y) - .5) - 1.7,-1.,1.);
    vec2 kitCell = vec2(floor(kitSlot.x),0.);
    kitCell.y = floor(kitSlot.y + .5*kitCell.x - ${SKEW} * sin(6.28319*fract(kitSlot.x)));
    float kitTone = kitHash(kitCell), kitKind = kitHash(kitCell.yx + 211.);
    float kitLight = dot(sampledDiffuseColor.rgb,vec3(.2126,.7152,.0722));
    vec3 kitOther = mod(kitCell.y,2.) < .5 ? ${swap.toFixed(4)} * ${grey.hue} : ${(1/swap).toFixed(4)} * ${red.hue};
    sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb,kitLight * kitOther,kitFace * step(kitKind,.035));
    sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb,kitMean * 1.10,.55 * kitFace * step(.87,kitKind));
    sampledDiffuseColor.rgb *= 1. + .56 * kitFace * (kitTone - .5);
    sampledDiffuseColor.a = 1.;`;

// Squared distance to the nearest joint, over two columns and one block length: the joints repeat from there.
function jointMap(w, l) {
  const across = 2*w, limit = .012/WIDTH, out = new Float32Array(across*l).fill(limit*limit);
  function line(ax, ay, bx, by) {
    const dx = bx-ax, dy = by-ay, inv = 1/(dx*dx+dy*dy);
    const x1 = Math.min(across-1,Math.ceil((Math.max(ax,bx)+limit)*w)), y1 = Math.min(l-1,Math.ceil((Math.max(ay,by)+limit)*w));
    for (let y = Math.max(0,Math.floor((Math.min(ay,by)-limit)*w)); y <= y1; y++) {
      for (let x = Math.max(0,Math.floor((Math.min(ax,bx)-limit)*w)); x <= x1; x++) {
        const px = (x+.5)/w - ax, py = (y+.5)/w - ay, t = clamp01((px*dx+py*dy)*inv), i = y*across+x;
        out[i] = Math.min(out[i],(px-t*dx)**2 + (py-t*dy)**2);
      }
    }
  }
  // Corners of the clipped triangle wave, in block lengths; both axes are measured in block widths here.
  const bends = [];
  for (let k = -1; k <= 3; k++) for (const c of [.5-2.7/6.8,.5-.7/6.8,.5+.7/6.8,.5+2.7/6.8]) bends.push((k+c)/3);
  for (let col = 0; col <= 2; col++) {
    for (let j = 1; j < bends.length; j++) line(col+tooth(bends[j-1]),2*bends[j-1],col+tooth(bends[j]),2*bends[j]);
  }
  for (let col = -1; col <= 2; col++) for (let k = -1; k <= 1; k++) {
    const v = k + (col & 1)*.5, shift = col + tooth(v);
    for (let j = 0; j < 8; j++) line(shift+j/8,2*(v+endLine(j/8)),shift+(j+1)/8,2*(v+endLine((j+1)/8)));
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(out[i])*WIDTH;
  return out;
}

export function drawPaver({n, tile, rng, noise, color, height, rough}) {
  const w = n*WIDTH/tile, l = 2*w, rows = n/l, px = tile/n, joints = jointMap(w,l);
  const blocks = Array.from({length:16*rows}, () => ({shade:(rng()-.5)*25, hue:(rng()-.5)*5, dust:.05+.33*rng(),
    top:rng()*.0010, tilt:(rng()-.5)*.0016}));
  const teeth = Float32Array.from({length:l}, (_,y) => tooth((y+.5)/l));
  const ends = Float32Array.from({length:128}, (_,j) => endLine((j+.5)/128));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y*n+x, u = (x+.5)/w - teeth[y%l], col = Math.floor(u), along = u-col;
    const v = (y+.5)/l + .5*col - ends[along*128|0], row = Math.floor(v);
    const block = blocks[(row & rows-1)*16 + (col & 15)], base = row & 1 ? GREY : RED;
    const d = joints[(y%l)*2*w + x%(2*w)], fill = smooth(clamp01((noise[i]-.25)*2));
    const half = .0036 + .0011*fill, face = clamp01((d-half)/px + .5);
    const bevel = smooth(clamp01((d-half)/.0065)), rim = 1-bevel;
    const grit = (rng()-.5)*9, m = (noise[i]-.5)*20;
    // Sand fills some lengths of the joint nearly to the top and has washed out of others.
    const dust = clamp01(block.dust*(.75 + m*.05) + .22*rim*fill), tone = block.shade + grit + m - 11*rim*(1.25-fill);
    const sand = 58*(fill-.5) + grit, k = i*4;
    color[k] = lerp(108+sand,lerp(base[0],DUST[0],dust)+tone+block.hue,face)+.5;
    color[k+1] = lerp(91+sand,lerp(base[1],DUST[1],dust)+tone,face)+.5;
    color[k+2] = lerp(75+sand,lerp(base[2],DUST[2],dust)+tone-block.hue*.5,face)+.5;
    color[k+3] = 255*face+.5;
    height[i] = (.0032 + block.top + block.tilt*(along-.5))*bevel + .0009*fill*rim + grit*.00002;
    rough[i] = 255*clamp01(.95 - .05*face + (noise[i]-.5)*.045)+.5;
  }
}
