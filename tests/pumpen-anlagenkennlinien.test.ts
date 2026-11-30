import {describe,it,expect} from 'vitest';
import {example,newElement,normalize,changeDiameter,outDiameter,elementResult,friction,systemPressure,operatingPoint,pumpPressure,heightDifference,validate,lossCoefficient} from '../src/apps/pumpen-anlagenkennlinien/logic';
describe('Pumpen und Anlagen: unabhängige Referenzfälle',()=>{
 it('Hagen–Poiseuille: 10 m, 10 mm, 1 l/min, Wasser mit 1 mPa s',()=>{
  const m=example();m.density=1000;m.viscosity=1;const e={...newElement('pipe'),diameter:10,length:10};
  // Analytical pressure 128 mu L Q / (pi D^4) = 679.061 Pa.
  expect(elementResult(e,.06,m).pressure).toBeCloseTo(679.0610905,5);
  expect(elementResult({...e,roughness:.5},.06,m).pressure).toBeCloseTo(elementResult(e,.06,m).pressure,10);
 });
 it('Colebrook reference and continuous transition endpoints',()=>{
  expect(friction(1e5,.001)).toBeCloseTo(.0221745359,8);
  expect(friction(2300,0)).toBeCloseTo(64/2300,12);
  expect(friction(4000-1e-5,.001)).toBeCloseTo(friction(4000,.001),8);
 });
 it('static head uses net elevation and vanishes with gravity disabled',()=>{
  const m=example();m.elements=[{...newElement('pipe'),rise:5},{...newElement('pipe'),rise:-2}];m.tankRise=1;
  expect(heightDifference(m)).toBe(4);expect(systemPressure(m,0)).toBeCloseTo(998.2*9.80665*4,7);
  m.gravity=false;expect(systemPressure(m,0)).toBe(0);
 });
 it('free jet energy equals exit dissipation in a large tank at same elevation, no double count',()=>{
  const m=example();m.elements=[newElement('pipe')];m.gravity=false;m.entranceZeta=0;
  m.outletMode='jet';const jet=systemPressure(m,10);m.outletMode='tank';expect(systemPressure(m,10)).toBeCloseTo(jet,10);
  const v=10/3600/(Math.PI*.05**2/4);expect(jet-elementResult(m.elements[0],10,m).pressure).toBeCloseTo(m.density*v*v/2,8);
 });
 it('quadratic pump and quadratic boundary yield analytic intersection',()=>{
  const m=example();m.gravity=false;m.elements=[{...newElement('valve'),zeta:2}];m.entranceZeta=0;
  const area=Math.PI*.05**2/4;const k=3*m.density/2/(3600*area)**2;
  const q=Math.sqrt(3e5/(k+3e5/30**2));const p=operatingPoint(m);
  expect(p.q).toBeCloseTo(q,9);expect(p.pressure).toBeCloseTo(pumpPressure(m,p.q),6);
 });
 it('holds target after roughness changes; reports saturation',()=>{
  const m=example(1);m.mode='flow';const before=operatingPoint(m);m.elements[0].roughness=1;
  const after=operatingPoint(m);expect(before.q).toBeCloseTo(m.target,8);expect(after.q).toBeCloseTo(m.target,8);expect(after.speed).toBeGreaterThan(before.speed);
  m.target=100;expect(operatingPoint(m).status).toContain('nicht erreichbar');expect(operatingPoint(m).speed).toBe(1.5);
 });
 it('relief valve conserves flow and accounts for bypass power',()=>{
  const m=example(1);m.pump='displacement';m.pressureLimit=.2;m.elements[0].roughness=1;
  const p=operatingPoint(m);expect(p.pressure).toBeCloseTo(20000,7);expect(p.bypass).toBeGreaterThan(0);
  expect(p.total).toBeCloseTo(p.q+p.bypass,9);expect(p.shaft*m.efficiency).toBeCloseTo(p.pressure*p.total/3600,8);
  expect(systemPressure(m,p.q)).toBeCloseTo(p.pressure,6);
 });
 it('blocked displacement pump sends entire flow to relief',()=>{
  const m=example();m.pump='displacement';m.pressureLimit=.1;const p=operatingPoint(m);
  expect(p.q).toBe(0);expect(p.bypass).toBeGreaterThan(0);expect(p.shaft).toBeGreaterThan(0);
 });
 it('leakage can prevent pressure buildup below the relief setting',()=>{
  const m=example();m.pump='displacement';m.delivery=1;m.slip=10;m.pressureLimit=4;
  const p=operatingPoint(m);expect(p.q).toBe(0);expect(p.total).toBe(0);expect(p.pressure).toBeCloseTo(10000,8);
 });
 it('centrifugal pressure scales with density, independent of gravity checkbox',()=>{
  const m=example();const water=pumpPressure(m,10);m.density/=1000;expect(pumpPressure(m,10)).toBeCloseTo(water/1000,9);m.gravity=false;expect(pumpPressure(m,10)).toBeCloseTo(water/1000,9);
 });
 it('connection propagation stops at transitions and deletion stays consistent',()=>{
  let es=normalize([newElement('pipe'),newElement('bend'),newElement('transition'),newElement('pipe')]);
  es=changeDiameter(es,1,'in',60);expect(es.slice(0,3).map(e=>e.diameter)).toEqual([60,60,60]);expect(es[3].diameter).toBe(75);
  es=changeDiameter(es,2,'out',80);expect(es[3].diameter).toBe(80);
  es=normalize(es.filter((_,i)=>i!==2));expect(es.every((e,i)=>!i||e.diameter===outDiameter(es[i-1]))).toBe(true);
 });
 it('sudden enlargement Borda–Carnot reference',()=>{expect(lossCoefficient({...newElement('transition'),diameter:50,outlet:100})).toBeCloseTo(.5625,12);});
 it('empty, invalid rise and gravity-driven unsupported states are explicit',()=>{
  expect(operatingPoint(example(3)).status).toContain('unvollständig');const m=example();m.elements[0].rise=100;expect(validate(m)).not.toHaveLength(0);
  m.elements=[{...newElement('pipe'),length:100,rise:-100}];expect(operatingPoint(m).status).toContain('außerhalb');
 });
});
