export type Kind = 'pipe' | 'bend' | 'transition' | 'valve';
export interface Element { id: string; kind: Kind; diameter: number; outlet: number; length: number; rise: number; roughness: number; angle: number; radius: number; zeta: number; customZeta: boolean }
export interface Model {
 elements: Element[]; density: number; viscosity: number; medium: string; gravity: boolean;
 sourceHeight: number; outletMode: 'jet' | 'tank'; tankRise: number; entranceZeta: number;
 pump: 'centrifugal' | 'displacement'; speed: number; shutoff: number; freeFlow: number;
 delivery: number; slip: number; pressureLimit: number; efficiency: number;
 mode: 'fixed' | 'manual' | 'flow'; target: number;
}
export const kindNames: Record<Kind,string> = { pipe:'Rohr', bend:'Krümmer', transition:'Aufweitung / Verjüngung', valve:'Drosselventil' };
export const media = [
 {name:'Wasser (20 °C)',density:998.2,viscosity:1.002},
 {name:'Wasser–Glycerin, Lehrbeispiel',density:1150,viscosity:10},
 {name:'Luft (20 °C, Umgebungsdruck)',density:1.204,viscosity:.0181},
];
// Representative absolute roughness in mm, not guaranteed material constants.
export const materials = [{name:'Kunststoff / glattes Rohr',value:.0015},{name:'Gezogener Stahl, neu',value:.045},{name:'Gusseisen, neu',value:.26},{name:'Stark aufgeraut, Lehrbeispiel',value:1}];
export function newElement(kind:Kind, diameter=50):Element { return {id:crypto.randomUUID(),kind,diameter,outlet:kind==='transition'?diameter*1.5:diameter,length:10,rise:0,roughness:.045,angle:90,radius:1.5,zeta:2,customZeta:false}; }
export function outDiameter(e:Element) {return e.kind==='transition'?e.outlet:e.diameter;}
/** Propagate shared node diameters; transitions terminate each constant-diameter run. */
export function normalize(elements:Element[]):Element[] {
 return elements.map((e,i,all)=>({...e,diameter:i?outDiameter(all[i-1]):e.diameter})).reduce<Element[]>((all,e)=>{if(all.length)e.diameter=outDiameter(all[all.length-1]);all.push(e);return all;},[]);
}
export function changeDiameter(elements:Element[], index:number, side:'in'|'out', value:number):Element[] {
 const next=elements.map(e=>({...e}));
 let start=index;
 if(side==='out' && next[index].kind==='transition') {next[index].outlet=value;start=index+1;}
 else {while(start>0 && next[start-1].kind!=='transition')start--;if(start>0)next[start-1].outlet=value;}
 for(let i=start;i<next.length;i++){next[i].diameter=value;if(next[i].kind==='transition')break;}
 return normalize(next);
}
export function example(index=0):Model {
 const elements=index===3?[]:[newElement('pipe'),newElement('bend'),newElement('pipe'),newElement('valve')];
 if(elements.length){elements[0].length=index===1?150:20;elements[2].length=15;elements[2].rise=index===0?5:0;elements[3].zeta=index===2?35:2;}
 return {elements,density:998.2,viscosity:1.002,medium:media[0].name,gravity:true,sourceHeight:0,outletMode:index===0?'tank':'jet',tankRise:0,entranceZeta:.5,pump:'centrifugal',speed:1,shutoff:3,freeFlow:30,delivery:18,slip:.5,pressureLimit:4,efficiency:.7,mode:'fixed',target:12};
}
export function format(n:number):string {if(!Number.isFinite(n))return '–';if(n!==0&&(Math.abs(n)<.1||Math.abs(n)>=10000))return n.toExponential(1).replace('.',',');return n.toLocaleString('de-DE',{maximumFractionDigits:1});}
export function velocity(q:number,d:number){return q/3600/(Math.PI*(d/1000)**2/4);}
export function reynolds(q:number,d:number,m:Model){return m.density*velocity(q,d)*(d/1000)/(m.viscosity/1000);}
/** Darcy friction factor: laminar, Colebrook iteration, linear transition blend.
 * Transitional flow is uncertain; the blend is an explicit teaching approximation. */
