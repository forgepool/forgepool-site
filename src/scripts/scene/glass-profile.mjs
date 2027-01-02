/*
 * ForgePool · Studie zu Glaskanten
 * Die Koordinaten beziehen sich auf Pixelmittelpunkte (0,0 ist der erste).
 * Einheiten im Referenzraster. Farbe in sRGB, Distanzen in Pixeln.
 */
const Glass = (() => {
  const HALF = Math.PI/2;
  const clamp = (x,lo=0,hi=1) => Math.min(hi,Math.max(lo,x));
  const mix = (x,y,t) => x + (y-x)*t;
  function geometry(x,y,w,h,r) {
    r = Math.min(w/2,h/2,r);
    const a=w-2*r, b=h-2*r, q=r*HALF;
    return {x,y,w,h,r,a,b,q,len:2*(a+b)+4*q};
  }
  // Im Uhrzeigersinn ab dem linken Tangentialpunkt der Oberkante.
  function point(g,s) {
    const {x,y,w,h,r,a,b,q,len}=g;
    s=((s%len)+len)%len;
    function arc(cx,cy,angle) {
      return [cx+r*Math.cos(angle),cy+r*Math.sin(angle)];
    }
    if (s<a) return [x+r+s,y];
    if ((s-=a)<q) return arc(x+w-r,y+r,s/r-HALF);
    if ((s-=q)<b) return [x+w,y+r+s];
    if ((s-=b)<q) return arc(x+w-r,y+h-r,s/r);
    if ((s-=q)<a) return [x+w-r-s,y+h];
    if ((s-=a)<q) return arc(x+r,y+h-r,s/r+HALF);
    if ((s-=q)<b) return [x,y+h-r-s];
    return arc(x+r,y+r,(s-b)/r+Math.PI);
  }
  // d ist der vorzeichenbehaftete Normalabstand, s die Bogenlänge.
  // Jenseits des Krümmungsmittelpunkts wird nur der weite Halo gebraucht.
  function project(g,X,Y) {
    const {x,y,w,h,r,a,b,q,len}=g;
    const u=X-x-w/2, v=Y-y-h/2, i=Math.abs(u)-a/2, j=Math.abs(v)-b/2;
    let d,s;
    if (i>0 && j>0) {
      d=Math.hypot(i,j)-r;
      const t=r*Math.atan2(i,j);
      s=v<0 ? (u>0?a+t:len-t) : (u>0?a+2*q+b-t:2*a+2*q+b+t);
    } else if (j>=i) {
      d=j-r;
      s=v<0 ? u+a/2 : a+2*q+b+a/2-u;
    } else {
      d=i-r;
      s=u>0 ? a+q+b/2+v : 2*a+3*q+b+b/2-v;
    }
    return [s,d];
  }
  function delta(g,s,centre) {
    const angle=Math.abs(s-centre);
    return Math.min(angle,g.len-angle);
  }
  const gaussian = z => Math.abs(z)>4.8 ? 0 : Math.exp(-.5*z*z);
  return {geometry,project,point,delta,clamp,mix,gaussian};
})();

/*
 * Kern, Kantenauslauf und zwei weiche Lichtanteile. Das Profil ist an
 * Visual Master 4.10 angepasst und für ein sRGB-Ziel kalibriert.
 * Die Geometrie kann für beliebige Radien wiederverwendet werden.
 */
