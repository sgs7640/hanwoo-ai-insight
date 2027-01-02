(function(root){
  'use strict';
  const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
  function parse(text){
    const records=[];let row=[],value='',quoted=false;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}
      else if(!quoted&&(c===','||c==='\n')){row.push(value);value='';if(c==='\n'){records.push(row);row=[];}}
      else if(c!=='\r'||quoted)value+=c;
    }
    if(quoted)throw Error('CSV 형식 오류');
    if(value||row.length){row.push(value);records.push(row);}
    const headers=(records.shift()||[]).map((s,i)=>i===0?s.replace(/^\uFEFF/,''):s);
    if(!['start','end','breed_code','sex_code','market_code','grade_code','grade_type','price','count'].every(k=>headers.includes(k)))throw Error('CSV 필드 누락');
    return records.filter(r=>r.length===headers.length).map(r=>Object.fromEntries(headers.map((k,i)=>[k,r[i]])));
  }
  function select(rows,today){
    if(!validDate(today))throw Error('기준 날짜 오류');
    const days=new Map(),conflicts=new Set();
    for(const r of rows){
      if(r.breed_code!=='024001'||r.sex_code!=='025003'||r.market_code!=='CTot'||r.grade_type!=='QW'||r.grade_code!=='T'||!validDate(r.start)||r.start!==r.end||r.start>today||!(Number(r.price)>0)||!Number.isFinite(Number(r.price))||!(Number(r.count)>0)||!Number.isFinite(Number(r.count)))continue;
      const item={date:r.start,price:Number(r.price),count:Number(r.count)};
      const old=days.get(item.date);
      if(old&&(old.price!==item.price||old.count!==item.count))conflicts.add(item.date);
      else days.set(item.date,item);
    }
    for(const date of conflicts)days.delete(date);
    const latest=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
    if(!latest)return null;
    const weekDate=new Date(Date.parse(latest.date+'T00:00:00Z')-7*86400000).toISOString().slice(0,10);
    const yearDate=String(Number(latest.date.slice(0,4))-1)+latest.date.slice(4);
    const week=days.get(weekDate),year=validDate(yearDate)?days.get(yearDate):null;
    return {...latest,isToday:latest.date===today,weekDate,yearDate,weekPct:week?(latest.price/week.price-1)*100:null,yearPct:year?(latest.price/year.price-1)*100:null};
  }
  const api={parse,select};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.hp721DailySummary=api;
})(typeof window==='object'?window:globalThis);
