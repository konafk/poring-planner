// ---- animated looks (the Stylist's preview): a look turns through the client's 8 directions and plays stand, walk, sit or attack, from
// every frame of its sprites (data/looks/, tools/export_look_frames.py). Each piece (body, hair style, headgear, garment, weapon, shield) is a file
// loaded the first time a look shows it; bodies and hair are palette indices, coloured with the clothes or hair colour like the still
// looks, headgear and garments are in their own colours ----
const LOOKS={},LOOK_CB={},LOOK_HAS={};
(typeof LOOK_FILES!=="undefined"?Object.entries(LOOK_FILES):[]).forEach(([k,ks])=>ks.forEach(x=>LOOK_HAS[k+"/"+x]=1));
// a piece's file calls this as it loads; it's ready once its sheet has
function LOOKS_ADD(key,p){const im=new Image();im.onload=()=>{p.im=im;LOOKS[key]=p;(LOOK_CB[key]||[]).splice(0).forEach(f=>f())};im.src=p.sheet}
// a piece once it's ready, else null: asks for its file (once), and calls cb when it's in
function lookPiece(key,cb){if(LOOKS[key])return LOOKS[key];if(!LOOK_HAS[key])return null;
  if(!LOOK_CB[key]){LOOK_CB[key]=[];const s=document.createElement("script");s.src=`data/looks/${key}.js`;document.head.append(s)}
  if(cb&&!LOOK_CB[key].includes(cb))LOOK_CB[key].push(cb);return null}
// the body key a weapon or shield piece is named by: a transcendent look holds its job's (the client's same sprites)
const lookHandKey=key=>key.replace("+","");
// a palette piece's sheet coloured with pal (index -> "rrggbb", ewPal), kept for the next frames (the last few colourings)
const LOOK_TINT=new Map();
function lookTinted(key,p,palKey,pal){const k=key+"|"+palKey;if(LOOK_TINT.has(k))return LOOK_TINT.get(k);
  const c=document.createElement("canvas");c.width=p.im.naturalWidth;c.height=p.im.naturalHeight;const g=c.getContext("2d",{willReadFrequently:true});
  g.drawImage(p.im,0,0);const d=g.getImageData(0,0,c.width,c.height),x=d.data;
  for(let i=0;i<x.length;i+=4){const rgb=x[i+3]&&pal[x[i]];if(rgb){x[i]=parseInt(rgb.slice(0,2),16);x[i+1]=parseInt(rgb.slice(2,4),16);x[i+2]=parseInt(rgb.slice(4),16);x[i+3]=255}else x[i+3]=0}
  g.putImageData(d,0,0);if(LOOK_TINT.size>40)LOOK_TINT.delete(LOOK_TINT.keys().next().value);LOOK_TINT.set(k,c);return c}
// the directions as the client numbers them (0 facing you, then clockwise as seen from above), and the actions the preview plays
const LOOK_DIRS=["S","SW","W","NW","N","NE","E","SE"];
// (keys as tools/export_look_frames.py's ACTIONS); a look shows the ones its body's file has. Attack 1, 2 and 3 are the client's three
// attack motions (which one plays in game goes by the weapon); Dead plays once and stays down
const LOOK_ACTS=[["stand","Stand"],["walk","Walk"],["sit","Sit"],["ready","Ready"],["pickup","Pick up"],["attack","Attack 1"],["attack2","Attack 2"],
  ["attack3","Attack 3"],["cast","Cast"],["hurt","Hurt"],["dead","Dead"]];
