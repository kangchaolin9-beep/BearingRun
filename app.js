'use strict';
(()=>{
  const $=id=>document.getElementById(id), B=Bearing, G=BearingPlot, f=G.fmt;
  const text=(id,v)=>{$(id).textContent=v};
  const places=['span','gear','wheel','ca','cb','target'];
  const labels={h:'时长 / h',rpm:'转速 / r/min',gy:'齿轮 Y / N',gz:'齿轮 Z / N',wy:'带轮 Y / N',wz:'带轮 Z / N'};
  const fields=Object.keys(labels);
  let index=1,plane='y',a,scan,gearList=[],job=0,fileKind,small=false,narrow=false;
  const rows=() =>Array.from($('rows').rows);
  function buildStages(stages){
    $('rows').replaceChildren();
    for(const id of ['active','dest'])$(id).replaceChildren();
    stages.forEach((r,i)=>{
      for(const id of ['active','dest'])$(id).add(new Option('工况 '+(i+1),i));
      const tr=$('rows').insertRow();
      const pick=document.createElement('button');
      pick.className='pick';pick.textContent=i+1;pick.setAttribute('aria-label','显示工况 '+(i+1));
      pick.onclick=()=>{index=i;mark();draw()};
      tr.insertCell().append(pick);
      for(const k of fields){
        const input=document.createElement('input');
        input.type='number';input.step='any';input.inputMode='decimal';input.value=r[k];
        input.setAttribute('aria-label',`工况 ${i+1} · ${labels[k]}`);
        input.dataset.key=k;
        input.oninput=update;
        input.onfocus=()=>{if(index!==i){index=i;mark();draw()}};
        const cell=tr.insertCell();
        cell.dataset.label=labels[k];
        cell.append(input);
      }
      for(const k of ['A','B']){
        const cell=tr.insertCell();
        cell.className='share '+k.toLowerCase();cell.dataset.label=k+' 损伤占比';
        cell.innerHTML='<b>—</b><div class="rail"><span></span></div>';
      }
      const remove=document.createElement('button');
      remove.textContent='删除';remove.className='remove';remove.disabled=stages.length===1;
      remove.setAttribute('aria-label','删除工况 '+(i+1));
      remove.onclick=()=>{
        tr.remove();
        if(i<index)index--;
        index=Math.min(index,rows().length-1);
        const previous=rows().map(row=>Array.from(row.querySelectorAll('input')).map(el=>el.value));
        buildStages(previous.map(line=>Object.fromEntries(fields.map((k,j)=>[k,line[j]]))));
        update();rows()[Math.min(i,rows().length-1)].querySelector('.pick').focus();
      };
      tr.insertCell().append(remove);
    });
    mark();
  }
  function mark(){
    $('active').value=index;$('dest').value=index;
    rows().forEach((tr,i)=>{
      tr.classList.toggle('selected',i===index);
      tr.querySelector('.pick').setAttribute('aria-pressed',String(i===index));
    });
  }
  function read(){
    return {...Object.fromEntries(places.map(k=>[k,$(k).valueAsNumber])),type:$('type').value,
      stages:rows().map(row=>Object.fromEntries(Array.from(row.querySelectorAll('input'),el=>[el.dataset.key,el.valueAsNumber])))};
  }
  function put(s,i=1){
    for(const k of [...places,'type'])$(k).value=s[k];
    index=Math.min(i,s.stages.length-1);
    buildStages(s.stages);update();
  }
  function draw(){
    if(!a)return;
    const r=a.rows[index];
    small=$('drawing').clientWidth<590;narrow=$('scan').clientWidth<590;
    $('drawing').innerHTML=G.assembly(a,index,plane,small);
    $('scan').innerHTML=G.sweep(a,scan,narrow);
    text('fa','合力 '+f(r.A,1)+' N');text('fb','合力 '+f(r.B,1)+' N');
    for(const k of ['y','z'])$(k).setAttribute('aria-pressed',String(plane===k));
  }
  function display(){
    const {s}=a;
    text('power',s.type==='ball'?'球轴承 · p = 3':'滚子轴承 · p = 10/3');
    for(const k of ['A','B'])text('life'+k,f(a[k].runLife,1));
    const table=$('comparison');table.replaceChildren();
    for(const [name,fn] of [
      ['当量载荷 / N',q=>f(q.eq,1)],['算术均值 / N',q=>f(q.arithmetic,1)],
      ['均值法寿命倍数',q=>f(q.bias,3)],['经过小时 / h',q=>f(q.fullLife,1)],
      ['目标所需 C / kN',q=>f(q.required===null?null:q.required/1000,3)]]){
      const tr=table.insertRow();
      for(const v of [name,fn(a.A),fn(a.B)])tr.insertCell().textContent=v;
    }
    const k=a.critical;
    if(k){
      const i=a[k].top,top=a.rows[i-1],share=top['share'+k];
      text('finding',`工况 ${i} 占整个循环的 ${f(100*top.h/a.hours)}%，贡献轴承 ${k} 约 ${f(share)}% 的滚动疲劳损伤。按转数加权的算术均值法会给出 ${f(a[k].bias,3)} 倍的寿命。`);
    }else text('finding',a.revs?'所有运转段均无径向载荷，无法据此估算寿命。':'各段均停机，只有静态支承反力。');
    const warnings=[];
    if(a.running&&(!a.A.d||!a.B.d))warnings.push('无滚动负荷的一侧没有可用寿命值。');
    if(a.rows.some(r=>!r.rpm&&(r.A||r.B)))warnings.push('停机段有外力，静承载能力需另行校核。');
    if(a.A.peak>=a.A.C||a.B.peak>=a.B.C)warnings.push('存在达到或超过基本额定动载荷的反力，寿命外推需谨慎。');
    text('limits',warnings.join(' '));
    const xs=[0,s.span,s.gear,s.wheel].sort((x,y)=>x-y);
    text('geometry',xs.some((v,i)=>i>0&&(v-xs[i-1])<.1*s.span)?'部分轴向位置接近或重合，符号可能重叠，模型仍按集中力处理。':'');
    text('cycle',`每个循环 ${f(a.hours,3)} h，运转 ${f(a.running,3)} h，共 ${f(a.revs,2)} 转。`+(a.meanRPM?'运转段平均转速 '+f(a.meanRPM,2)+' r/min。':''));
    for(const key of ['A','B']){
      document.querySelectorAll('.share.'+key.toLowerCase()).forEach((cell,i)=>{
        const share=a.rows[i]['share'+key];
        cell.querySelector('b').textContent=share===null?'—':f(share,2)+'%';
        cell.querySelector('span').style.width=(share||0)+'%';
      });
    }
    $('positionInput').min=-.5*s.span;$('positionInput').max=1.5*s.span;$('positionInput').value=s.wheel;
    text('where',f(s.wheel,3)+' mm');
    const best=scan.best;
    $('adopt').disabled=!best||best.wheel===s.wheel;
    const desc=best?`每隔 ${f(scan.step,3)} mm 计算一次。网格低点在 ${f(best.wheel,3)} mm，${best.life?'较大损伤对应的寿命约为 '+f(best.life,1)+' 运转小时。':'该处运转时没有支承负荷。'}`:
      '移动带轮未改变较大的循环损伤，本组参数没有唯一的低点。';
    text('suggestion',desc);
    draw();
  }
  function update(){
    text('summary','跨距 '+($('span').value||'—')+' mm');
    try{
      a=B.solve(read());scan=B.scan(a.s);text('error','');
    }catch(error){
      a=null;text('error',error.message);
      if(!error.message.startsWith('工况 '))$('settings').open=true;
      for(const cell of document.querySelectorAll('.share')){
        cell.querySelector('b').textContent='—';cell.querySelector('span').style.width='0';
      }
    }
    document.querySelectorAll('.result').forEach(node=>{node.hidden=!a});
    $('export').disabled=$('transfer').disabled=!a;
    $('add').disabled=!a||rows().length>=12;
    if(a)display();
    if(!$('link').hidden)gearPreview();
  }
  for(const id of places)$(id).oninput=update;
  $('type').onchange=update;
  $('active').onchange=()=>{index=+$('active').value;mark();draw()};
  for(const id of ['y','z'])$(id).onclick=()=>{plane=id;draw()};
  $('positionInput').oninput=()=>{
    $('wheel').value=Number((+$('positionInput').value).toFixed(4));update();
  };
  $('adopt').onclick=()=>{$('wheel').value=scan.best.wheel;update()};
  $('add').onclick=()=>{
    const stages=a.s.stages;
    put({...a.s,stages:stages.concat({...stages[index]})},stages.length);
    rows().at(-1).querySelector('input').focus();
  };
  $('reset').onclick=()=>{
    job++;plane='y';text('ioStatus','');text('ioError','');$('link').hidden=true;gearList=[];
    put(B.defaults());
  };
  function gearPreview(){
    const rank=$('rank').valueAsNumber,g=gearList[rank-1];
    $('transfer').disabled=!a||!g;
    text('gearInfo',g?`共 ${gearList.length} 组。${g.z1} / ${g.z2} 齿，${f(g.rpm,3)} r/min，齿轮 Y = ${f(g.gy)} N，Z = ${f(g.gz)} N。`:`请输入 1 至 ${gearList.length} 的整数序号。`);
  }
  $('rank').oninput=gearPreview;
  $('transfer').onclick=()=>{
    const i=+$('dest').value,g=gearList[$('rank').valueAsNumber-1];
    put(B.applyGear(a.s,i,g),i);
    text('ioStatus',`已把第 ${$('rank').value} 组齿轮的转速和齿轮力写入工况 ${i+1}。该段时长和带轮力保持不变。`);
  };
  $('dismiss').onclick=()=>{$('link').hidden=true;gearList=[]};
  for(const id of ['loadGears','loadDuty'])$(id).onclick=()=>{
    fileKind=id;$('file').value='';$('file').click();
  };
  $('file').onchange=async()=>{
    const file=$('file').files[0],kind=fileKind,current=++job;
    if(!file)return;
    text('ioStatus','');text('ioError','');
    try{
      if(file.size>16*1024*1024)throw Error('文件大于 16 MiB。');
      const csv=await file.text();
      if(job!==current)return;
      if(kind==='loadDuty'){
        const s=B.parse(csv);
        $('link').hidden=true;put(s,0);
        text('ioStatus','已载入 '+s.stages.length+' 段工况及相应轴系参数。');
      }else{
        gearList=B.readGears(csv);
        $('rank').value=1;$('rank').max=gearList.length;
        $('link').hidden=false;$('dest').value=index;gearPreview();
      }
    }catch(error){if(job===current)text('ioError','未更改当前工况。'+error.message)}
  };
  $('export').onclick=()=>{
    const [name,body]=({
      sheet:()=>['bearing.svg',G.sheet(a,scan,index,plane)],
      input:()=>['duty.csv',B.inputCSV(a.s)],loads:()=>['damage.csv',B.outputCSV(a)],
      life:()=>['life.csv',B.summaryCSV(a)],sweep:()=>['positions.csv',B.scanCSV(scan)]
    })[$('download').value]();
    const link=document.createElement('a');
    const url=URL.createObjectURL(new Blob([body],{type:(name.endsWith('svg')?'image/svg+xml':'text/csv')+';charset=utf-8'}));
    link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
  };
  const obs=new ResizeObserver(()=>{if(a&&(small!==($('drawing').clientWidth<590)||narrow!==($('scan').clientWidth<590)))draw()});
  const mobile=matchMedia('(max-width:975px)');
  const adapt=()=>{$('settings').open=!mobile.matches};
  mobile.addEventListener('change',adapt);adapt();
  obs.observe($('drawing'));obs.observe($('scan'));put(B.defaults());
})();
