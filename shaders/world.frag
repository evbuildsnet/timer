#version 460 core
#include <flutter/runtime_effect.glsl>

// The same field shades the sky, type and labels so a wave or a mode
// change can pass through a number without losing its silhouette.
uniform vec2 uSize;
uniform float uTime;
uniform float uDay;
uniform float uTide;
uniform float uWave;
uniform float uFlood;
uniform float uRipple;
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
uniform float uTitle;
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

// Two edges of a twisting sheet. A fold compresses its threads into
// a bright caustic. Scale to the short side even in landscape.
vec3 silk(float y, float a, float b, vec3 color, float pitch) {
  float width = abs(b-a) + 0.001;
  float v = (y-min(a,b))/width;
  float band = max(0.0, 4.0*v*(1.0-v));
  float thread = 0.5 + 0.5*cos(v*pitch);
  float threads = mix(0.4, thread*thread, smoothstep(0.06,0.24,width));
  float edge = abs(y-a);
  float sheen = glow(edge*15.0) * 0.34 + glow(edge*90.0) * 0.38;
  return color * (band*(0.22 + threads*0.12) + sheen)
       + vec3(0.8,0.92,1.0) * glow(edge*550.0)*0.58;
}

void main() {
  vec2 p = FlutterFragCoord().xy;
  vec2 uv = p/uSize;
  float unit = min(uSize.x,uSize.y);
  vec2 q = (p-uFocus)/unit;
  float t = uTime;
  float x = q.x;
  float level = mix(0.91,0.09,uTide) - 0.33*uDay*(1.0-uSpread);
  float y = (uv.y - level)*uSize.y/unit;
  // Over a long session the ribbons slowly trade broad swells for
  // tightly folded pleats, while each beat launches a shorter ripple.
  x *= 1.0 + 0.38*sin(t*0.094) + 0.19*sin(t*0.17);
  float a = sin(x*4.5 + t*0.43) + 0.48*sin(x*8.4 - t*0.62);
  float b = cos(x*5.9 - t*0.36) + 0.41*sin(x*10.0 + t*0.51);
  float crest = (0.078*a + 0.044*b) * (0.52 + 0.48*uWave);
  crest += uRipple * 0.037*cos(12.0*x);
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
  float dawn = min(uFlood,2.0-uFlood);
  float burst = mix(-0.32,end+0.32,dawn)-radius;
  float flash = uStill > 0.5 ? dawn : smoothstep(-0.32,0.32,burst);
  float dusk = uDusk;
  float heat = uEmber;
  float hue = 0.5+0.5*sin(x*3.4 + t*0.32 + 1.7*a);

  if (uMode < 0.5) {
    float w = 0.5+0.5*sin(3.0*x - t*0.24 + y*2.8);
    vec3 sky = mix(vec3(0.016,0.027,0.116),vec3(0.046,0.087,0.25),glow(radius*1.5));
    sky += vec3(0.205,-0.022,0.115)*dusk;
    sky = mix(sky, mix(vec3(0.12,0.012,0.086),vec3(0.37,0.018,0.095),glow(radius*1.7)),heat);
    vec3 sea = mix(vec3(0.005,0.32,0.85),vec3(0.112,0.16,0.75),w);
    sea = mix(sea,vec3(0.65,0.05,0.48),dusk);
    sea = mix(sea,vec3(0.66,0.054,0.075),heat);
    vec3 blue = mix(vec3(0.04,0.81,1.0), vec3(0.35,0.18,1.0),hue);
    blue = mix(blue,vec3(1.0,0.16,0.51),dusk*(0.34+0.66*hue));
    blue = mix(blue,mix(vec3(1.0,0.53,0.015),vec3(1.0,0.05,0.075),hue),heat);
    vec3 orange = mix(vec3(0.96,0.15,0.29),vec3(1.0,0.53,0.04),hue);
    vec3 light = mix(blue,orange,sun);
    float mid = 0.095*b-0.068*a+0.09;
    float back = -0.08+0.07*b+0.04*sin(x*3.8+t*0.57);
    vec3 ribbons = silk(y,crest,mid,light,157.08)
      + silk(y,back,crest,light.brg*0.23+light*0.52,106.81)*0.64
      + silk(y,mid,0.22-0.10*b+0.05*a,light,182.21)*0.53;
    // Reserve quiet patches behind the moving label, mode and minute scale.
    // Both the horizon and reflections fade here, never the typography.
    vec2 pos = (p-uFocus)/uEm;
    float title = glow((p.y-uTitle)/(1.95*uEm)) * glow(pos.x*0.135);
    float foot = (p.y-uFocus.y-uHeight*0.5)/uEm;
    float label = glow((foot-2.0)*0.58) * glow(pos.x*0.135);
    float scale = glow((foot-7.2+0.026*pos.x*pos.x)*0.54);
    float shelter = min(1.0,1.55*title+1.2*label+scale*0.90);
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
    night += ribbons*(0.47+0.09*uRipple)*quiet;
    night *= 1.0 - smoothstep(0.55,1.0,dusk)*smoothstep(0.8,1.0,uv.y)*0.43;
    night = mix(night,sky,0.105*shelter);
    vec3 day = mix(vec3(1.0,0.96,0.80),vec3(1.0,0.68,0.43),glow(d*1.8));
    day = mix(day,mix(vec3(1.0,0.63,0.37),vec3(1.0,0.46,0.41),w),wet);
    day += ribbons*vec3(0.26,0.88,0.64)*quiet;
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
      vec3 glimmer = silk(depth,reflected,0.046*a+0.05,light,60.0);
      night += (1.0 - 0.74*night)*strength*(pool*0.64 + glimmer*0.36);
      day += strength*(pool*vec3(0.0,0.63,0.46)+glimmer*0.25);
    }
    vec3 color = mix(night,day,sun);
    if (uStill < 0.5) color += vec3(0.33,0.12,0.015)*glow(front*3.4)*sin(uDay*3.14159);
    if (flash > 0.0) {
      // At zero the outgoing wave leaves a warm afterglow in the sky.
      float horizon = q.y - 0.09*a - 0.05*b;
      vec3 flare = mix(vec3(0.43,0.009,0.09),vec3(0.98,0.14,0.085),glow(horizon*1.9));
      flare += vec3(0.12,0.22,0.025)*glow(horizon*9.0);
      color = mix(color,flare+ribbons*0.27,flash);
    }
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
  float w = 0.5 + 0.5*sin(x*4.0+height*3.0+t*0.65);
  vec3 pearl = mix(vec3(0.955,0.99,1.0),vec3(1.0,0.62,0.85),dusk);
  pearl = mix(pearl,vec3(1.0,0.95,0.78),heat);
  vec3 ice = mix(vec3(0.41,1.0,0.90),vec3(0.46,0.88,1.0),w);
  ice = mix(ice,vec3(1.0,0.51,0.75),smoothstep(0.0,0.55,dusk));
  ice = mix(ice,vec3(1.0,0.74,0.26),heat);
  vec3 ink = mix(pearl,ice,glass);
  ink += shine * vec3(0.62,0.46,0.58)*show;
  vec3 plum = mix(vec3(0.235,0.018,0.163),vec3(0.665,0.026,0.104),smoothstep(-0.041,0.041,line)*uSpread);
  plum += vec3(0.54,0.53,0.23)*glow(line*53.0)*uSpread;
  // In the final seconds, a pulse of reflected light runs through the
  // empty part of the number while the waterline stays true to time.
  float tension = smoothstep(0.55,1.0,dusk);
  float pulse = height + 0.10*sin(x*5.2-t*1.3) - 0.43*cos(t*3.14159);
  // The last wave leaves a rose reflection just above the true level.
  // Shrink it to nothing during the final second.
  float rim = line + smoothstep(0.0,0.025,uMinute)*(0.114+0.036*a);
  vec3 rose = mix(vec3(1.0,0.76,0.91),vec3(1.0,0.38,0.65),smoothstep(-0.012,0.012,rim));
  rose += vec3(0.19,0.48,0.41)*glow(rim*55.0);
  rose += vec3(0.06,0.15,0.11)*glow(pulse*13.0);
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
  // The expanding alarm lights the numerals with the same moving
  // horizon as the sky, then reveals the new minute starting empty.
  float fireline = height - crest*0.8 - 0.14*sin(t*2.1);
  vec3 lit = mix(vec3(1.0,0.98,0.86),vec3(1.0,0.76,0.31),smoothstep(-0.012,0.012,fireline));
  lit += vec3(0.15,0.34,0.58)*glow(fireline*39.0);
  ink = mix(ink,uMode > 1.5 ? vec3(1.0,0.98,0.86) : lit,flash);
  fragColor = vec4(ink*uAlpha,uAlpha);
}