const Specular = (() => {
  const {gaussian:G, clamp, mix, delta, point}=Glass;
  const originalWidth = {nav: 6.7, panel: 8.2};
  const styles={
    nav:{edge:[255,232,189], tint:[255,244,211], edgeAlpha:.398, depth:.328,
      spec:1.16, sigma:.425, shoulder:11.75, softness:.625, level:39,
      near:[4.35,4.35,31], far:[1,28], colour:[1,.553,.20], edgeTint:[1,.72,.44]},
    panel:{edge:[247,233,206],tint:[255,253,241],edgeAlpha:.93,depth:.19,
      spec:.97,sigma:.53,shoulder:11.6,softness:1.79,level:49,
      near:[3.9,2.95,29],far:[3.32,28.6],colour:[1,.613,.235],edgeTint:[1,.624,.35]}
  };
  function tint(c,heat){return c.map((v,k)=>clamp(v+(76-heat)*[0,.0036,.0072][k],0,1.08))}
  // Schattierung eines Randes, Abstand s entlang des Umfangs. bg ist die
  // unbeleuchtete Fläche hinter der Kontur. out wird direkt beschrieben.
  function prepare(id,p,g,centre,visible={edge:true,core:true,bloom:true},energy=1){
    const t=styles[id], isNav=id==='nav', [cx,cy]=point(g,centre);
    const hue=tint(t.colour,p.warmth), shoulderTint=tint(t.edgeTint,p.warmth);
    const peak=t.tint.map((c,k)=>clamp(c+(76-p.warmth)*[0,.25,.57][k],0,255));
    const intensity=visible.core?energy*p.power/100:0, glow=visible.bloom?energy*p.glow/100:0;
    const spread=p.width/2.355, edge=p.rim/2.355, relief=p.relief/100;
    const reach=p.reach, reach2=reach*reach, farWidth=t.far[0]*reach;
    const k=1/(farWidth*farWidth), power=p.fall/2;
    const shoulder=t.shoulder*Math.sqrt(p.width/originalWidth[id]);
    function paint(out,off,bg,j,x,y,s,d) {
      const along=delta(g,s,centre);
      const near=Math.abs(d)<4.5;

      // Die Tönung der ruhenden Kante reagiert auf die lokale Grundfarbe.
      // Die unteren Kanten an der Düne bleiben dadurch dezent.
      let edgeStrength=0;
      if(visible.edge&&near){
        const u=clamp((x-g.x)/g.w), v=clamp((y-g.y)/g.h);
        const diffuse=isNav?t.edgeAlpha*(1-.092*v):
            clamp(.507+.00252*(bg[j]-60)+.13*(1-v)+.10*u*(1-.72*v)-.046*u*(1-v),.38,t.edgeAlpha+.04);
        const rimWidth=isNav?edge:edge*(1-.13*v+.04*u);
        edgeStrength=diffuse*G(d/rimWidth);
      }
      const shade=visible.edge&&near?1-relief*t.depth*G(d/(isNav?1.32:1.19)):1;
      const hot=(intensity&&near)?clamp(intensity*t.spec*G(along/spread)*G(d/t.sigma)):0;
      const band=intensity&&Math.abs(d)<4.8*t.softness?intensity*t.level*G(along/shoulder)*G(d/t.softness):0;
      let ambient=0;
      if(glow){
        // Der enge Saum folgt dem Bogen. Der breite Schein darf die
        // Kontur verlassen. Im Inneren wechselt er weich auf Radialabstand.
        const r2=(x-cx)*(x-cx)+(y-cy)*(y-cy);
        let narrow, wide;
        if(isNav){
          narrow=r2/(t.near[0]*t.near[0]);
          wide=r2/reach2;
        }else{
          const fade=clamp((-d-g.r*.55)/(.43*g.r));
          narrow=(along/t.near[0])**2+(d/t.near[1])**2;
          wide=mix(along*along*k+d*d/reach2,r2/reach2,fade);
        }
        ambient=glow*((narrow>20?0:t.near[2]*Math.exp(-.5*narrow))+
            (wide>110?0:t.far[1]*Math.exp(-.5*(power===1?wide:Math.pow(wide,power)))));
      }
      for(let c=0;c<3;c++){
        const glass=mix(bg[j+c]*shade,t.edge[c],edgeStrength);
        const spill=ambient*hue[c]+band*shoulderTint[c];
        out[off+c]=mix(Math.min(255,glass+spill),peak[c],hot);
      }
      return 1 - shade * (1-edgeStrength) * (1-hot);
    }
    return paint;
  }
  return {prepare};
})();

// AP2.3c.3 · selected study profiles, in CSS pixels. Keep the original
// shoulder widths above as the calibration reference.
export const profiles = {
  nav: {power:165, width:5.2, warmth:70, glow:110, reach:13.6, fall:2, rim:1.18, relief:85},
  panel: {power:165, width:5.2, warmth:86, glow:110, reach:5, fall:2, rim:1.44, relief:100},
};

export function glassProfile(id, box, x, y, energy) {
  const g = Glass.geometry(box.x, box.y, box.w, box.h, box.r);
  const [centre] = Glass.project(g, x, y);
  const paint = Specular.prepare(id, profiles[id], g, centre, undefined, energy);
  return (out, bg, px, py) => {
    const [s, d] = Glass.project(g, px, py);
    return paint(out, 0, bg, 0, px, py, s, d);
  };
}
