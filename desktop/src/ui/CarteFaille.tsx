import { useEffect, useRef } from 'react';
import carte from '../assets/carte/carte-faille.jpg';
import masque from '../assets/carte/masque-carte.jpg';
import { calme } from './mouvement';

/** Ordre des lanes éclairées : 0 top, 1 jungle, 2 mid, 3 bot. */
export interface Eclairage {
  role: 0 | 1 | 2 | 3;
  /** Couleur du palier du joueur survolé, en hexadécimal (#39d58b). */
  couleur: string;
}

const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D img,msk;uniform vec2 S,M;uniform float T,amt,seen,rise,scan,dpr;uniform vec3 tint;uniform vec4 role;out vec4 o;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 px=vec2(gl_FragCoord.x,S.y*dpr-gl_FragCoord.y)/dpr/S.x; // unités : largeur de fenêtre
  vec2 uv=px/vec2(1.,.625);vec3 ink=vec3(.004,.030,.052);
  if(uv.y>1.){o=vec4(ink,1);return;}
  float cp=cos(.56),sp=sin(.56);vec2 n=vec2(px.x-.5,.26-px.y)/1.55;float z=n.y*4.3/(sp-n.y*cp);vec2 g=vec2(n.x*(4.3+z*cp),z);
  vec3 mk=texture(msk,uv).rgb;float wat=smoothstep(.35,.8,mk.r);
  float r1=ns(vec2(g.x-g.y,g.x+g.y)*vec2(16.,34.)+vec2(-T*.5,T*.15)),r2=ns(vec2(g.x-g.y,g.x+g.y)*vec2(38.,70.)+vec2(-T*.9,-T*.2));
  vec3 c=texture(img,uv+wat*(vec2(r1,r2)-.5)*vec2(.0022,.0030)).rgb;
  c+=wat*smoothstep(.66,.92,r1*.55+r2*.5)*vec3(.16,.30,.32);
  vec2 q=abs(g)-.468;float box=length(max(q,0.))+min(max(q.x,q.y),0.)-.37;
  float side=smoothstep(.078,.040,abs(box)),mid=smoothstep(.078,.040,abs(g.x-g.y)*.7071)*step(abs(g.x+g.y),1.7),in_=smoothstep(-.05,-.10,box);
  float up=step(g.x,g.y),lane=max(side,mid);
  float hit=(role.x*side*up+role.w*side*(1.-up)+role.z*mid+role.y*in_*(1.-lane)*.55)*amt;
  float mist=ns(g*2.2+vec2(T*.05,T*.02))*.6+ns(g*5.+vec2(-T*.06,T*.04))*.4;
  float d=length(g-M);float eye=smoothstep(.50,.10,d)*seen;
  float bs=min(length(g+.95),length(g-.95));hit*=smoothstep(.62,.72,bs);float vis=.98+.55*eye+.45*hit;vis*=mix(1.12,.80,smoothstep(.35,.75,mist)*(1.-eye));
  vec3 night=c*mix(vec3(.62,.86,1.12),vec3(1.),clamp(vis*1.1-.2,0.,1.));
  vec3 col=night*vis;
  float hot=max(max(c.r,c.b)-c.g*1.08,0.);col+=c*hot*.30*(1.+.25*sin(T*1.6)); // cristaux et fosses restent allumés la nuit
  col=mix(col,(col+.10)*tint*1.35,clamp(hit,0.,1.)*.55*max(lane,role.y));
  float e=length(g)-rise*2.6;col=mix(ink*1.5,col,smoothstep(.05,-.45,e));
  float w=length(g)-scan;float ring=exp(-w*w*260.)*step(.001,scan);col+=vec3(.95,.76,.40)*ring*(.25+c);
  col=mix(col,ink,smoothstep(.84,1.,uv.y));col=mix(col,ink,.55*smoothstep(.30,.5,abs(px.x-.5)));
  o=vec4(col,1);
}`;
type Trois = [number, number, number];
type Quatre = [number, number, number, number];
const melange = <T extends number[]>(a: T, b: T, k: number): T => a.map((v, i) => v + (b[i]! - v) * k) as T;

/**
 * Fond de l'accueil : la carte peinte, avec l'eau, la brume et la lumière ajoutées par la carte graphique.
 * L'image fixe reste dessous : sans WebGL 2, l'écran est simplement immobile.
 * Limité à 30 images par seconde, en pause quand la fenêtre est masquée ou quand l'accueil est quitté.
 */
export function CarteFaille({ eclairage, recherche = false }: { eclairage: Eclairage | null; recherche?: boolean }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const voulu = useRef({ eclairage, recherche });
  voulu.current = { eclairage, recherche };

  useEffect(() => {
    const c = toile.current;
    const gl = c?.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!c || !gl) return;
    let fini = false;
    let raf = 0;
    const etat = { t: 7, dernier: 0, levee: calme() ? 1 : 0, onde: 0, vu: 0, vuVoulu: 0, force: 0, souris: [0, 0.1] as [number, number], cible: [0, 0.1] as [number, number], role: [0, 0, 0, 0] as Quatre, teinte: [1, 1, 1] as Trois };

    const p = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, code);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return;
    const u = (n: string) => gl.getUniformLocation(p, n);
    const U = { img: u('img'), msk: u('msk'), S: u('S'), M: u('M'), T: u('T'), amt: u('amt'), seen: u('seen'), rise: u('rise'), scan: u('scan'), dpr: u('dpr'), tint: u('tint'), role: u('role') };
    const tampon = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);

    const texture = async (unite: number, url: string) => {
      const im = new Image();
      im.src = url;
      await im.decode();
      if (fini) return;
      gl.activeTexture(gl.TEXTURE0 + unite);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };

    const dessine = () => {
      const d = Math.min(window.devicePixelRatio || 1, 1.5);
      const W = Math.max(1, c.clientWidth);
      const H = Math.max(1, c.clientHeight);
      const w = Math.round(W * d);
      const h = Math.round(H * d);
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(U.img, 0);
      gl.uniform1i(U.msk, 1);
      gl.uniform2f(U.S, W, H);
      gl.uniform2f(U.M, ...etat.souris);
      gl.uniform1f(U.T, etat.t);
      gl.uniform1f(U.dpr, d);
      gl.uniform1f(U.amt, etat.force);
      gl.uniform1f(U.seen, etat.vu);
      gl.uniform1f(U.rise, etat.levee);
      gl.uniform1f(U.scan, etat.onde);
      gl.uniform3f(U.tint, ...etat.teinte);
      gl.uniform4f(U.role, ...etat.role);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const rapproche = (k: number) => {
      const e = voulu.current.eclairage;
      if (e) {
        etat.role = melange(etat.role, [0, 1, 2, 3].map((i) => (i === e.role ? 1 : 0)) as Quatre, k);
        etat.teinte = melange(etat.teinte, [1, 3, 5].map((i) => parseInt(e.couleur.slice(i, i + 2), 16) / 255) as Trois, k);
      }
      etat.force += ((e ? 1 : 0) - etat.force) * k;
      etat.vu += (etat.vuVoulu - etat.vu) * k;
      etat.souris = melange(etat.souris, etat.cible, k);
    };

    const boucle = (maintenant: number) => {
      if (fini) return;
      raf = requestAnimationFrame(boucle);
      if (maintenant - etat.dernier < 30) return;
      const dt = Math.min(0.1, (maintenant - etat.dernier) / 1000);
      etat.dernier = maintenant;
      const fixe = calme();
      if (!fixe) etat.t += dt;
      etat.levee = fixe ? 1 : Math.min(1, etat.levee + dt / 1.8);
      etat.onde = voulu.current.recherche && !fixe ? (etat.onde + dt * 1.3) % 1.7 : 0;
      rapproche(fixe ? 1 : 1 - Math.exp(-dt * 6));
      dessine();
    };

    const bouge = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width - 0.5) / 1.55;
      const ny = (0.26 - (e.clientY - r.top) / r.width) / 1.55;
      const zz = Math.max(-1.6, Math.min(1.6, (ny * 4.3) / (Math.sin(0.56) - ny * Math.cos(0.56))));
      etat.cible = [nx * (4.3 + zz * Math.cos(0.56)), zz];
      etat.vuVoulu = calme() ? 0 : 1;
    };
    const sort = () => {
      etat.vuVoulu = 0;
    };
    window.addEventListener('pointermove', bouge);
    document.documentElement.addEventListener('pointerleave', sort);

    void Promise.all([texture(0, carte), texture(1, masque)])
      .then(() => {
        if (fini) return;
        c.style.opacity = '1';
        raf = requestAnimationFrame(boucle);
      })
      .catch(() => undefined); // l'image fixe reste affichée

    return () => {
      fini = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', bouge);
      document.documentElement.removeEventListener('pointerleave', sort);
      gl.deleteProgram(p);
      gl.deleteBuffer(tampon);
    };
  }, []);

  return (
    <div className="carte" aria-hidden>
      <img className="carte__image" src={carte} alt="" draggable={false} />
      <canvas ref={toile} className="carte__toile" />
      <span className="carte__voile" />
    </div>
  );
}
