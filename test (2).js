const assert = require('assert');
const D = require('./deadlines.js');
let n = 0;
function t(name, fn) { fn(); n++; console.log('ok -', name); }
const ms = (s) => D.parseLocal(s).getTime();

t('working day skips weekends', () => {
  assert.strictEqual(D.addWorkingDays('2026-12-11', 1), '2026-12-14'); // Fri -> Mon
  assert.strictEqual(D.addWorkingDays('2026-12-12', 1), '2026-12-14'); // Sat -> Mon
  assert.strictEqual(D.addWorkingDays('2026-12-13', 1), '2026-12-14'); // Sun -> Mon
});
t('working day skips bank holidays', () => {
  assert.strictEqual(D.addWorkingDays('2026-12-23', 3), '2026-12-30'); // 25 and 28 Dec skipped
  assert.strictEqual(D.addWorkingDays('2027-03-25', 1), '2027-03-30'); // Good Friday + Easter Monday
});
t('10 working days from a Friday', () => {
  assert.strictEqual(D.addWorkingDays('2026-12-11', 10), '2026-12-29');
});
t('day zero is the report day', () => {
  assert.strictEqual(D.addWorkingDays('2026-12-14', 1), '2026-12-15');
  assert.strictEqual(D.addWorkingDays('2026-11-02', 10), '2026-11-16');
});
t('significant: investigation deadline and statuses', () => {
  const c = { severity: 'significant', reportedAt: '2026-11-02T09:00' };
  const list = D.compute(c, ms('2026-11-10T10:00'));
  assert.strictEqual(list[0].dueDate, '2026-11-16');
  assert.strictEqual(list[0].status, 'onTrack');
  assert.strictEqual(D.compute(c, ms('2026-11-15T10:00'))[0].status, 'dueSoon');
  assert.strictEqual(D.compute(c, ms('2026-11-17T00:01'))[0].status, 'overdue');
  assert.strictEqual(list[1].status, 'waiting');
});
t('significant: downstream clocks start from investigation date', () => {
  const c = { severity: 'significant', reportedAt: '2026-11-02T09:00', investigatedOn: '2026-11-09' };
  const l = D.compute(c, ms('2026-11-10T10:00'));
  const by = k => l.find(x => x.key === k);
  assert.strictEqual(by('investigate').status, 'met');
  assert.strictEqual(by('summary').dueDate, '2026-11-12');
  assert.strictEqual(by('safe').dueDate, '2026-11-16');
  assert.strictEqual(by('supp').dueDate, '2026-11-16');
});
t('met late is detected', () => {
  const c = { severity: 'significant', reportedAt: '2026-11-02T09:00', investigatedOn: '2026-11-20' };
  assert.strictEqual(D.compute(c, ms('2026-11-21T10:00'))[0].status, 'metLate');
});
t('emergency: 24 hours', () => {
  const c = { severity: 'emergency', reportedAt: '2026-12-13T12:00' };
  const l = D.compute(c, ms('2026-12-13T20:00'));
  assert.strictEqual(l[0].dueMs, ms('2026-12-14T12:00'));
  assert.strictEqual(l[0].status, 'dueSoon');
  assert.strictEqual(D.compute(c, ms('2026-12-14T12:00') + 1000)[0].status, 'overdue');
  const done = Object.assign({ safeOn: '2026-12-14T08:00' }, c);
  assert.strictEqual(D.compute(done, ms('2026-12-14T09:00'))[0].status, 'met');
});
t('summary not required if all work finished in time', () => {
  const c = { severity: 'emergency', reportedAt: '2026-12-10T09:00', investigatedOn: '2026-12-10', safeOn: '2026-12-10T15:00' };
  const s = D.compute(c, ms('2026-12-20T09:00')).find(x => x.key === 'summary');
  assert.strictEqual(s.status, 'exempt');
});
t('overall status', () => {
  assert.strictEqual(D.overall([{ status: 'met' }, { status: 'overdue' }]), 'overdue');
  assert.strictEqual(D.overall([{ status: 'met' }, { status: 'metLate' }]), 'complete');
});
t('countdown text', () => {
  assert.strictEqual(D.formatRemaining(90061000), '1d 1h 1m');
  assert.ok(D.formatRemaining(-5000).startsWith('overdue by'));
});
t('letters mention the law and the deadlines', () => {
  const c = { severity: 'significant', hazard: 'damp', reportedAt: '2026-11-02T09:00', tenantName: 'A Tenant', address: '1 High St', landlord: 'Housing Co',
    log: [{ at: '2026-11-03T10:00', type: 'Phone call', note: 'Rang repairs line' }] };
  const a = D.firstLetter(c, ms('2026-11-02T10:00'));
  assert.ok(a.includes('section 10A') && a.includes('16 November 2026'));
  const b = D.escalationLetter(c, ms('2026-11-20T10:00'));
  assert.ok(b.includes('Housing Ombudsman') && b.includes('Rang repairs line') && b.includes('still outstanding'));
});
t('next action and progress', () => {
  const c = { severity: 'significant', reportedAt: '2026-11-02T09:00' };
  assert.strictEqual(D.nextAction(D.compute(c, ms('2026-11-20T10:00'))).tone, 'bad');
  assert.strictEqual(D.nextAction(D.compute(c, ms('2026-11-04T10:00'))).tone, 'info');
  const p = D.progress(D.compute(Object.assign({ investigatedOn: '2026-11-09' }, c), ms('2026-11-10T10:00')));
  assert.strictEqual(p.done, 1); assert.strictEqual(p.total, 4);
});
t('calendar export', () => {
  const c = { id: 'abc', title: 'Mould, bedroom', severity: 'significant', reportedAt: '2026-11-02T09:00', landlord: 'Co' };
  const ics = D.toICS(c, D.compute(c, ms('2026-11-04T10:00')), ms('2026-11-04T10:00'));
  assert.ok(ics.startsWith('BEGIN:VCALENDAR') && ics.includes('DTSTART;VALUE=DATE:20261116') && ics.includes('Mould\\, bedroom') && ics.trim().endsWith('END:VCALENDAR'));
  const e = { id: 'x', title: 'Gas', severity: 'emergency', reportedAt: '2026-12-13T12:00' };
  assert.ok(D.toICS(e, D.compute(e, ms('2026-12-13T13:00')), 0).includes('DTSTART:20261214T120000Z'));
});
console.log(n + ' tests passed');
