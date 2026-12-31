'use strict';
const BearingPlot=(()=>{
  const blue='#175c96',amber='#b64517',ink='#182e44',soft='#566a79',grid='#cedadd',paper='#fafbf8',green='#04765d';
  const n=v=>+v.toFixed(3);
  function fmt(v,d=2){
    if(v===null||v===undefined)return '—';
    if(v===0)return '0';
    if(Math.abs(v)<.001||Math.abs(v)>=1e6||+(v.toFixed(d))===0)return v.toExponential(2);
    return (+v.toFixed(d)).toLocaleString('en-US',{maximumFractionDigits:d});
  }
  const line=(x,y,x2,y2,c=grid,w=1,dash='none')=>`<line x1="${n(x)}" y1="${n(y)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${dash}"/>`;
  const txt=(x,y,s,c=soft,size=16,align='start',weight=400)=>`<text x="${n(x)}" y="${n(y)}" font-size="${size}" fill="${c}" text-anchor="${align}" font-weight="${weight}">${s}</text>`;
  const rect=(x,y,w,h,c,stroke='none',r=0)=>`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${c}" stroke="${stroke}"/>`;
  const circle=(x,y,r,c,b='none')=>`<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${c}" stroke="${b}" stroke-width="2"/>`;
  const path=(d,c,w=1.4,fill='none')=>`<path d="${d}" stroke-linejoin="round" fill="${fill}" stroke-width="${w}" stroke="${c}"/>`;
  const svg=(w,h,desc,parts)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="Segoe UI, Microsoft YaHei, sans-serif" role="img" aria-label="${desc}">${rect(0,0,w,h,paper)}${parts.join('')}</svg>`;
  function arrow(x,y,v,c){
    if(v===0)return circle(x,y,4,paper,c);
    const s=Math.sign(v);
    return line(x,y+s*18,x,y-s*17,c,2.6)+path(`M${n(x-5)} ${y-s*9}l5 ${-s*9} l5 ${s*9}Z`,c,1,c);
  }
  function assembly(a,idx=1,plane='y',small=false){
    const w=small?484:840,h=376,s=a.s,row=a.rows[idx]||a.rows[0];
    const min=Math.min(0,s.gear,s.wheel),max=Math.max(s.span,s.gear,s.wheel);
    const X=x=>58+(w-116)*(x-min)/(max-min),xa=X(0),xb=X(s.span);
    const p=plane==='z'?'z':'y',sign=v=>(v>0?'+':'')+fmt(v,1)+' N';
    const out=[line(15,182,w-15,182,'#a9b9c4',1.3,'6 5'),rect(29,170,w-58,24,'#c3d0d6','#72869a',3),
      rect(30,174,w-60,5,'#e8eef1'),line(30,190,w-30,190,'#93a2b2',2)];
    // Bearing cutaway symbols; actual seat widths are not part of the model.
    for(const [x,c] of [[xa,blue],[xb,amber]]){
      out.push(rect(x-19,141,38,82,'#fff',c,4),rect(x-22,173,44,18,'#9babb6',ink,2));
      for(const cy of [157,207]){
        out.push(rect(x-18,cy-13,36,5,c),rect(x-18,cy+8,36,5,c));
        for(const dx of [-9,9])out.push(s.type==='ball'?circle(x+dx,cy,6,'white',c):rect(x+dx-6,cy-6,12,12,'white',c,2));
      }
    }
    const glyphs=[{x:X(s.gear),name:'齿轮',f:row['g'+p],c:ink,at:s.gear},
      {x:X(s.wheel),name:'带轮',f:row['w'+p],c:green,at:s.wheel}].sort((l,r)=>l.x-r.x);
    for(const [i,g] of glyphs.entries()){
      const {x,c}=g,tx=i?w*.76:w*.24,isGear=g.name==='齿轮';
      if(isGear){
        out.push(rect(x-13,126,26,112,'#dde4e8',ink,3));
        for(let j=-5;j<=5;j++)out.push(line(x-11,182+j*9,x+11,182+j*9,ink,1.4));
        out.push(rect(x-18,165,36,34,'#93a5b4',ink,3),line(x,124,x,240,ink,1.1,'5 4'));
      }else{
        out.push(rect(x-16,132,32,100,'#cae9df',c,2));
        for(const t of [-12,-4,4,12])out.push(rect(x+t-2,132,4,100,c));
        out.push(rect(x-20,166,40,32,'#b5dfd2',c,2),line(x,128,x,236,c,1.2,'6 4'));
      }
      const arrowX=Math.abs(glyphs[0].x-glyphs[1].x)<20?x+(i?11:-11):x;
      out.push(txt(tx,26,g.name+'  ·  x = '+fmt(g.at,2)+' mm',c,small?16:17,'middle',600),
        txt(tx,52,sign(g.f),c,small?19:20,'middle',700),line(tx,61,arrowX,78,c,1.4),
        arrow(arrowX,98,g.f,c),line(arrowX,117,x,126,c,1.2));
    }
    for(const [j,x,name,c,v] of [[0,xa,'A',blue,row['a'+p]],[1,xb,'B',amber,row['b'+p]]]){
      const tx=j?w*.76:w*.24;
      out.push(line(x,227,x,244,c,1.3),arrow(x,263,v,c),line(x,284,tx,300,c,1.3),
        txt(tx,322,'支承 '+name+'   '+sign(v),c,small?18:19,'middle',650));
    }
    out.push(line(xa,352,xb,352,soft,1.1),line(xa,345,xa,359,soft,1.5),line(xb,345,xb,359,soft,1.5),
      rect((xa+xb)/2-65,336,130,30,paper),txt((xa+xb)/2,358,fmt(s.span,2)+' mm',ink,16,'middle',600));
    return svg(w,h,'轴系在 '+p.toUpperCase()+' 平面的外力及支承对轴的反力，向上为正',out);
  }
  function sweep(a,scan,small=false){
    const w=small?484:840,h=311,l=59,r=w-41,t=67,b=252;
    const X=v=>l+(r-l)*(v/a.s.span+.5)/2;
    const limit=Math.max(...scan.points.map(s=>s.max),a.damage);
    const decade=limit?Math.floor(Math.log10(limit)):0,max=limit?Math.ceil(limit/10**decade):1;
    const Y=v=>b-(b-t)*(v/(10**decade))/max;
    const out=[txt(17,30,'单循环损伤 × 10^'+decade,ink,16,'start',600)];
    const legend=[['A',blue],['B',amber],['当前',ink]];
    for(const [j,[name,c]] of legend.entries()){
      const x=w-218+j*64;
      out.push(line(x,25,x+17,25,c,3),txt(x+23,31,name,c,16,'start',600));
    }
    for(let i=0;i<=4;i++){
      const y=b-(b-t)*i/4;
      out.push(line(l,y,r,y),txt(l-9,y+5,fmt(max*i/4),soft,15,'end'));
      const pos=a.s.span*(i/2-.5),x=X(pos);
      out.push(line(x,t,x,b,grid,1,'4 4'),txt(x,b+24,fmt(pos,1),soft,14,'middle'));
    }
    for(const [key,c] of [['da',blue],['db',amber]]){
      const d=scan.points.map((s,i)=>(i?'L':'M')+n(X(s.wheel))+' '+n(Y(s[key]))).join('');
      out.push(path(d,c,3));
    }
    const current=X(a.s.wheel);
    out.push(line(current,t-9,current,b,ink,1.6,'4 3'),circle(current,Y(a.A.d),4.5,blue,'white'),
      circle(current,Y(a.B.d),4.5,amber,'white'));
    if(scan.best){
      const x=X(scan.best.wheel),y=Y(scan.best.max),align=x>w*.73?'end':x<w*.25?'start':'middle';
      out.push(line(x,t,x,b,green,1.5,'2 3'),circle(x,y,5.5,paper,green),
        txt(x,t-10,'网格低点 '+fmt(scan.best.wheel,2),green,15,align,650));
    }
    out.push(txt((r+l)/2,h-7,'带轮位置 x / mm',ink,15,'middle',600));
    return svg(w,h,'带轮位置变化时两个轴承的循环损伤',out);
  }
  function sheet(a,scan,idx=1,plane='y'){
    const row=a.rows[idx]||a.rows[0],out=[txt(20,33,'BearingRun',ink,24,'start',750),
      txt(820,33,'工况 '+row.i+'  /  '+fmt(row.rpm)+' r/min  /  '+(plane==='z'?'Z':'Y')+' 平面，向上为正',ink,17,'end',600)];
    const embed=(image,y,h)=>image.replace('<svg ',`<svg width="840" height="${h}" y="${y}" `);
    out.push(embed(assembly(a,idx,plane),47,376),line(20,426,820,426));
    for(const [j,k,c] of [[0,'A',blue],[1,'B',amber]]){
      const q=a[k],x=24+j*405;
      out.push(txt(x,459,k+'  ·  当量载荷 '+fmt(q.eq,1)+' N',c,19,'start',650),
        txt(x,491,'基本额定寿命 '+fmt(q.runLife,1)+' 运转小时',ink,18,'start',600),
        txt(x,519,'循环损伤 '+fmt(q.d,6)+'  /  C = '+fmt(q.C/1000)+' kN',soft,16));
    }
    out.push(line(20,539,820,539),embed(sweep(a,scan),549,311),line(20,873,820,873),
      txt(20,900,'载荷按转数加权，停机仅计入经过时间。位置扫描未约束装配空间，不作实际选型依据。',soft,15));
    return svg(840,921,'轴系受力与变载荷下的轴承基本额定寿命',out);
  }
  return {fmt,assembly,sweep,sheet};
})();
if(typeof module!=='undefined')module.exports=BearingPlot;
