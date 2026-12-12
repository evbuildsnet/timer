#version 460 core
#include <flutter/runtime_effect.glsl>

// The same field shades the sky, type and labels so a wave or a mode
// change can pass through a number without losing its silhouette.
uniform vec2 uSize;
uniform float uTime;
uniform float uDay;
uniform float uTide;
uniform float uWave;
uniform float uDim;
uniform float uMode; // background, type, label, picker watch
uniform float uAlpha;
uniform vec2 uFocus;
uniform float uStill;
uniform float uDusk;
uniform float uEmber;
uniform float uSpread;
uniform float uMinute;
uniform float uHeight;
uniform float uEm;
uniform float uSunriseY;

out vec4 fragColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float glow(float x) {
  return 1.0 / (1.0 + x*x);
}

// Light bends across the current at different depths. Each layer slides
// past the next without a shared beat or an animated change in exposure.
float current(vec2 p, float t) {
  float x = p.x + p.y * 0.38 + 0.09*sin(3.6*p.y + t*0.29);
  float bend = 0.10*sin(5.0*x - 2.4*p.y - t*0.36)
             + 0.035*sin(8.0*x + 3.1*p.y + t*0.24);
  float broad = sin(6.1*(x+bend) - t*0.32);
  float fine = sin(13.0*(x+0.6*bend) + t*0.23);
  return 0.5 + 0.30*broad + 0.20*fine;
}

// Soft folds of light at the surface and in its reflection.
float fold(float y, float a, float b) {
  float width = abs(b-a) + 0.018;
  float v = (y - (a+b)*0.5)/width;
  return glow(v*3.0)*0.25 + glow((y-a)*22.0)*0.29 + glow((y-a)*130.0)*0.24;
}

