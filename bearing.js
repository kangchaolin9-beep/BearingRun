'use strict';
const Bearing=(()=>{
  const keys=['span','gear','wheel','ca','cb','type','target'];
  const stages=['h','rpm','gy','gz','wy','wz'];
  const inputKeys='span_mm,gear_x_mm,wheel_x_mm,C_A_kN,C_B_kN,element,target_running_h,hours,rpm,gear_y_N,gear_z_N,wheel_y_N,wheel_z_N';
  function defaults(){
    return {span:360,gear:108,wheel:448,ca:8.2,cb:13.5,type:'ball',target:15000,
      stages:[
        {h:1,rpm:450,gy:-180,gz:65,wy:-250,wz:-190},
        {h:5.5,rpm:320,gy:-596.83,gz:217.23,wy:-1050,wz:-320},
        {h:.5,rpm:255,gy:-1600,gz:582,wy:-3240,wz:-1320},
        {h:1,rpm:0,gy:0,gz:0,wy:-240,wz:0}
      ]};
  }
  function range(x,a,b,name){
    if(!Number.isFinite(x)||x<a||x>b)throw Error(`${name}需在 ${a} 至 ${b} 之间。`);
  }
  function validate(s){
    if(!['ball','roller'].includes(s.type))throw Error('请选择球或滚子。');
    range(s.span,10,10000,'支承跨距 / mm ');
    for(const [x,name] of [[s.gear,'齿轮位置'],[s.wheel,'带轮位置']])
      range(x,-s.span*.5,s.span*1.5,name+' / mm ');
    range(s.ca,.01,10000,'轴承 A 的 C / kN ');range(s.cb,.01,10000,'轴承 B 的 C / kN ');
    range(s.target,1,1e7,'目标运转小时数');
    if(!Array.isArray(s.stages)||s.stages.length<1||s.stages.length>12)throw Error('一个循环需含 1 至 12 段工况。');
    for(const [i,row] of s.stages.entries()){
      const pre=`工况 ${i+1} 的`;
      range(row.h,.001,1e5,pre+'时长 / h ');
      range(row.rpm,0,1e5,pre+'转速 / r/min ');
      if(row.rpm>0&&row.rpm<.01)throw Error(pre+'转速应为零或不低于 0.01 r/min。');
      for(const k of stages.slice(2))range(row[k],-1e7,1e7,pre+'力分量 / N ');
    }
    return s;
  }
  function resolve(s,row){
    const by=-(row.gy*s.gear+row.wy*s.wheel)/s.span;
    const bz=-(row.gz*s.gear+row.wz*s.wheel)/s.span;
    const ay=-row.gy-row.wy-by,az=-row.gz-row.wz-bz;
    return {ay,az,by,bz,A:Math.hypot(ay,az),B:Math.hypot(by,bz)};
  }
  function solve(input){
    const s=validate(input),p=s.type==='ball'?3:10/3;
    const C={A:1000*s.ca,B:1000*s.cb};
    let hours=0,running=0,revs=0;
    const rows=s.stages.map((r,i)=>{
      const R=resolve(s,r),v=r.h*60*r.rpm;
      hours+=r.h;if(r.rpm>0)running+=r.h;revs+=v;
      return {...r,...R,i:i+1,revs:v,dA:v/1e6*(R.A/C.A)**p,dB:v/1e6*(R.B/C.B)**p};
    });
    function at(k){
      let d=0,mean=0,peak=0,top=null,highest=0;
      for(const row of rows){
        const part=row['d'+k];
        d+=part;mean+=row[k]*row.revs;
        peak=Math.max(peak,row[k]);
        if(part>highest){highest=part;top=row.i}
      }
      for(const row of rows)row['share'+k]=d>0?100*row['d'+k]/d:null;
      const eq=revs?C[k]*(1e6*d/revs)**(1/p):null;
      const arithmetic=revs?mean/revs:null;
      const runLife=d?running/d:null;
      return {C:C[k],eq,peak,d,top,arithmetic,
        bias:d?(eq/arithmetic)**p:null,runLife,
        fullLife:d?hours/d:null,million:d?revs/(d*1e6):null,
        required:d?C[k]*(s.target/runLife)**(1/p):null};
    }
    const A=at('A'),B=at('B');
    const critical=(A.d===0&&B.d===0)?null:A.d>=B.d?'A':'B';
    return {s,p,rows,hours,running,revs,meanRPM:running?revs/60/running:null,A,B,critical,
      damage:Math.max(A.d,B.d),life:critical?(critical==='A'?A:B).runLife:null};
  }
  function scan(s){
    validate(s);
    const points=[];
    let best=null;
    // 161 grid locations; include both supports and both limits.
    for(let j=-40;j<=120;j++){
      const wheel=s.span*(j/80);
      const v=solve({...s,wheel});
      const point={wheel,da:v.A.d,db:v.B.d,max:v.damage,life:v.life};
      points.push(point);
      if(!best||point.max<best.max)best=point;
    }
    const same=points.every(t=>t.max===points[0].max);
    return {points,best:same?null:best,step:s.span/80};
  }
  function csv(header,rows){
    return [header,...rows.map(row=>row.map(x=>x===null?'':typeof x==='number'?Number(x.toPrecision(12)):x).join(','))].join('\n')+'\n';
  }
  function inputCSV(s){
    validate(s);
    const config=keys.map(k=>s[k]);
    return [inputKeys,...s.stages.map(r=>config.concat(stages.map(k=>r[k])).join(','))].join('\n')+'\n';
  }
  function outputCSV(a){
    return csv('stage,hours,rpm,revolutions,Ay_N,Az_N,By_N,Bz_N,A_N,B_N,damage_A,damage_B,share_A_pct,share_B_pct',
      a.rows.map(r=>[r.i,r.h,r.rpm,r.revs,r.ay,r.az,r.by,r.bz,r.A,r.B,r.dA,r.dB,r.shareA,r.shareB]));
  }
  function summaryCSV(a){
    return csv('support,p,C_N,equivalent_N,arithmetic_N,life_bias_factor,peak_N,damage,L10_million_rev,running_h,elapsed_h,target_running_h,required_C_N',
      ['A','B'].map(k=>{
        const q=a[k];
        return [k,a.p,q.C,q.eq,q.arithmetic,q.bias,q.peak,q.d,q.million,q.runLife,q.fullLife,a.s.target,q.required];
      }));
  }
  function scanCSV(sweep){
    return csv('wheel_x_mm,damage_A,damage_B,max_damage,shorter_running_h',
      sweep.points.map(r=>[r.wheel,r.da,r.db,r.max,r.life]));
  }
  function lines(text,max){
    const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
    if(lines.length<2||lines.length>max+1)throw Error(`只接受 1 至 ${max} 行数据。`);
    return lines;
  }
  function numeric(s){
    const v=s.trim();
    if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v)||!Number.isFinite(+v))
      throw Error('CSV 中存在空项或无效数值。');
    return +v;
  }
  function parse(text){
    const rows=lines(text,12);
    if(rows.shift().trim()!==inputKeys)throw Error('请输入本项目导出的工况 CSV。');
    let s=null;
    for(const row of rows){
      const cells=row.split(',');
      if(cells.length!==keys.length+stages.length)throw Error('工况数据列数不正确。');
      const arr=cells.map((x,i)=>i===5?x.trim():numeric(x));
      if(!s)s={...Object.fromEntries(keys.map((k,i)=>[k,arr[i]])),stages:[]};
      if(keys.some((k,i)=>s[k]!==arr[i]))throw Error('各工况的轴系几何、额定载荷和目标需一致。');
      s.stages.push(Object.fromEntries(stages.map((k,i)=>[k,arr[i+keys.length]])));
    }
    return validate(s);
  }
  function readGears(text){
    const table=lines(text,50000),header=table.shift().split(',').map(x=>x.trim());
    const fields=['z1','z2','output_rpm','Ft_N','Fr_N'];
    if(new Set(header).size!==header.length||fields.some(k=>!header.includes(k)))
      throw Error('请选择 SpurMatch 导出的候选 CSV，需包含齿数、输出转速和两个力分量。');
    const index=fields.map(k=>header.indexOf(k));
    return table.map(line=>{
      const cells=line.split(',');
      if(cells.length!==header.length)throw Error('齿轮候选列数不正确。');
      const [z1,z2,rpm,ft,fr]=index.map(j=>numeric(cells[j]));
      if(![z1,z2].every(z=>Number.isInteger(z)&&z>0&&z<=10000))throw Error('齿数无效。');
      range(ft,0,1e7,'切向力');range(fr,0,1e7,'径向力');range(rpm,.01,1e5,'输出转速');
      return {z1,z2,rpm,gy:-ft,gz:fr};
    });
  }
  function applyGear(s,idx,gear){
    if(!Number.isInteger(idx)||!s.stages[idx])throw Error('工况序号无效。');
    const {rpm,gy,gz}=gear;
    return validate({...s,stages:s.stages.map((r,j)=>j===idx?{...r,rpm,gy,gz}:{...r})});
  }
  return {defaults,validate,resolve,solve,scan,inputCSV,outputCSV,summaryCSV,scanCSV,parse,readGears,applyGear};
})();
if(typeof module!=='undefined')module.exports=Bearing;
