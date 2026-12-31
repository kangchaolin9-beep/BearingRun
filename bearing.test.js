'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const B=require('./bearing');
function near(x,y,tol=1e-9){
  assert.ok(Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),`${x} vs ${y}`);
}
const single=(v={},s={})=>({...B.defaults(),span:400,gear:200,wheel:300,ca:10,cb:10,
  stages:[{h:2,rpm:1000,gy:-2000,gz:0,wy:0,wz:0,...v}],...s});
test('constant load at mid-span matches the basic rating equation for both exponents',()=>{
  for(const [type,p] of [['ball',3],['roller',10/3]]){
    const a=B.solve(single({},{type}));
    for(const k of ['A','B']){
      near(a[k].eq,1000);near(a[k].million,10**p);
      near(a[k].runLife,1e6*10**p/(60*1000));near(a[k].bias,1);
      near(a[k].required,1000*(a.s.target*60*1000/1e6)**(1/p));
      near(a[k].fullLife,a[k].runLife);
    }
  }
});
test('overhung load reverses one reaction, and the bearing load is a resultant',()=>{
  const r=B.solve(single({gy:0,wy:-600,wz:800},{wheel:500})).rows[0];
  near(r.ay,-150);near(r.az,200);near(r.by,750);near(r.bz,-1000);
  near(r.A,250);near(r.B,1250);
});
test('force and moment residuals vanish in both transverse planes',()=>{
  for(let i=0;i<=100;i++){
    const s=single({gy:3500*Math.sin(i),gz:-i*5,wy:420*Math.cos(i),wz:i*80},{gear:-200+i*8,wheel:600-i*8});
    const r=B.solve(s).rows[0];
    for(const k of ['y','z']){
      near(r['a'+k]+r['b'+k]+r['g'+k]+r['w'+k],0);
      near(r['b'+k]*s.span+r['g'+k]*s.gear+r['w'+k]*s.wheel,0);
    }
  }
});
test('two-stage life uses revolution shares instead of clock shares',()=>{
  const s=single({h:1,rpm:1000});
  s.stages.push({...s.stages[0],h:2,rpm:500,gy:-4000});
  const a=B.solve(s);
  near(a.A.eq,1000*Math.cbrt(4.5));near(a.A.arithmetic,1500);
  near(a.A.d,.06*(.1**3+.2**3));near(a.rows[1].shareA,800/9);
  near(a.A.runLife,3/a.A.d);near(a.meanRPM,2000/3);
});
test('parking contributes elapsed hours and reactions but no rolling cycles',()=>{
  const s=single(),base=B.solve(s);
  s.stages.push({...s.stages[0],rpm:0,h:6,gy:-6000});
  const v=B.solve(s);
  near(v.running,base.running);near(v.A.peak,3000);near(v.A.runLife,base.A.runLife);
  near(v.A.fullLife,4*base.A.runLife);near(v.rows[1].dA,0);near(v.rows[1].shareA,0);
});
test('no rotation or no rolling load does not produce a numeric life',()=>{
  for(const s of [single({rpm:0}),single({gy:0})]){
    const a=B.solve(s);
    assert.equal(a.life,null);assert.equal(a.critical,null);assert.equal(a.A.runLife,null);
    assert.equal(a.A.required,null);assert.equal(a.A.top,null);assert.equal(a.rows[0].shareA,null);
    assert.ok(!/Infinity|NaN|undefined/.test(B.summaryCSV(a)+B.outputCSV(a)+B.scanCSV(B.scan(s))));
    assert.equal(B.scan(s).best,null);
  }
  assert.equal(B.solve(single({rpm:0})).A.eq,null);
  near(B.solve(single({gy:0})).A.eq,0);
});
test('one completely unloaded support is reported separately',()=>{
  const a=B.solve(single({},{gear:400}));
  assert.equal(a.critical,'B');assert.equal(a.A.runLife,null);near(a.B.eq,2000);
});
test('doubling all loads divides life by 2^p while doubling duration changes no life',()=>{
  for(const type of ['ball','roller']){
    const s={...B.defaults(),type},a=B.solve(s);
    const t=B.solve({...s,stages:s.stages.map(r=>({...r,h:r.h*2}))});
    const b=B.solve({...s,stages:s.stages.map(r=>({...r,gy:r.gy*2,gz:r.gz*2,wy:r.wy*2,wz:r.wz*2}))});
    for(const k of ['A','B']){
      near(t[k].runLife,a[k].runLife);near(t[k].d,2*a[k].d);
      near(b[k].runLife*2**a.p,a[k].runLife);near(b[k].eq,2*a[k].eq);
    }
  }
});
test('rotating every transverse force by a quarter turn keeps duty and life',()=>{
  const s=B.defaults(),a=B.solve(s);
  const b=B.solve({...s,stages:s.stages.map(r=>({...r,gy:-r.gz,gz:r.gy,wy:-r.wz,wz:r.wy}))});
  for(const k of ['A','B'])near(a[k].runLife,b[k].runLife);
});
test('default heavy stage dominates fatigue on B',()=>{
  const a=B.solve(B.defaults());
  assert.equal(a.critical,'B');assert.equal(a.B.top,3);
  near(a.B.eq,2040.75683276);near(a.B.runLife,14448.4978549);
  near(a.B.bias,2.58494137555);near(a.rows[2].shareB,68.5559841347);
  near(a.B.required,13669.6256784);near(a.revs,140250);
  for(const k of ['A','B'])near(a.rows.reduce((x,r)=>x+r['share'+k],0),100);
});
test('position sweep minimizes the worse duty value over the full sampled grid',()=>{
  const s=B.defaults(),v=B.scan(s);
  near(v.step,4.5);near(v.points[0].wheel,-180);near(v.points.at(-1).wheel,540);
  near(v.best.wheel,279);near(v.best.life,48861.2225756);
  for(const t of v.points){
    assert.ok(t.max>=v.best.max);assert.ok(t.life<=v.best.life);
    near(t.max,B.solve({...s,wheel:t.wheel}).damage);
  }
  assert.equal(B.scan(single()).best,null);
});
test('input CSV round trips and rejects mismatched geometry, blank cells or invalid data',()=>{
  const s=B.defaults(),csv=B.inputCSV(s);
  assert.deepEqual(B.parse('\uFEFF'+csv.replaceAll('\n','\r\n')),s);
  for(const t of [csv.replace('360,','320,'),csv.replace('450,',','),csv.replace('450,','NaN,'),
    csv.replace('450,','-1,'),csv.replace('450,','=1+1,'),csv.replace('span_mm','span'),csv.split('\n')[0]])
    assert.throws(()=>B.parse(t));
  for(const fix of [{span:0},{gear:-181},{wheel:541},{ca:0},{cb:NaN},{target:0},{type:'cyl'},{stages:[]},
    {stages:Array(13).fill(s.stages[0])}])assert.throws(()=>B.solve({...s,...fix}));
});
test('SpurMatch mapping transfers only rpm and the two signed gear forces',()=>{
  const source='Ft_N,output_rpm,z1,Fr_N,z2\n596.8310366,320,20,217.2287322,60\n';
  const [gear]=B.readGears(source),s=B.defaults(),t=B.applyGear(s,0,gear);
  assert.deepEqual(t.stages[0],{...s.stages[0],rpm:320,gy:-596.8310366,gz:217.2287322});
  assert.deepEqual(t.stages.slice(1),s.stages.slice(1));
  assert.equal(s.stages[0].rpm,450);
  for(const bad of [source.replace('Ft_N','Fr_N'),source.replace('320','-50'),source.replace('20,217','1.25,217'),source.replace('z1','Z')])
    assert.throws(()=>B.readGears(bad));
  assert.throws(()=>B.applyGear(s,17,gear));
});
test('exported figures cover negative reactions, stops and both transverse planes',()=>{
  const G=require('./render');
  for(const s of [B.defaults(),single({rpm:0}),single({gy:0}),single({wz:-2500},{wheel:-200,type:'roller'})]){
    const a=B.solve(s),v=B.scan(s);
    for(const p of ['y','z']){
      const img=G.sheet(a,v,0,p)+G.assembly(a,0,p,true)+G.sweep(a,v,true);
      assert.doesNotMatch(img,/NaN|Infinity|undefined/);
      assert.ok(img.includes(p.toUpperCase()+' 平面'));
    }
  }
});
test('duty export preserves precision including very small positive durations',()=>{
  const s=single({h:.001,rpm:.01,gy:-Math.PI,wz:Math.E},{type:'roller'});
  assert.deepEqual(B.parse(B.inputCSV(s)),s);
  const a=B.solve(s);
  for(const table of [B.inputCSV(s),B.outputCSV(a),B.summaryCSV(a),B.scanCSV(B.scan(s))]){
    assert.doesNotMatch(table,/NaN|Infinity|undefined/);
    const widths=table.trimEnd().split('\n').map(row=>row.split(',').length);
    assert.equal(new Set(widths).size,1);
  }
});