// the actions a body's file has, in LOOK_ACTS' order (null while it loads)
const lookActs=p=>p?LOOK_ACTS.filter(([k])=>(p.act[k]||[]).some(d=>d.f.length)):null;
// one frame's layers [image, x, y, mirror, scale x, scale y] drawn with the sprite's origin at (ox, oy), as the client does: each image
// centred on its x, y, flipped when mirrored
function lookLayers(g,src,p,fr,ox,oy){for(const [i,x,y,m,sx,sy] of fr[0]){const [X,Y,w,h]=p.img[i],W=Math.max(1,Math.round(w*Math.abs(sx))),H=Math.max(1,Math.round(h*Math.abs(sy)));
  const l=ox+x-Math.floor(W/2),t=oy+y-Math.floor(H/2);
  if(m){g.save();g.translate(l+W,t);g.scale(-1,1);g.drawImage(src,X,Y,w,h,0,0,W,H);g.restore()}else g.drawImage(src,X,Y,w,h,l,t,W,H)}}
// an effect's layer at frame f of its loop: {i: picture, x, y, l, r, t, b, a: turn, o: opacity 0-1}, or null while it doesn't show. Its keys
// are poses (type 0) and, at the same frame, what changes per frame until the next pose (type 1), as the client plays its effect files
function fxLayer([tex,keys],f){let p=-1,m=-1,last=0,lastPose=0;
  keys.forEach((k,i)=>{if(k[0]<=f){if(k[1]===0)p=i;else m=i}last=Math.max(last,k[0]);if(k[1]===0)lastPose=Math.max(lastPose,k[0])});
  if(p<0||m<0&&last<f)return null;const k=keys[p],d=keys[m],out=(v,i)=>({i:tex[Math.max(0,Math.floor(i))%tex.length],x:v[2],y:v[3],l:v[4],r:v[5],t:v[6],b:v[7],a:v[11],o:Math.min(1,Math.max(0,v[12]/255))});
  if(m!==p+1||d[0]!==k[0])return m>=0&&lastPose<=k[0]?null:out(k,k[8]);
  const n=f-k[0],v=k.map((x,i)=>i>1?x+d[i]*n:x),L=tex.length;
  return out(v,d[9]===1?k[8]+d[8]*n:d[9]===2?Math.min(k[8]+d[10]*n,L-1):d[9]===3?(k[8]+d[10]*n)%L:d[9]===4?((k[8]-d[10]*n)%L+L)%L:0)}
// effect e (its file p) t ms into its loop, the character's feet at (fx, fy). The client places it by COSTUME_LOOKS.effect: up from the head
// in its own units, -11 being the feet (about 7 pixels each)
const FX_PX=7;
function fxDraw(g,p,[px,py],t,fx,fy){const f=Math.floor(t*p.fps/1000)%Math.max(1,p.max);g.save();g.imageSmoothingEnabled=true;
  for(const ly of p.layers){const s=fxLayer(ly,f);if(!s||!s.o||s.l===s.r||s.t===s.b)continue;const [X,Y,w,h]=p.img[s.i];
    g.save();g.globalAlpha=s.o;if(ly[2])g.globalCompositeOperation="lighter";g.translate(fx+px*FX_PX+s.x,fy-(py+11)*FX_PX+s.y);g.rotate(s.a*Math.PI/180);
    g.scale(s.r<s.l?-1:1,s.b<s.t?-1:1);g.drawImage(p.im,X,Y,w,h,Math.min(s.l*(s.r<s.l?-1:1),s.r*(s.r<s.l?-1:1)),Math.min(s.t*(s.b<s.t?-1:1),s.b*(s.b<s.t?-1:1)),Math.abs(s.r-s.l),Math.abs(s.b-s.t));g.restore()}
  g.restore()}
