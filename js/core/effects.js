// ============================================================================
//  Optional post effects of the higher quality tiers: ambient occlusion, bloom
//  and screen-space edge smoothing (only where the browser has no multisampled
//  HDR target). Loaded by PostFX.loadEffects() after the first picture.
// ============================================================================
import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

const overlay = (materials) => { for (const m of materials) if (m) { m.depthTest = false; m.depthWrite = false; } };

export function createEdgeSmoothing(software) {
  const aa = software ? new ShaderPass(FXAAShader) : new SMAAPass(1, 1);
  for (const rt of [aa.edgesRT, aa.weightsRT]) {
    if (rt) { rt.texture.type = THREE.UnsignedByteType; rt.depthBuffer = false; }
  }
  overlay([aa.material, aa.materialEdges, aa.materialWeights, aa.materialBlend]);
  return aa;
}

export function createAmbientOcclusion(scene, camera, w, h, quality) {
  const gtao = new GTAOPass(scene, camera, w, h);
  // This single-pass denoiser always uses sample index zero. A fixed swizzle avoids dynamic indexing on D3D.
  gtao.pdMaterial.fragmentShader = gtao.pdMaterial.fragmentShader.replaceAll('noiseTexel[index % 4]', 'noiseTexel.r');
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = 0.32;
  const fine = quality === 'ultra';
  gtao.updateGtaoMaterial({ radius: 0.65, distanceExponent: 1.6, thickness: 0.45, scale: 1.15, samples: fine ? 32 : 12, distanceFallOff: 1.0 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: fine ? 24 : 12 });
  // Hide alpha-tested leaf cards, glass and overlays from the AO G-buffer (they would render as solid quads)
  const baseOverride = gtao.overrideVisibility.bind(gtao);
  gtao.overrideVisibility = function () {
    baseOverride();
    this.scene.traverse((o) => {
      if (!o.visible) return;
      const m = o.material;
      const cutout = m && !Array.isArray(m) && (m.alphaTest > 0 || m.transparent || m.depthTest === false);
      if (!(o.userData?.noAO || cutout || o.isSprite || o.isCSS2DObject)) return;
      if (!this._visibilityCache.has(o)) this._visibilityCache.set(o, o.visible);
      o.visible = false;
    });
  };
  return gtao;
}

export function createBloom(w, h) {
  // threshold is in linear HDR (pre-exposure) units; only sun glints & emissive lamps exceed it.
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.12, 0.35, 6.0);
  // Add bloom RGB as usual while retaining the resolved sky coverage.
  Object.assign(bloom.blendMaterial, {
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  // A single invalid HDR reflection can spread across an entire blur pyramid.
  // Reject non-finite samples before filtering and cap the energy of tiny glints.
  for (const rt of [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) rt.depthBuffer = false;
  const prefilter = bloom.materialHighPassFilter;
  prefilter.fragmentShader = prefilter.fragmentShader.replace('float v = luminance', `
    // Check the IEEE exponent directly. Some D3D drivers optimise away isnan().
    if (any(equal(floatBitsToUint(texel) & uvec4(0x7f800000u), uvec4(0x7f800000u)))) texel = vec4(0.0);
    texel.rgb = clamp(texel.rgb, 0.0, 32.0);
    float v = luminance`);
  overlay([prefilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial]);
  return bloom;
}