export function friction(re:number,relativeRoughness:number):number {
 if(re<=0)return 0;if(re<=2300)return 64/re;
 const turbulent=(r:number)=>{let x=7;for(let i=0;i<35;i++)x=-2*Math.log10(relativeRoughness/3.7+2.51*x/r);return 1/x**2;};
 if(re>=4000)return turbulent(re);
 const t=(re-2300)/1700;return (1-t)*64/re+t*turbulent(re);
}
export function lossCoefficient(e:Element):number {
 if(e.kind==='valve'||e.customZeta)return e.zeta;
 if(e.kind==='bend')return (.13+.16/e.radius**2)*(e.angle/90); // Deliberately schematic geometry relation.
 if(e.kind==='transition') {
  const ratio=Math.min(e.diameter,e.outlet)/Math.max(e.diameter,e.outlet);
  return e.outlet>=e.diameter?(1-ratio**2)**2:.5*(1-ratio**2);
 }
 return 0;
}
export function elementResult(e:Element,q:number,m:Model){
 const d=e.kind==='transition'?Math.min(e.diameter,e.outlet):e.diameter;
 const v=velocity(q,d),re=reynolds(q,d,m),lambda=friction(re,e.roughness/d);
 const len=e.kind==='pipe'?e.length:e.kind==='bend'?e.radius*(d/1000)*e.angle*Math.PI/180:0;
 // Pipe/arc wall friction plus geometric loss; coefficients refer to the smaller bore.
 const zeta=lossCoefficient(e),pressure=(lambda*len/(d/1000)+zeta)*m.density*v*v/2;
 return {v,re,lambda,zeta,pressure};
}
export function heightDifference(m:Model){return m.elements.reduce((s,e)=>s+(e.kind==='pipe'?e.rise:0),0)+(m.outletMode==='tank'?m.tankRise:0);}
export function systemPressure(m:Model,q:number){
 const staticPressure=m.gravity?m.density*9.80665*heightDifference(m):0;
 if(!m.elements.length)return staticPressure;
 const first=m.elements[0],last=m.elements[m.elements.length-1];
 // Jet kinetic energy OR tank exit dissipation (K=1), never both.
 const boundary=m.density/2*(m.entranceZeta*velocity(q,first.diameter)**2+velocity(q,outDiameter(last))**2);
 return staticPressure+boundary+m.elements.reduce((s,e)=>s+elementResult(e,q,m).pressure,0);
}
export function pumpPressure(m:Model,q:number,speed=m.speed){
 if(m.pump==='centrifugal')return m.shutoff*1e5*(m.density/998.2)*(speed**2-(q/m.freeFlow)**2);
 return (m.delivery*speed-q)/m.slip*1e5;
}
function bisect(f:(x:number)=>number,lo:number,hi:number){for(let i=0;i<85;i++){const mid=(lo+hi)/2;if(f(mid)>0)hi=mid;else lo=mid;}return (lo+hi)/2;}
export function requiredSpeed(m:Model,q:number){const p=systemPressure(m,q);if(p<0)return null;return m.pump==='centrifugal'?Math.sqrt(p/(m.shutoff*1e5*m.density/998.2)+(q/m.freeFlow)**2):(q+m.slip*p/1e5)/m.delivery;}
export function operatingPoint(m:Model){
 const requested=m.mode==='flow'?requiredSpeed(m,m.target):m.speed;
 const speed=Math.max(.2,Math.min(1.5,requested??m.speed));
 const result={speed,requested,q:0,pressure:0,bypass:0,total:0,status:'',hydraulic:0,shaft:0};
 if(!m.elements.length)return {...result,status:'Anlage unvollständig: mindestens ein Element einsetzen.'};
 const maxQ=m.pump==='centrifugal'?m.freeFlow*speed:m.delivery*speed;
 const maxP=m.pump==='centrifugal'?pumpPressure(m,0,speed):Math.min(pumpPressure(m,0,speed),m.pressureLimit*1e5);
 const staticP=systemPressure(m,0);
 if(staticP>=maxP) {
  result.pressure=maxP;
  if(m.pump==='displacement'){result.pressure=maxP;result.total=Math.max(0,m.delivery*speed-m.slip*maxP/1e5);result.bypass=result.total;result.shaft=maxP*result.total/3600/m.efficiency;}
  return {...result,status:'Keine Vorwärtsförderung: statischer Gegendruck erreicht die Druckgrenze. Rückströmung ist nicht modelliert.'};
 }
 if(systemPressure(m,maxQ)<0)return {...result,status:'Schwerkraftgetriebener Betrieb außerhalb des Pumpenmodells (negative erforderliche Pumpendruckdifferenz).'};
 const q=bisect(q=>systemPressure(m,q)-pumpPressure(m,q,speed),0,maxQ);
 let actualQ=q,pressure=systemPressure(m,q),total=q;
 if(m.pump==='displacement' && pressure>maxP){pressure=maxP;actualQ=bisect(q=>systemPressure(m,q)-maxP,0,q);total=Math.max(0,m.delivery*speed-m.slip*maxP/1e5);}
 const bypass=Math.max(0,total-actualQ);
 let status=bypass>1e-7?'Überdruckventil offen: ein Teil des Förderstroms fließt zurück.':'Betriebspunkt gefunden.';
 if(m.mode==='flow' && (requested===null || Math.abs(actualQ-m.target)>1e-5))status+=' Sollvolumenstrom nicht erreichbar (Drehzahl-, Druck- oder Modellgrenze).';
 return {...result,q:actualQ,pressure,total,bypass,hydraulic:pressure*actualQ/3600,shaft:pressure*total/3600/m.efficiency,status};
}
export function validate(m:Model):string[] {
 const errors:string[]=[];
 if(!(m.density>0&&m.viscosity>0&&m.efficiency>0&&m.efficiency<=1))errors.push('Stoffwerte und Wirkungsgrad müssen positiv sein.');
 for(let i=0;i<m.elements.length;i++){const e=m.elements[i];if(i&&e.diameter!==outDiameter(m.elements[i-1]))errors.push('Anschlussdurchmesser sind inkonsistent.');if(e.kind==='pipe'&&Math.abs(e.rise)>e.length)errors.push(`Element ${i+1}: Höhenänderung darf die Rohrlänge nicht überschreiten.`);}
 return errors;
}