// the look o ({job, trans, ride (true or "peco"), sex, hair, color, dye, worn: wornOf's}) doing act facing dir, t ms into the action, drawn on the canvas g with
// the feet at (fx, fy). The body's frame follows the time; on standing and sitting the head and what's on it look straight ahead (frame 0,
// the client turns them with the head), else they follow the body's frame. Each attaches by its anchor to the body's; a garment goes
// behind the body, as the client draws it facing you, and over it when you see the back (NW, N, NE): over the body and under the head,
// or over the headgear too for the garments the client puts on its top layer (robe.top, IsTopLayer). The weapon goes over all of it and
// the shield too, but behind the body when it faces W to NE, as the client does; neither has an anchor (drawn from the feet, the body's
// place built into their frames). Returns false while a piece the
// look needs is still loading (onload is called when it's in)
function lookAnimDraw(g,o,act,dir,t,fx,fy,onload){const S=JOB_SPRITES,lb=lookBody(o.job,o.trans,o.ride),bj=lb.set;
  const sex=bj[o.sex]?o.sex:Object.keys(bj)[0],bodyKey=`body/${lb.key}-${sex}`;
  const body=lookPiece(bodyKey,onload),hairN=(S.head[sex]||{})[o.hair]?o.hair:1,hair=lookPiece(`hair/${hairN}-${sex}`,onload);
  if(!body||!hair)return false;
  const pk=lb.pal,pj=lb.job,bp=((S[pk]||{})[pj]||{})[sex],dye=bp&&o.dye<bp.c.length?o.dye:0;
  const hpal=S.hairPal[sex][hairN],color=o.color<hpal.c.length?o.color:0;
  // an action a piece's file doesn't have (exported before it was added) shows standing
  const acts=p=>p.act[act]||p.act.stand,bd=acts(body)[dir],n=bd.f.length;if(!n)return true;
  const still=act==="stand"||act==="sit",step=Math.floor(t/(Math.max(1,bd.d)*25)),fi=still?0:act==="dead"?Math.min(step,n-1):step%n,bf=bd.f[fi],ba=bf[1]||[0,0];
  const at=p=>{const d=acts(p)[dir],k=d.f.length;return k?d.f[still?0:fi%k]:null};
  const attach=(p,fr)=>{const a=fr[1]||ba;return [fx+ba[0]-a[0],fy+ba[1]-a[1]]};
  const CL=typeof COSTUME_LOOKS!=="undefined"&&COSTUME_LOOKS,rv=o.worn.robe,rkey=rv&&`robe/${rv}-${lb.key}-${sex}`;
  const robe=rkey&&lookPiece(rkey,onload),rf=robe&&at(robe),back=dir>=3&&dir<=5,over=back&&CL.robe.top.includes(rv);
  const heads=o.worn.head.map(v=>lookPiece(`head/${v}-${sex}`,onload));
  const hand=k=>{const v=o.worn[k],key=v&&`${k}/${v}-${lookHandKey(lb.key)}-${sex}`,p=key&&LOOK_HAS[key]&&lookPiece(key,onload),f=p&&at(p);
    return ()=>{if(f)lookLayers(g,p.im,p,f,fx,fy)}},weapon=hand("weapon"),shield=hand("shield"),shieldBack=dir>=2&&dir<=5;
  const drawRobe=()=>{if(rf)lookLayers(g,robe.im,robe,rf,...attach(robe,rf))};
  const fx2=(o.worn.effects||[]).map(e=>[CL.effect[e],lookPiece("effect/"+e,onload)]).filter(([at,p])=>at&&p),fxs=behind=>fx2.forEach(([at,p])=>{if(at[2]===behind)fxDraw(g,p,at,o.now||t,fx,fy)});
  fxs(true);
  g.imageSmoothingEnabled=false;
  if(!back)drawRobe();
  if(shieldBack)shield();
  lookLayers(g,lookTinted(bodyKey,body,`${pk},${pj},${sex},${dye}`,ewPal(bp,dye)),body,bf,fx,fy);
  if(back&&!over)drawRobe();
  const hf=at(hair);if(hf)lookLayers(g,lookTinted(`hair/${hairN}-${sex}`,hair,`${color}`,ewPal(hpal,color)),hair,hf,...attach(hair,hf));
  heads.forEach(h=>{const f=h&&at(h);if(f)lookLayers(g,h.im,h,f,...attach(h,f))});
  if(over)drawRobe();
  weapon();if(!shieldBack)shield();
  fxs(false);
  return true}
