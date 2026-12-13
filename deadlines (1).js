(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Deadlines = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---- Legal timescales (one place to update). Source: GOV.UK, Awaab's Law guidance for social landlords. ----
  const RULES = {
    emergencyHours: 24,      // investigate AND make safe an emergency hazard
    investigateWD: 10,       // investigate potential significant hazard (day after awareness = day 1)
    summaryWD: 3,            // written summary after investigation concludes
    safetyWD: 5,             // relevant safety work after investigation concludes
    supplementaryWD: 5,      // begin (or take steps to begin) supplementary preventative work
    dueSoonHours: 48,
    phase2Start: '2026-11-30'
  };

  // England and Wales bank holidays (2025-2027). Update when the list runs out.
  const BANK_HOLIDAYS = [
    '2025-01-01', '2025-04-18', '2025-04-21', '2025-05-05', '2025-05-26', '2025-08-25', '2025-12-25', '2025-12-26',
    '2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-28',
    '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28'
  ];
  const BH = new Set(BANK_HOLIDAYS);
  const LAST_BANK_HOLIDAY = BANK_HOLIDAYS[BANK_HOLIDAYS.length - 1];

  const HAZARDS = [
    { id: 'damp', label: 'Damp and mould', phase: 1 },
    { id: 'cold', label: 'Excess cold', phase: 2 },
    { id: 'heat', label: 'Excess heat', phase: 2 },
    { id: 'falls', label: 'Falls', phase: 2 },
    { id: 'structure', label: 'Structural collapse and falling elements', phase: 2 },
    { id: 'fire', label: 'Fire and explosions', phase: 2 },
    { id: 'electrical', label: 'Electrical safety', phase: 2 },
    { id: 'hygiene', label: 'Domestic hygiene, pests and refuse', phase: 2 },
    { id: 'other', label: 'Other emergency (gas leak, no heating, major leak, door will not lock...)', phase: 1, emergencyOnly: true }
  ];

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function pad(n) { return String(n).padStart(2, '0'); }
  function toDateStr(d) { return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function parseDate(s) { const p = s.slice(0, 10).split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); }
  function parseLocal(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
    if (!m) throw new Error('Bad date: ' + s);
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  }
  function endOfDay(s) {
    const p = s.slice(0, 10).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2], 23, 59, 59, 999);
  }
  function isWorkingDay(s) {
    const d = parseDate(s), w = d.getUTCDay();
    return w !== 0 && w !== 6 && !BH.has(toDateStr(d));
  }
  // Day of awareness is day 0. Day 1 is the next working day.
  function addWorkingDays(s, n) {
    let d = parseDate(s), count = 0;
    while (count < n) {
      d = new Date(d.getTime() + 864e5);
      if (isWorkingDay(toDateStr(d))) count++;
    }
    return toDateStr(d);
  }
  function formatDate(s) {
    const p = s.slice(0, 10).split('-').map(Number);
    return p[2] + ' ' + MONTHS[p[1] - 1] + ' ' + p[0];
  }
  function formatDateTime(s) {
    const d = parseLocal(s);
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function formatMs(ms) {
    return formatDateTime(new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  }
  function formatRemaining(ms) {
    const late = ms < 0; let s = Math.floor(Math.abs(ms) / 1000);
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    const parts = [];
    if (d) parts.push(d + 'd');
    if (d || h) parts.push(h + 'h');
    parts.push(m + 'm');
    if (!d) parts.push(s + 's');
    return (late ? 'overdue by ' : '') + parts.join(' ');
  }

  function judge(dueMs, done, nowMs) {
    if (done) {
      const doneMs = done.length > 10 ? parseLocal(done).getTime() : endOfDay(done).getTime();
      return doneMs <= dueMs ? { status: 'met' } : { status: 'metLate', lateByMs: doneMs - dueMs };
    }
    if (nowMs > dueMs) return { status: 'overdue', lateByMs: nowMs - dueMs };
    if (dueMs - nowMs <= RULES.dueSoonHours * 3600e3) return { status: 'dueSoon' };
    return { status: 'onTrack' };
  }

  // c: { severity:'emergency'|'significant', reportedAt:'YYYY-MM-DDTHH:MM', investigatedOn, safeOn, summaryOn, suppOn }
  function compute(c, nowMs) {
    nowMs = nowMs == null ? Date.now() : nowMs;
    const out = [];
    const emergency = c.severity === 'emergency';
    const reportDate = c.reportedAt.slice(0, 10);

    function push(key, label, dueDate, dueMs, done, note) {
      const r = judge(dueMs, done, nowMs);
      out.push(Object.assign({ key, label, dueDate, dueMs, done: done || '', note: note || '',
        dueText: dueDate ? formatDate(dueDate) + ' (end of day)' : formatMs(dueMs) }, r));
    }
    function waiting(key, label, note) {
      out.push({ key, label, dueDate: null, dueMs: null, done: '', status: 'waiting', note, dueText: 'Starts when the investigation concludes' });
    }

    if (emergency) {
      const dueMs = parseLocal(c.reportedAt).getTime() + RULES.emergencyHours * 3600e3;
      push('safe', 'Investigate and make safe (24 hours)', null, dueMs, c.safeOn,
        'Both the investigation and the safety work must be done within 24 hours of the landlord becoming aware.');
    } else {
      const due = addWorkingDays(reportDate, RULES.investigateWD);
      push('investigate', 'Investigate the hazard (10 working days)', due, endOfDay(due).getTime(), c.investigatedOn,
        'Day 1 is the first working day after you reported it.');
    }

    if (c.investigatedOn) {
      const inv = c.investigatedOn.slice(0, 10);
      const sumDue = addWorkingDays(inv, RULES.summaryWD);
      let item = null;
      push('summary', 'Written summary of findings (3 working days)', sumDue, endOfDay(sumDue).getTime(), c.summaryOn,
        'Due within 3 working days of the investigation concluding.');
      item = out[out.length - 1];
      if (!c.summaryOn && c.safeOn && c.safeOn.slice(0, 10) <= sumDue) {
        item.status = 'exempt';
        item.note = 'Not required if all the work was finished in that time, but the landlord must still tell you it is done.';
      }
      if (!emergency) {
        const sd = addWorkingDays(inv, RULES.safetyWD);
        push('safe', 'Safety work completed (5 working days)', sd, endOfDay(sd).getTime(), c.safeOn,
          'Temporary measures count if needed. If it cannot be done in time, the landlord must provide suitable alternative accommodation at its own expense.');
      }
      const pd = addWorkingDays(inv, RULES.supplementaryWD);
      push('supp', 'Begin work to stop it coming back (5 working days)', pd, endOfDay(pd).getTime(), c.suppOn,
        'The landlord must start, or take steps to start, preventative work unless that is not reasonably possible.');
    } else {
      waiting('summary', 'Written summary of findings (3 working days)', 'Enter the date the investigation concluded.');
      if (!emergency) waiting('safe', 'Safety work completed (5 working days)', 'Enter the date the investigation concluded.');
      waiting('supp', 'Begin work to stop it coming back (5 working days)', 'Enter the date the investigation concluded.');
    }
    return out;
  }

  function overall(list) {
    const has = s => list.some(x => x.status === s);
    if (has('overdue')) return 'overdue';
    if (has('dueSoon')) return 'dueSoon';
    if (has('onTrack')) return 'onTrack';
    if (has('waiting')) return 'waiting';
    return 'complete';
  }
  function nextDue(list) {
    return list.filter(x => (x.status === 'onTrack' || x.status === 'dueSoon') && x.dueMs)
      .sort((a, b) => a.dueMs - b.dueMs)[0] || null;
  }
  function hazardLabel(id) { const h = HAZARDS.find(x => x.id === id); return h ? h.label : id; }
  function bankHolidayWarning(c) {
    return c.reportedAt && c.reportedAt.slice(0, 10) > LAST_BANK_HOLIDAY.slice(0, 4) + '-06-30';
  }

  // ---- Letters ----
  const LAW = "section 10A of the Landlord and Tenant Act 1985 (inserted by the Social Housing (Regulation) Act 2023) and the Hazards in Social Housing (Prescribed Requirements) (England) Regulations 2025 (\"Awaab's Law\")";

  function sender(c) {
    return [c.tenantName || '[Your name]', c.address || '[Your address]'].join('\n');
  }
  function firstLetter(c, nowMs) {
    nowMs = nowMs == null ? Date.now() : nowMs;
    const list = compute(c, nowMs), emergency = c.severity === 'emergency';
    const L = [];
    L.push(sender(c), '', formatDate(toDateStr(new Date(nowMs - new Date(nowMs).getTimezoneOffset() * 60000))), '');
    L.push('To: ' + (c.landlord || '[Landlord / housing association / council]'));
    L.push('Reference: ' + (c.ref || '[your reference, if any]'));
    L.push('', 'Subject: Report of ' + (emergency ? 'an emergency hazard' : 'a potential significant hazard') + ' (' + hazardLabel(c.hazard) + ') at ' + (c.address || '[address]'), '');
    L.push('Dear Sir or Madam,', '');
    L.push('I am writing to formally report ' + (emergency ? 'an emergency hazard' : 'a potential significant hazard') + ' in my home. I first reported this on ' + formatDateTime(c.reportedAt) + (c.via ? ' (' + c.via + ')' : '') + '.', '');
    if (c.description) L.push('Details: ' + c.description, '');
    L.push('Under ' + LAW + ', you must deal with this within fixed timescales. Counting from my report, I understand these to be:', '');
    if (emergency) {
      L.push('- Investigate and make the home safe within 24 hours: by ' + list[0].dueText + '.');
    } else {
      L.push('- Investigate within 10 working days: by ' + list[0].dueText + '.');
    }
    L.push('- Give me a written summary of the findings within 3 working days of the investigation concluding.');
    if (!emergency) L.push('- Complete any relevant safety work within 5 working days of the investigation concluding.');
    L.push('- Begin, or take steps to begin, any work needed to stop the problem coming back within 5 working days of the investigation concluding.');
    L.push('', 'If the home cannot be made safe within the required time, please confirm in writing what suitable alternative accommodation you will provide at your expense.', '');
    L.push('Please acknowledge this letter in writing, tell me the date and time of the investigation, and name the person responsible. I am keeping a dated record of all contact, and will rely on it if any deadline is missed.', '');
    L.push('Yours faithfully,', '', c.tenantName || '[Your name]');
    return L.join('\n');
  }

  function escalationLetter(c, nowMs) {
    nowMs = nowMs == null ? Date.now() : nowMs;
    const list = compute(c, nowMs);
    const missed = list.filter(x => x.status === 'overdue' || x.status === 'metLate');
    const L = [];
    L.push(sender(c), '', formatDate(toDateStr(new Date(nowMs - new Date(nowMs).getTimezoneOffset() * 60000))), '');
    L.push('To: ' + (c.landlord || '[Landlord / housing association / council]') + ' (Complaints / Head of Housing)');
    L.push('Reference: ' + (c.ref || '[your reference, if any]'));
    L.push('', 'Subject: Missed Awaab\'s Law deadlines - ' + hazardLabel(c.hazard) + ' at ' + (c.address || '[address]') + ' - formal complaint', '');
    L.push('Dear Sir or Madam,', '');
    L.push('I reported ' + (c.severity === 'emergency' ? 'an emergency hazard' : 'a potential significant hazard') + ' (' + hazardLabel(c.hazard) + ') on ' + formatDateTime(c.reportedAt) + '. Under ' + LAW + ', you are required to meet fixed deadlines. The following have not been met:', '');
    if (missed.length) {
      missed.forEach(m => {
        L.push('- ' + m.label + ': due ' + m.dueText + (m.status === 'overdue' ? '; still outstanding, ' + formatRemaining(-m.lateByMs) + '.' : '; completed late, on ' + (m.done.length > 10 ? formatDateTime(m.done) : formatDate(m.done)) + '.'));
      });
    } else {
      L.push('- [No missed deadlines are currently recorded. Add the details here.]');
    }
    L.push('', 'My dated record of calls, visits and replies is attached.', '');
    L.push('I require you to:', '- complete the outstanding steps immediately;', '- confirm in writing what temporary safety measures are in place and, if the home is not safe, the alternative accommodation you will provide at your expense; and', '- reply to this complaint in writing within 10 working days.', '');
    L.push('If I do not receive a satisfactory response, I will refer the matter to the Housing Ombudsman, report it to the Regulator of Social Housing, and take advice about legal action, which the law allows where these duties are breached.', '');
    L.push('Yours faithfully,', '', c.tenantName || '[Your name]');
    if (c.log && c.log.length) {
      L.push('', '--- Attached: record of contact ---');
      c.log.slice().sort((a, b) => a.at.localeCompare(b.at)).forEach(e => L.push(formatDateTime(e.at) + ' | ' + e.type + ' | ' + e.note));
    }
    return L.join('\n');
  }

  function nextAction(list) {
    const has = s => list.some(x => x.status === s);
    if (has('overdue')) return { tone: 'bad', text: 'A deadline has been missed. Chase in writing today, add it to your evidence log, and send the escalation letter. If the home is not safe, ask in writing for suitable alternative accommodation.' };
    if (has('dueSoon')) return { tone: 'warn', text: 'The next deadline is close. Log any contact you have, and be ready to chase your landlord in writing as soon as it passes.' };
    if (has('onTrack')) return { tone: 'info', text: 'Nothing is overdue yet. Keep logging every call, visit and reply. When your landlord tells you the investigation has finished, enter the date under "What has happened so far".' };
    if (has('waiting')) return { tone: 'info', text: 'Enter the date the investigation concluded to start the remaining clocks.' };
    return { tone: 'ok', text: 'Every duty has been met. Keep your records in case the problem comes back.' };
  }
  function progress(list) {
    const done = list.filter(x => x.status === 'met' || x.status === 'metLate' || x.status === 'exempt').length;
    return { done, total: list.length, pct: list.length ? Math.round(done / list.length * 100) : 0 };
  }
  function icsEsc(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function toICS(c, list, nowMs) {
    nowMs = nowMs == null ? Date.now() : nowMs;
    const stamp = ms => { const d = new Date(ms); return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z'; };
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DampClock//EN', 'CALSCALE:GREGORIAN'];
    list.filter(x => x.dueMs && (x.status === 'onTrack' || x.status === 'dueSoon' || x.status === 'overdue')).forEach(x => {
      L.push('BEGIN:VEVENT', 'UID:' + c.id + '-' + x.key + '@dampclock', 'DTSTAMP:' + stamp(nowMs));
      if (x.dueDate) {
        const next = toDateStr(new Date(parseDate(x.dueDate).getTime() + 864e5));
        L.push('DTSTART;VALUE=DATE:' + x.dueDate.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + next.replace(/-/g, ''));
      } else {
        L.push('DTSTART:' + stamp(x.dueMs), 'DTEND:' + stamp(x.dueMs + 1800000));
      }
      L.push('SUMMARY:' + icsEsc('DampClock deadline: ' + x.label + ' - ' + c.title),
        'DESCRIPTION:' + icsEsc('Awaab\'s Law deadline for ' + (c.landlord || 'your landlord') + '. If it is missed, log it and send the escalation letter.'),
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('Deadline: ' + x.label), 'TRIGGER:' + (x.dueDate ? '-PT9H' : '-PT2H'), 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.join('\r\n');
  }

  return { RULES, BANK_HOLIDAYS, LAST_BANK_HOLIDAY, HAZARDS, isWorkingDay, addWorkingDays, compute, overall, nextDue,
    formatDate, formatDateTime, formatRemaining, hazardLabel, firstLetter, escalationLetter, parseLocal, endOfDay, nextAction, progress, toICS };
});
