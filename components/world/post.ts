import * as THREE from "three";
import { uniforms } from "./materials";

const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const DEPTH = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uInverse;
vec3 viewAt(vec2 uv) {
  vec4 p = uInverse * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;
const LEVELS = 6;

/**
 * What a lens and a wet night add to the picture: light that spills round
 * bright things, dark in the corners, the street mirrored in the road, and film.
 */
export class Post {
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private main: THREE.WebGLRenderTarget;
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private ao?: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private mirror?: THREE.WebGLRenderTarget;
  private shrink: THREE.ShaderMaterial;
  private grow: THREE.ShaderMaterial;
  private corners: THREE.ShaderMaterial;
  private smooth: THREE.ShaderMaterial;
  private wet: THREE.ShaderMaterial;
  private finish: THREE.ShaderMaterial;

  /** `rich` adds the corners and the mirrored street, which need a real graphics card. */
  constructor(
    private renderer: THREE.WebGLRenderer,
    private rich: boolean,
  ) {
    const half = (n = 1) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false });
    this.main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    if (rich) {
      this.main.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
      this.ao = [half(), half()];
      this.mirror = half();
    }
    for (let i = 0; i < LEVELS; i++) {
      this.down.push(half());
      this.up.push(half());
    }
    const pass = (fragmentShader: string, more: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ uniforms: more, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
    const v = () => ({ value: null as unknown });
    this.shrink = pass(
      /* glsl */ `
      varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPixel; uniform float uFirst;
      vec3 tap(vec2 o) {
        vec3 c = min(texture2D(tMap, vUv + o * uPixel).rgb, vec3(24.0));
        // Tiny hot bulbs would shimmer as you walk; weigh them down on the first pass.
        return uFirst > .5 ? c / (1.0 + max(c.r, max(c.g, c.b)) * .35) : c;
      }
      void main() {
        vec3 c = tap(vec2(0.0)) * .25;
        c += (tap(vec2(-1.0)) + tap(vec2(1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, -1.0))) * .125;
        c += (tap(vec2(-2.0, 0.0)) + tap(vec2(2.0, 0.0)) + tap(vec2(0.0, -2.0)) + tap(vec2(0.0, 2.0))) * .0625;
        gl_FragColor = vec4(c, 1.0);
      }`,
      { tMap: v(), uPixel: { value: new THREE.Vector2() }, uFirst: { value: 0 } },
    );
    this.grow = pass(
      /* glsl */ `
      varying vec2 vUv; uniform sampler2D tMap, tSharp; uniform vec2 uPixel; uniform float uSpread;
      void main() {
        vec3 c = texture2D(tMap, vUv).rgb * .25;
        for (int i = 0; i < 4; i++) {
          vec2 o = vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0);
          c += texture2D(tMap, vUv + o * uPixel).rgb * .1875;
        }
        gl_FragColor = vec4(mix(texture2D(tSharp, vUv).rgb, c, uSpread), 1.0);
      }`,
      { tMap: v(), tSharp: v(), uPixel: { value: new THREE.Vector2() }, uSpread: { value: 0.62 } },
    );
    this.corners = pass(
      /* glsl */ `
      varying vec2 vUv; uniform vec2 uSize; uniform float uReach;
      ${DEPTH}
      void main() {
        vec3 p = viewAt(vUv);
        if (p.z < -90.0) { gl_FragColor = vec4(1.0, 90.0, 0.0, 1.0); return; }
        vec2 px = 1.0 / uSize;
        vec3 r = viewAt(vUv + vec2(px.x, 0.0)), l = viewAt(vUv - vec2(px.x, 0.0));
        vec3 t = viewAt(vUv + vec2(0.0, px.y)), b = viewAt(vUv - vec2(0.0, px.y));
        vec3 dx = abs(r.z - p.z) < abs(l.z - p.z) ? r - p : p - l;
        vec3 dy = abs(t.z - p.z) < abs(b.z - p.z) ? t - p : p - b;
        vec3 n = normalize(cross(dx, dy));
        float turn = dither(gl_FragCoord.xy) * 6.283, sum = 0.0;
        // Two sizes at once: under a sill, and under a porch.
        for (int i = 0; i < 14; i++) {
          float k = (float(i) + .5) / 14.0;
          float a = turn + float(i) * 2.4;
          float wide = i % 2 == 0 ? .35 : 1.5;
          vec2 o = vec2(cos(a), sin(a)) * k * min(wide * uReach / -p.z, .16);
          o.x *= uSize.y / uSize.x;
          vec3 d = viewAt(vUv + o) - p;
          float dd = dot(d, d);
          sum += max(0.0, dot(d, n) - .012 * -p.z * .1 - .01) / (dd + .02) * smoothstep(wide * wide * 1.6, 0.0, dd) * wide * 1.2;
        }
        gl_FragColor = vec4(clamp(1.0 - sum * .21, 0.0, 1.0), -p.z, 0.0, 1.0);
      }`,
      { tDepth: v(), uInverse: { value: new THREE.Matrix4() }, uSize: { value: new THREE.Vector2() }, uReach: { value: 1 } },
    );
    this.smooth = pass(
      /* glsl */ `
      varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uStep;
      void main() {
        vec2 c = texture2D(tMap, vUv).rg;
        float sum = c.r, w = 1.0;
        for (int i = -3; i <= 3; i++) {
          if (i == 0) continue;
          vec2 s = texture2D(tMap, vUv + uStep * float(i)).rg;
          float k = step(abs(s.g - c.g), .06 + c.g * .02);
          sum += s.r * k; w += k;
        }
        gl_FragColor = vec4(sum / w, c.g, 0.0, 1.0);
      }`,
      { tMap: v(), uStep: { value: new THREE.Vector2() } },
    );
    this.wet = pass(
      /* glsl */ `
      varying vec2 vUv; uniform sampler2D tMap, tSoft, tSofter; uniform mat4 uProject; uniform vec3 uUp;
      ${DEPTH}
      void main() {
        float dry = texture2D(tMap, vUv).a;
        gl_FragColor = vec4(0.0);
        if (dry > .97) return;
        float water = 1.0 - dry;
        vec3 p = viewAt(vUv);
        vec3 eye = normalize(p);
        float grain = dither(gl_FragCoord.xy);
        vec3 r = reflect(eye, uUp);
        // Rough asphalt smears what it mirrors up and down.
        r = normalize(r + uUp * (grain - .5) * mix(.16, .015, smoothstep(.45, .8, water)));
        float stride = .22 + -p.z * .035, t = stride * (.4 + grain), last = 0.0;
        for (int i = 0; i < 30; i++) {
          vec3 q = p + r * t;
          vec4 s = uProject * vec4(q, 1.0);
          vec2 at = s.xy / s.w * .5 + .5;
          if (at.x < 0.0 || at.x > 1.0 || at.y > 1.0 || at.y < 0.0 || q.z > -.1) return;
          float behind = viewAt(at).z - q.z;
          if (behind > 0.0) {
            if (behind < 1.2 + (t - last) * 1.6) {
              float a = last, b = t;
              for (int k = 0; k < 5; k++) {
                float m = (a + b) * .5;
                vec3 z = p + r * m;
                vec4 u = uProject * vec4(z, 1.0);
                at = u.xy / u.w * .5 + .5;
                if (viewAt(at).z > z.z) b = m; else a = m;
              }
              vec2 edge = smoothstep(vec2(0.0), vec2(.08), at) * smoothstep(vec2(0.0), vec2(.08), 1.0 - at);
              vec3 c = mix(texture2D(tSofter, at).rgb, texture2D(tSoft, at).rgb, smoothstep(.35, .8, water));
              gl_FragColor = vec4(min(c, vec3(6.0)) * edge.x * edge.y, edge.x * edge.y);
            }
            return;
          }
          last = t;
          t += stride;
          stride *= 1.13;
        }
      }`,
      { tMap: v(), tSoft: v(), tSofter: v(), tDepth: v(), uInverse: { value: new THREE.Matrix4() }, uProject: { value: new THREE.Matrix4() }, uUp: { value: new THREE.Vector3() } },
    );
    this.finish = pass(
      /* glsl */ `
      varying vec2 vUv; uniform sampler2D tMap, tGlow; uniform float uTime, uGrain;
      #ifdef RICH
        uniform sampler2D tCorners, tMirror; uniform vec3 uUp; uniform vec2 uPixel;
        ${DEPTH}
      #endif
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec4 s = texture2D(tMap, vUv);
        vec3 c = s.rgb;
        #ifdef RICH
          float ao = texture2D(tCorners, vUv).r;
          // Things that shine by themselves have no dark corners.
          c *= mix(ao, 1.0, smoothstep(.5, 1.6, max(c.r, max(c.g, c.b))));
          if (s.a < .97) {
            float grazing = 1.0 - clamp(dot(-normalize(viewAt(vUv)), uUp), 0.0, 1.0);
            float fresnel = .05 + .95 * pow(grazing, 4.2);
            // Water stretches what it mirrors towards you.
            vec4 m = vec4(0.0);
            float jog = dither(gl_FragCoord.xy) - .5;
            for (int i = -3; i <= 3; i++) m += texture2D(tMirror, vUv + vec2(mod(float(i), 2.0) - .5, (float(i) + jog) * 2.0) * uPixel) / 7.0;
            c = mix(c, c * .75 + m.rgb, clamp(fresnel * (1.0 - s.a) * 1.25, 0.0, .85) * m.a);
          }
        #endif
        c = mix(c, texture2D(tGlow, vUv).rgb, .07) + texture2D(tGlow, vUv).rgb * .17;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        c = gl_FragColor.rgb;
        // Print stock: rich colour, blue in the shadows, warm in the lights.
        float l = dot(c, vec3(.2126, .7152, .0722));
        c = max(mix(vec3(l), c, 1.4), 0.0);
        c = mix(c, c * c * (3.0 - 2.0 * c), .5);
        c = max(c - .006, 0.0) * 1.12;
        c += vec3(-.004, .0, .011) * (1.0 - smoothstep(0.0, .35, l));
        vec2 q = vUv - .5;
        c *= 1.0 - dot(q, q) * .42;
        gl_FragColor = vec4(max(c, 0.0), 1.0);
        #include <colorspace_fragment>
        float n = hash(gl_FragCoord.xy + fract(uTime) * 61.0) - .5;
        gl_FragColor.rgb += n * uGrain;
      }`,
      { tMap: v(), tGlow: v(), tCorners: v(), tMirror: v(), tDepth: v(), uInverse: { value: new THREE.Matrix4() }, uUp: { value: new THREE.Vector3() }, uPixel: { value: new THREE.Vector2() }, uTime: uniforms.uTime, uGrain: { value: 0.012 } },
    );
    this.finish.toneMapped = true;
    if (rich) this.finish.defines.RICH = "";
  }

  static supported(renderer: THREE.WebGLRenderer) {
    return renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  }

  setSize(w: number, h: number) {
    this.main.setSize(w, h);
    let [x, y] = [w, h];
    for (let i = 0; i < LEVELS; i++) {
      [x, y] = [Math.max(2, x >> 1), Math.max(2, y >> 1)];
      this.down[i].setSize(x, y);
      this.up[i].setSize(x, y);
    }
    for (const t of [...(this.ao ?? []), this.mirror]) t?.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
  }

  /** Gets the shaders for this scene ready without holding up the page. */
  compile(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer.setRenderTarget(this.main);
    const done = this.renderer.compileAsync(scene, camera);
    this.renderer.setRenderTarget(null);
    return done;
  }

  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, set: Record<string, unknown>) {
    for (const [k, value] of Object.entries(set)) m.uniforms[k].value = value;
    this.quad.material = m;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quad, this.flat);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const { renderer: r, main, down, up, ao, mirror } = this;
    r.setRenderTarget(main);
    r.render(scene, camera);
    const counted = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    const shadows = r.shadowMap.enabled;
    r.shadowMap.enabled = false;
    const px = (t: THREE.WebGLRenderTarget) => new THREE.Vector2(1 / t.width, 1 / t.height);
    down.forEach((t, i) => {
      const from = i ? down[i - 1] : main;
      this.pass(this.shrink, t, { tMap: from.texture, uPixel: px(from), uFirst: i ? 0 : 1 });
    });
    for (let i = LEVELS - 2; i >= 0; i--) {
      const from = i === LEVELS - 2 ? down[LEVELS - 1] : up[i + 1];
      this.pass(this.grow, up[i], { tMap: from.texture, tSharp: down[i].texture, uPixel: px(from) });
    }
    const view = { tDepth: main.depthTexture, uInverse: camera.projectionMatrixInverse };
    const uUp = new THREE.Vector3(0, 1, 0).transformDirection(camera.matrixWorldInverse);
    if (ao && mirror) {
      this.pass(this.corners, ao[0], { ...view, uSize: new THREE.Vector2(ao[0].width, ao[0].height), uReach: camera.projectionMatrix.elements[5] * 0.5 });
      this.pass(this.smooth, ao[1], { tMap: ao[0].texture, uStep: new THREE.Vector2(1 / ao[0].width, 0) });
      this.pass(this.smooth, ao[0], { tMap: ao[1].texture, uStep: new THREE.Vector2(0, 1 / ao[0].height) });
      this.pass(this.wet, mirror, { ...view, tMap: main.texture, tSoft: down[0].texture, tSofter: up[1].texture, uProject: camera.projectionMatrix, uUp });
    }
    this.pass(this.finish, null, { ...view, tMap: main.texture, tGlow: up[0].texture, tCorners: ao?.[0].texture ?? null, tMirror: mirror?.texture ?? null, uUp, uPixel: px(down[0]) });
    r.shadowMap.enabled = shadows;
    return counted;
  }

  dispose() {
    for (const t of [this.main, ...this.down, ...this.up, ...(this.ao ?? []), this.mirror]) t?.dispose();
    for (const m of [this.shrink, this.grow, this.corners, this.smooth, this.wet, this.finish]) m.dispose();
    this.quad.geometry.dispose();
  }
}
