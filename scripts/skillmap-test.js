const assert = require('assert');
const { NODES, evaluate } = require('../src/utils/skillMap');
const old = new Date(Date.now() - 30 * 864e5).toISOString(), now = new Date().toISOString();
assert.strictEqual(NODES.length, 16);
let e = evaluate({});
assert.strictEqual(e.byKey.la_letters.state, 'Locked'); assert.strictEqual(e.byKey.pl_pour.state, 'Ready');
assert.ok(e.next.length === 3 && e.next[0].kind === 'Ready');
e = evaluate({ pl_pour: { status: 'Mastered', updatedAt: now }, pl_clean: { status: 'Mastered', updatedAt: now }, la_listen: { status: 'Practicing', updatedAt: old } });
assert.strictEqual(e.byKey.pl_care.state, 'Ready'); assert.strictEqual(e.byKey.la_vocab.state, 'Soon');
assert.ok(e.byKey.la_listen.stalled); assert.strictEqual(e.summary.mastered, 2);
e = evaluate({ la_listen: { status: 'Mastered', updatedAt: now }, la_vocab: { status: 'Practicing', updatedAt: now } });
assert.strictEqual(e.byKey.la_letters.state, 'Locked'); // se_sound هم لازم است
console.log('skillmap: OK', NODES.map((n) => n.key + ':L' + n.level).join(' '));
// کنترلرِ کلاس با db ساختگی: گروهِ ارائه + دسترسی
const Module = require('module'), path = require('path');
const T = { Classes: [], Students: [{ StudentID: 'a', FullName: 'الف', ClassID: 'C1', Status: 'Active' }, { StudentID: 'b', FullName: 'ب', ClassID: 'C1', Status: 'Active' }, { StudentID: 'c', FullName: 'ج', ClassID: 'C2', Status: 'Active' }],
  Teachers: [{ TeacherID: 't', ClassID: 'C1' }], SkillPortfolio: [{ StudentID: 'a', SkillKey: 'pl_pour', Status: 'Mastered', UpdatedAt: now }] };
const fake = { all: (t) => T[t] || [], filter: (t, f) => (T[t] || []).filter(f), find: (t, f) => (T[t] || []).find(f) };
const nid = { newId: (p) => p + Math.random().toString(36).slice(2) }, STUB = { '../db': fake, '../utils/crypto': nid, './crypto': nid, '../utils/log': { logAction() {} } };
const orig = Module._load; Module._load = function (r, ...a) { return STUB[r] || orig.call(this, r, ...a); };
const ctrl = require('../src/controllers/skillMap.controller'), hist = require('../src/utils/skillHistory'), SM = require('../src/utils/skillMap');
fake.insert = (t, r) => { (T[t] = T[t] || []).push(r); }; fake.remove = (t, f) => { T[t] = (T[t] || []).filter((x) => !f(x)); }; Module._load = orig;
const run = (fn, session, body) => { let out; fn({ session, body }, { json: (o) => { out = o; } }); return out; };
let r = run(ctrl.getClassSkillMap, { role: 'Teacher', linkedId: 't' }, {});
assert.ok(r.success && r.students.length === 2 && r.groups.some((g) => g.key === 'se_sort' && g.students.length === 2));
assert.ok(!run(ctrl.getStudentSkillMap, { role: 'Teacher', linkedId: 't' }, { studentId: 'c' }).success);   // کودکِ کلاسِ دیگر
assert.ok(!run(ctrl.getStudentSkillMap, { role: 'Parent', userId: 'u9' }, { studentId: 'a' }).success);       // ولیِ غیرِ مرتبط
assert.ok(run(ctrl.getStudentSkillMap, { role: 'Manager' }, { studentId: 'a' }).success);
console.log('controller: OK');

// ویرایشِ پیش‌نیاز + تاریخچه
const M = { role: 'Manager', fullName: 'مدیر', userId: 'm1' }, TCH = { role: 'Teacher', linkedId: 't' };
const edgesWith = (mut) => mut(SM.DEFAULT_EDGES.map((e) => Object.assign({}, e)));
let e2 = edgesWith((E) => E.filter((e) => !(e.key === 'ma_number' && e.req === 'ma_count')).concat([{ key: 'ma_number', req: 'se_sort', kind: 'req' }]));
assert.ok(run(ctrl.savePrereqs, M, { edges: e2 }).success);
assert.deepStrictEqual(run(ctrl.getSkillGraph, TCH, {}).nodes.find((n) => n.key === 'ma_number').req, ['se_sort']);
assert.strictEqual(run(ctrl.getSkillGraph, TCH, {}).custom, true);
assert.ok(!run(ctrl.savePrereqs, TCH, { edges: e2 }).success);                                                   // معلم نمی‌تواند
assert.ok(/چرخه/.test(run(ctrl.savePrereqs, M, { edges: edgesWith((E) => E.concat([{ key: 'pl_pour', req: 'pl_care', kind: 'req' }])) }).message)); // چرخه
assert.ok(!run(ctrl.savePrereqs, M, { edges: edgesWith((E) => E.concat([{ key: 'pl_pour', req: 'x_bad', kind: 'req' }])) }).success);
assert.ok(!run(ctrl.savePrereqs, M, { edges: edgesWith((E) => E.concat([{ key: 'pl_pour', req: 'pl_care', kind: 'soft' }, { key: 'pl_pour', req: 'pl_care', kind: 'req' }])) }).success); // تکراری
assert.ok(run(ctrl.resetPrereqs, M, {}).success && run(ctrl.getSkillGraph, TCH, {}).custom === false);
hist.recordSkillChange('a', 'pl_pour', 'NotStarted', 'Practicing', 'م'); hist.recordSkillChange('a', 'pl_pour', 'Practicing', 'Practicing', 'م');
T.SkillHistory[0].At = new Date(Date.now() - 9 * 864e5).toISOString(); hist.recordSkillChange('a', 'pl_pour', 'Practicing', 'Mastered', 'م');
const h = run(ctrl.getSkillHistory, TCH, { studentId: 'a' });
assert.ok(h.success && h.events.length === 2 && h.daysToMaster.pl_pour === 9);                                    // رویدادِ بی‌تغییر ثبت نمی‌شود
assert.ok(!run(ctrl.getSkillHistory, TCH, { studentId: 'c' }).success);
console.log('editor+history: OK');