void main() {
  vec2 p = FlutterFragCoord().xy;
  vec2 uv = p/uSize;
  float unit = min(uSize.x,uSize.y);
  vec2 q = (p-uFocus)/unit;
  float t = uTime * 0.68;
  float x = q.x;
  float level = mix(0.91,0.09,uTide) - 0.33*uDay*(1.0-uSpread);
  float y = (uv.y - level)*uSize.y/unit;
  // Broad swells change shape slowly over a long session.
  x *= 1.0 + 0.38*sin(t*0.094) + 0.19*sin(t*0.17);
  float a = sin(x*4.5 + t*0.43) + 0.48*sin(x*8.4 - t*0.62);
  float b = cos(x*5.9 - t*0.36) + 0.41*sin(x*10.0 + t*0.51);
  float crest = (0.078*a + 0.044*b) * (0.52 + 0.48*uWave);
  float d = y-crest;
  float wet = smoothstep(-0.002,0.002,d);

  // A radial sunrise opens behind the digits. Reverse it on the way
  // back to the timer. Under Reduce Motion use a uniform dissolve.
  float radius = length(q);
  float end = length(max(uFocus,uSize-uFocus))/unit;
  float sunDistance = length(p-vec2(uFocus.x,uSunriseY))/unit;
  float front = mix(-0.49,end+0.49,uDay) - sunDistance;
  front += 0.22*crest*sin(uDay*3.14159);
  float sun = uStill > 0.5 ? uDay : smoothstep(-0.48,0.48,front);
  float dusk = uDusk;
  float heat = uEmber;
  float hue = 0.5+0.5*sin(x*3.4 + t*0.32 + 1.7*a);

  if (uMode < 0.5) {
    float flow = current(q, t);
    vec3 sky = mix(vec3(0.016,0.027,0.116),vec3(0.046,0.087,0.25),glow(radius*1.5));
    sky += vec3(0.205,-0.022,0.115)*dusk;
    sky = mix(sky, mix(vec3(0.12,0.012,0.086),vec3(0.37,0.018,0.095),glow(radius*1.7)),heat);
    vec3 sea = mix(vec3(0.015,0.14,0.50),vec3(0.014,0.36,0.72),flow);
    sea = mix(sea,vec3(0.44,0.055,0.44),dusk);
    sea = mix(sea,vec3(0.54,0.045,0.105),heat);
    vec3 blue = mix(vec3(0.045,0.78,0.99), vec3(0.22,0.31,0.97),hue);
    blue = mix(blue,vec3(1.0,0.16,0.51),dusk*(0.34+0.66*hue));
    blue = mix(blue,mix(vec3(1.0,0.53,0.015),vec3(1.0,0.05,0.075),hue),heat);
    vec3 orange = mix(vec3(0.96,0.15,0.29),vec3(1.0,0.53,0.04),hue);
    vec3 light = mix(blue,orange,sun);
    float mid = 0.095*b-0.068*a+0.09;
    float back = -0.08+0.07*b+0.04*sin(x*3.8+t*0.57);
    float folds = fold(y,crest,mid) + 0.58*fold(y,back,crest)
                + 0.38*fold(y,mid,0.22-0.10*b+0.05*a);
    // Keep the readout and seconds arc clear when the tide passes.
    float horizontal = (p.x-uFocus.x)/uEm;
    float foot = (p.y-uFocus.y-uHeight*0.5)/uEm;
    float label = glow((foot-2.0)*0.58) * glow(horizontal*0.135);
    float scale = glow((foot-7.2+0.026*horizontal*horizontal)*0.54);
    float shelter = min(1.0,1.2*label+scale*0.90);
    shelter = mix(glow(q.x*4.0),shelter,uSpread);
    // At half-time the two horizons can coincide. Prioritize the
    // minute hand by diffusing the distant crest behind the figures.
    float nearInk = glow(((p.y-uFocus.y)/uHeight - 0.5 + uMinute)*5.0);
    shelter = max(shelter,nearInk*uSpread*0.94);
    float quiet = 1.0 - 0.96*shelter;
    float soft = smoothstep(-0.19,0.19,d);
    wet = mix(wet,soft,smoothstep(0.48,0.86,shelter));
    vec3 night = mix(sky,sea,wet*(0.86+0.14*glow(d*1.8)));
    night += blue*(0.20*glow(d*5.5)+0.06*glow(d*1.8))*quiet;
    float shafts = flow*flow*(0.24 + 0.76*wet)*glow(max(d,0.0)*0.92);
    night += blue*(folds*0.52*quiet + shafts*0.26);
    night += vec3(0.015,0.088,0.082)*flow*wet*(1.0-max(dusk,heat));
    night *= 1.0 - smoothstep(0.55,1.0,dusk)*smoothstep(0.8,1.0,uv.y)*0.43;
    night = mix(night,sky,0.105*shelter);
    vec3 day = mix(vec3(1.0,0.96,0.80),vec3(1.0,0.68,0.43),glow(d*1.8));
    day = mix(day,mix(vec3(1.0,0.63,0.37),vec3(1.0,0.46,0.41),flow),wet);
    day += vec3(0.0,0.28,0.14)*(folds*quiet + shafts*0.44);
    day += vec3(0.0,0.12,0.04)*glow(d*5.0);
    day = mix(day,vec3(1.0,0.85,0.59),0.08*shelter);
    // A reflection near the lower edge follows the second hand. Let
    // the real wave take its place when the remaining tide is low.
    if (uv.y > 0.74) {
      float depth = (uv.y-0.94)*uSize.y/unit;
      float reflected = 0.051*b - 0.039*a + 0.024*cos(6.2*x+t*0.85);
      float dist = depth - reflected;
      float catchlight = glow((uv.x-0.09-uMinute*0.82)*4.0);
      float strength = smoothstep(0.74,0.90,uv.y)*mix(uDay,smoothstep(0.04,0.34,uTide),uSpread);
      vec3 pool = light*(0.4+catchlight*0.37)*glow(dist*8.0);
      vec3 glimmer = light*fold(depth,reflected,0.046*a+0.05);
      night += (1.0 - 0.74*night)*strength*(pool*0.64 + glimmer*0.36);
      day += strength*(pool*vec3(0.0,0.63,0.46)+glimmer*0.25);
    }
    vec3 color = mix(night,day,sun);
    if (uStill < 0.5) color += vec3(0.33,0.12,0.015)*glow(front*3.4)*sin(uDay*3.14159);
    color *= 1.0-0.34*uDim*(1.0-sun);
    color += (hash(floor(p*2.0))-0.5)*0.024;
    fragColor = vec4(color,1.0);
    return;
  }

  // The sky tracks the whole session. Inside the figures one minute
  // empties or fills, with the same wave refracted at a smaller scale.
  float height = (p.y-uFocus.y)/uHeight;
  float line = height - 0.5 + uMinute - crest*0.47*sin(uMinute*3.14159)
    - sun*0.043*sin(x*8.0+t*1.6)*smoothstep(0.0,0.09,min(uMinute,1.0-uMinute));
  float show = mix(1.0-smoothstep(0.47,0.55,abs(height)),1.0,uSpread);
  float glass = smoothstep(-0.008,0.008,line) * show;
  float shine = glow(line * 80.0) + 0.29*glow((line - 0.037)*150.0);
  float w = current(q, t);
  vec3 pearl = mix(vec3(0.955,0.99,1.0),vec3(1.0,0.62,0.85),dusk);
  pearl = mix(pearl,vec3(1.0,0.95,0.78),heat);
  vec3 ice = mix(vec3(0.41,1.0,0.90),vec3(0.46,0.88,1.0),w);
  ice = mix(ice,vec3(1.0,0.51,0.75),smoothstep(0.0,0.55,dusk));
  ice = mix(ice,vec3(1.0,0.74,0.26),heat);
  vec3 ink = mix(pearl,ice,glass);
  ink += shine * vec3(0.62,0.46,0.58)*show;
  vec3 plum = mix(vec3(0.235,0.018,0.163),vec3(0.665,0.026,0.104),smoothstep(-0.041,0.041,line)*uSpread);
  plum += vec3(0.54,0.53,0.23)*glow(line*53.0)*uSpread;
  float tension = smoothstep(0.55,1.0,dusk);
  // The last wave leaves a rose reflection just above the true level.
  // Shrink it to nothing during the final second.
  float rim = line + smoothstep(0.0,0.025,uMinute)*(0.114+0.036*a);
  vec3 rose = mix(vec3(1.0,0.76,0.91),vec3(1.0,0.38,0.65),smoothstep(-0.012,0.012,rim));
  rose += vec3(0.19,0.48,0.41)*glow(rim*55.0);
  rose += vec3(0.0,0.11,0.07)*w;
  ink = mix(ink,rose,tension*(1.0-glass));
  plum += vec3(0.20,0.035,0.008)*glow((height-0.41-crest)*6.0)*(1.0-smoothstep(0.0,0.22,uMinute))*uSpread;
  if (uMode > 2.5) {
    float dial = height - 0.06 - crest*0.48;
    plum += vec3(0.53,0.045,0.11)*smoothstep(-0.05,0.05,dial) + vec3(0.5,0.36,0.07)*glow(dial*50.0);
  }
  if (uMode > 1.5 && uMode < 2.5) {
    ink = vec3(0.96,0.98,1.0);
    plum = vec3(0.25,0.025,0.08);
  }
  // The watch is one object. Switch the whole silhouette as the sun
  // reaches its pivot so the moving rim cannot bisect the hand.
  float dayInk = step(uMode > 2.5 ? 0.22 : 0.45,uDay);
  ink = mix(ink,plum,dayInk);
  fragColor = vec4(ink*uAlpha,uAlpha);
}
