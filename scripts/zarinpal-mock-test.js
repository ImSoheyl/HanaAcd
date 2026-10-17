const http=require('http'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=3903,BASE='http://127.0.0.1:'+PORT,DATA=fs.mkdtempSync(path.join(os.tmpdir(),'h-'));
const nid=b=>{let s=0;for(let i=0;i<9;i++)s+=+b[i]*(10-i);const r=s%11;return b+(r<2?r:11-r)};
async function call(p,b,t){const r=await fetch(BASE+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});return r.json();}
let verifies=0; const seen=[];
const mock=http.createServer((req,res)=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>{const b=JSON.parse(d||'{}');res.setHeader('Content-Type','application/json');
 if(req.url.includes('request')){seen.push(b);return res.end(JSON.stringify({data:{code:100,message:'Success',authority:'A0000000000000000000000000000'+seen.length,fee_type:'Merchant',fee:0},errors:[]}));}
 verifies++;res.end(JSON.stringify({data:{code:verifies===1?100:101,message:'Verified',card_pan:'603799******7890',ref_id:987654},errors:[]}));});}).listen(4010);
(async()=>{
 const srv=spawn('node',['server.js'],{env:{...process.env,PORT:String(PORT),DATA_DIR:DATA,ZARINPAL_HOST:'http://127.0.0.1:4010',FOUNDER_INITIAL_PASSWORD:'Preschool@1404'},cwd:process.cwd(),stdio:'ignore'});
 for(let i=0;i<40;i++){try{if((await fetch(BASE+'/api/health')).ok)break}catch(e){}await new Promise(r=>setTimeout(r,250))}
 try{
  const F=(await require('./_loginFlow').loginFlow(call,'founder','Preschool@1404')).token;
  const cl=(await call('/api/manager/getClassesList',{},F)).classes[0].id;
  const stAdd = await call('/api/manager/addStudent',{fullName:'زر',nationalId:nid('222333444'),parentNationalId:nid('555666777'),parentName:'ولی',parentPhone:'09121111111',classId:cl,tuitionAmount:4000000,installmentCount:4,installmentStartDate:'1405/05/10'},F);
  const sid=(await call('/api/manager/getStudentsList',{},F)).students[0].id;
  await call('/api/payments/savePaymentSettings',{zarinpalMerchant:'12345678-1234-1234-1234-123456789012',cardNumber:'6037'},F);
  const pn=nid('555666777'); const P=(await require('./_loginFlow').loginFlow(call,pn,stAdd.credentials.password)).token;
  const sch=await call('/api/installments/getMyInstallmentSchedule',{},P); const it=sch.items;
  const z=await call('/api/payments/createZarinpalPayment',{studentId:sid,allocations:[{tuitionId:it[2].id,amount:600000},{tuitionId:it[3].id,amount:400000}]},P);
  console.log('create',z.success,z.url); console.log('sent amount(rial)',seen[0].amount,seen[0].callback_url,seen[0].merchant_id.slice(0,8));
  const auth=z.url.split('/').pop();
  const r1=await fetch(BASE+'/zarinpal/callback?Authority='+auth+'&Status=OK'); const h=await r1.text(); console.log('callback1',r1.status,/موفقیت/.test(h));
  const r2=await fetch(BASE+'/zarinpal/callback?Authority='+auth+'&Status=OK'); console.log('callback2 idempotent',r2.status,/قبلاً/.test(await r2.text()),'verifies',verifies);
  const led=await call('/api/finance/getStudentLedger',{studentId:sid},F); console.log(JSON.stringify(led.totals), led.dues.map(d=>d.paid).join(','), led.payments.length, led.payments[0].method, led.payments[0].reference, JSON.stringify(led.payments[0].allocations.map(a=>a.amount)));
  const z2=await call('/api/payments/createZarinpalPayment',{studentId:sid,amount:200000},P); const r3=await fetch(BASE+'/zarinpal/callback?Authority='+z2.url.split('/').pop()+'&Status=NOK'); console.log('cancel',/لغو/.test(await r3.text()));
  const led2=await call('/api/finance/getStudentLedger',{studentId:sid},F); console.log('paid after cancel',led2.totals.paid);
  const bad=await call('/api/payments/createZarinpalPayment',{studentId:sid,amount:500},P); console.log('min',bad.message);
 }catch(e){console.log('ERR',e)}
 srv.kill();mock.close();
})();
