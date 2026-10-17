const { spawn } = require('child_process'); const fs=require('fs'),os=require('os'),path=require('path');
const PORT=3901, BASE='http://127.0.0.1:'+PORT, DATA=fs.mkdtempSync(path.join(os.tmpdir(),'h-'));
const nid=b=>{let s=0;for(let i=0;i<9;i++)s+=+b[i]*(10-i);const r=s%11;return b+(r<2?r:11-r)};
async function call(p,b,t){const r=await fetch(BASE+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});return r.json();}
(async()=>{
 const srv=spawn('node',['server.js'],{env:{...process.env,PORT:String(PORT),DATA_DIR:DATA,FOUNDER_INITIAL_PASSWORD:'Preschool@1404'},cwd:process.cwd(),stdio:'ignore'});
 for(let i=0;i<40;i++){try{if((await fetch(BASE+'/api/health')).ok)break}catch(e){}await new Promise(r=>setTimeout(r,250))}
 try{
  const F=(await require('./_loginFlow').loginFlow(call,'founder','Preschool@1404')).token;
  const cl=(await call('/api/manager/getClassesList',{},F)).classes[0].id;
  const st=await call('/api/manager/addStudent',{fullName:'تست',nationalId:nid('222333444'),parentNationalId:nid('555666777'),parentName:'ولی',parentPhone:'09121111111',classId:cl,tuitionAmount:4000000,installmentCount:4,installmentStartDate:'1405/05/10',birthDate:'1400/03/15',profile:{fatherJob:'مهندس',shadPhone:'09120000000',fatherNationalId:''}},F);
  console.log('add',st.success,st.message);
  const sid=(await call('/api/manager/getStudentsList',{},F)).students[0];
  console.log('birth',sid.birthDate,sid.birthDateJ,sid.age);
  const led=await call('/api/finance/getStudentLedger',{studentId:sid.id},F);
  console.log(led.dues.map(d=>[d.dueDateJ,d.level,d.daysLate,d.remaining].join('|')));
  const target=led.dues[2].id;
  const p=await call('/api/finance/addPayment',{studentId:sid.id,amount:1500000,date:'1405/06/20',allocations:[{tuitionId:target,amount:1000000}]},F);
  console.log('pay',p.success,p.message);
  const l2=await call('/api/finance/getStudentLedger',{studentId:sid.id},F);
  console.log(l2.dues.map(d=>[d.title.slice(-8),d.paid,d.remaining,d.status].join('|')));
  console.log(JSON.stringify(l2.totals), l2.payments[0].allocations, l2.payments[0].unallocated);
  const bad=await call('/api/finance/addPayment',{studentId:sid.id,amount:5000000,allocations:[{tuitionId:target,amount:5000000}]},F); console.log('bad',bad.message);
  const board=await call('/api/finance/getDuesBoard',{},F); console.log('board',board.items.length,board.summary, Object.entries(board.byLevel).filter(([k,v])=>v.count).map(([k,v])=>k+':'+v.count).join(','));
  const dash=await call('/api/finance/getFinanceDashboard',{},F); console.log('dash',dash.success,JSON.stringify(dash.kpis),dash.series.length);
  const tb=await call('/api/finance/getTuitionBoard',{},F); console.log('tb',tb.success,tb.students[0].focus);
  console.log(await call('/api/people/getStudentProfile',{studentId:sid.id},F).then(r=>[r.success,r.profile.fatherJob,r.profile.shadPhone]));
  await call('/api/people/saveStaffProfile',{payeeType:'Manager',payeeId:'x',profile:{}},F);
  const m=await call('/api/founder/addManager',{fullName:'مدیر یک',nationalId:nid('111222333')},F); console.log('mgr',m.success);
  const tl=await call('/api/finance/getTeachersForSalaryForm',{},F); const mid=tl.managers[0].id;
  console.log(await call('/api/people/saveStaffProfile',{payeeType:'Manager',payeeId:mid,profile:{monthlySalary:'۲۰۰۰۰۰۰۰',payDay:5}},F));
  console.log(await call('/api/finance/addSalaryPayment',{payeeType:'Manager',payeeId:mid,baseAmount:15000000,bonus:1000000,deduction:500000,forMonth:'1405/06',date:'1405/06/30'},F));
  const pb=await call('/api/finance/getPayrollBoard',{payeeType:'Manager',monthKey:'1405/06'},F); console.log(JSON.stringify(pb.rows[0]),JSON.stringify(pb.summary));
  console.log(await call('/api/finance/addExpense',{title:'اجاره',category:'اجاره و قبوض',amount:9000000,date:'1405/06/02'},F));
  const el=await call('/api/finance/getExpensesList',{monthKey:'1405/06'},F); console.log(el.total,el.byCategory,el.expenses[0].dateJ);
  // نوشتنِ db.json حالا debounced است (~۲۵۰ میلی‌ثانیه، نگاه کنید به src/db/index.js) —
  // قبل از خواندنِ مستقیمِ فایل، کمی صبر می‌کنیم تا آخرین نوشتن‌ها واقعاً روی دیسک بنشینند.
  await new Promise((r) => setTimeout(r, 500));
  const db=JSON.parse(fs.readFileSync(path.join(DATA,'db.json')));
  console.log('J cols', db.Tuitions[0].DueDateJ, db.Payments[0].DateJ, db.Students[0].BirthDate, db.Students[0].BirthDateJ, db.Salaries[0].DateJ);
 }catch(e){console.log('ERR',e)}
 srv.kill();
})();
