const fs=require('fs');const data=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const hm=m=>m==null?'--':String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
for(const t of data){ console.log('\n=== '+t.label+(t.ok?'':' REFUSED')); if(!t.plan) continue;
 for(const d of t.plan.days){ const tl=d.timeline||{}; const items=[...(tl.stops||[]).map(s=>({s:s.startMinutes,e:s.endMinutes,n:s.placeId})),...(tl.meals||tl.mealStops||[]).map(m=>({s:m.startMinutes,e:m.endMinutes,n:'🍽 '+(m.id||m.placeId||m.mealType)}))].sort((a,b)=>a.s-b.s);
  const meals=(d.mealStops||[]).map(m=>'🍽'+(m.placeId||m.restaurantId||m.name||'?')+'@'+hm(m.startMinutes));
  console.log(`D${d.dayNumber} ${d.actualDate||''} ${d.weekday||''} | `+items.map(i=>hm(i.s)+'-'+hm(i.e)+' '+i.n).join(' · ')+(meals.length&&!items.some(i=>i.n.startsWith('🍽'))?' | '+meals.join(' '):''));
  const opt=(d.optionalNearby||[]).map(o=>o.id+' ['+(o.reason||'').slice(0,40)+']'); if(opt.length) console.log('    optional: '+opt.join(' ; '));
  if(d.notes?.length) console.log('    notes: '+d.notes.join(' | ').slice(0,200));
 }}
