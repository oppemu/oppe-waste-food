(function(root){'use strict';
 const normalize=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
 const selected=new Map(), $=id=>document.getElementById(id);
 const input=$('foodCoworkerSearch'),options=$('foodCoworkerSuggestions'),status=$('foodCoworkerStatus'),
   recorder=$('foodRecorder'), dropdown=$('foodCoworkerDropdown'), summary=$('foodCoworkerLabelButton'), retry=$('foodCoworkerRetry');
 let roster=null, pending=null, rosterEndpoint=null;
 const say=text=>{status.textContent=text;status.hidden=!text;};
 function button(label,handler){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',handler);return b;}
 const getPrimary=()=>{let profile;try{profile=root.parent.HubSelectedProfile?.get?.()?.name;}catch(_){}return [normalize(recorder.value),normalize(profile)];};
 function updateCount(){
   summary.textContent=selected.size?'เลือกแล้ว '+selected.size+' คน':'เลือกผู้ทำงานร่วม';
 }
 function render(){
   updateCount();
   if(!roster)return;
   const query=normalize(input.value), exclude=new Set(getPrimary());
   const shown=roster.filter(name=>!exclude.has(normalize(name))&&normalize(name).includes(query));
   options.replaceChildren(...shown.map(name=>{
     const row=document.createElement('label'),check=document.createElement('input'),span=document.createElement('span'),key=normalize(name);
     row.className='food-coworker-option';check.type='checkbox';check.checked=selected.has(key);span.textContent=name;
     check.addEventListener('change',()=>{
       if(check.checked) selected.set(key,name); else selected.delete(key);
       updateCount();
     });
     row.append(check,span);return row;
   }));
   say(shown.length?'':'ไม่พบชื่อที่เลือกได้');
 }
 async function load(){
   const api=root.UnifiedApi, endpoint=api?.endpoint?.();
   if(!endpoint){say('ยังเชื่อมต่อรายชื่อไม่ได้');retry.hidden=false;return;}
   if(roster&&rosterEndpoint===endpoint){render();return;}
   if(pending)return;
   say('กำลังโหลดรายชื่อ…');retry.hidden=true;
   pending=api.request({action:'foodCoworkerOptions',listAll:true},endpoint,15000);
   try{
     const data=await pending;
     if(api.endpoint()!==endpoint)return;
     if(data?.version!==2||!Array.isArray(data.names)||!data.names.length||!data.names.every(n=>typeof n==='string'&&n.trim()&&n.length<=160))throw Error('invalid');
     roster=[...new Map(data.names.map(n=>[normalize(n),n])).values()];rosterEndpoint=endpoint;render();
   }catch(_){say('ดึงรายชื่อไม่ได้ กรุณาใช้บัญชีมหิดล หรือลองใหม่');retry.hidden=false;}
   finally{pending=null;}
 }
 dropdown.addEventListener('toggle',()=>{if(dropdown.open)void load();});
 retry.addEventListener('click',()=>void load());
 input.addEventListener('input',render);
 recorder.addEventListener('input',()=>{
   let removed=false;
   for(const key of getPrimary())if(selected.delete(key))removed=true;
   if(dropdown.open||removed)render();
 });
 dropdown.addEventListener('keydown',event=>{
   if(event.key==='Enter'&&event.target===input)event.preventDefault();
   if(event.key==='Escape'){event.stopPropagation();dropdown.open=false;summary.focus();}
 });
 root.HubFoodCoworkers=Object.freeze({
   value(){
     if(selected.size&&root.UnifiedApi?.endpoint?.()!==rosterEndpoint)throw Error('ระบบเชื่อมต่อเปลี่ยน กรุณาเปิดฟอร์มและเลือกชื่อใหม่');
     if([...selected.keys()].some(k=>getPrimary().includes(k)))throw Error('กรุณาเอาชื่อที่ซ้ำกับผู้บันทึกออก');
     return [...selected.values()];
   },
   clear(){selected.clear();input.value='';dropdown.open=false;render();}
 });
})(window);
