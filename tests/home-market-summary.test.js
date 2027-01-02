const test=require('node:test');
const assert=require('node:assert/strict');
const {parse,select}=require('../home-market-summary.js');
const row=(date,price,extra={})=>({start:date,end:date,price,count:'10',breed_code:'024001',sex_code:'025003',market_code:'CTot',grade_code:'T',grade_type:'QW',...extra});
test('daily national steer average stays independent of monthly and favourite-market prices',()=>{
  const data=[row('2026-12-31','24000'),row('2026-12-24','20000'),row('2025-12-31','16000'),row('2026-12-31','99999',{start:'2026-12-01'}),row('2027-01-01','99999',{market_code:'c_0513'}),row('2027-01-01','99999',{sex_code:'025001'}),row('2027-01-01','99999',{grade_code:'0A'}),row('2027-01-03','99999')];
  const d=select(data,'2027-01-02');
  assert.equal(d.date,'2026-12-31');assert.equal(d.price,24000);assert.equal(d.isToday,false);
  assert.ok(Math.abs(d.weekPct-20)<1e-9);assert.equal(d.yearPct,50);
  assert.equal(select(data,'2026-12-31').isToday,true);
});
test('missing exact comparison dates remain unavailable; no nearest-day substitution',()=>{
  const d=select([row('2026-12-31','24000'),row('2026-12-23','20000'),row('2025-12-30','16000')],'2027-01-02');
  assert.equal(d.weekPct,null);assert.equal(d.yearPct,null);
});
test('invalid, zero, nonfinite and contradictory records cannot supply the headline',()=>{
  assert.equal(select([row('2026-12-31','0'),row('2026-12-30','Infinity'),row('2026-12-29','100',{count:'0'}),row('2026-02-30','100')],'2027-01-02'),null);
  assert.equal(select([row('2026-12-31','24000'),row('2026-12-31','25000')],'2027-01-02'),null);
});
test('leap-day comparisons do not roll into March',()=>{
  assert.equal(select([row('2024-02-29','20000'),row('2023-03-01','10000')],'2024-02-29').yearPct,null);
});
test('CSV handles BOM, quoted commas and CRLF and rejects malformed headers',()=>{
  const text='\uFEFFstart,end,grade_code,sex_code,market_code,price,count,grade_type,breed_code,note\r\n2026-12-31,2026-12-31,T,025003,CTot,24322,1543,QW,024001,"a,b"\r\n';
  const rows=parse(text);assert.equal(rows[0].note,'a,b');assert.equal(select(rows,'2027-01-02').price,24322);
  assert.throws(()=>parse('price\n100'));assert.throws(()=>parse(text+'"broken'));
});
