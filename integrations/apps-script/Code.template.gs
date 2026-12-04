/**
 * Delaware Dev & Design: website lead handler (Google Apps Script web app).
 * Receives leads from the site's /api/lead function, logs them to the "DE Dev & Design Leads" sheet,
 * emails the owner, and emails the visitor their design link + booking link.
 * Deployed as: Execute as me · Who has access: Anyone. Requests without the shared secret are ignored.
 */
const SECRET = '__SET_IN_EDITOR__';
const BOOKING_URL = 'https://calendar.app.google/YQM26WttMeYMQbDv8';
const FROM_NAME = 'Delaware Dev & Design';
const HEADERS = ['Received', 'Type', 'Name', 'Business', 'Email', 'Phone', 'Website', 'Industry', 'Tier', 'Size', 'Features', 'Care plan', 'Note', 'Design link', 'Lead ID'];
const LABELS = { design_saved: 'Saved a website design', industry_request: 'Asked for a new industry', big_site: 'Wants more than 4 blocks per page' };

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.secret !== SECRET) return out_({ ok: false, error: 'unauthorized' });
    if (body.op) return out_(engineOp_(body));
    const lead = body.lead || {};
    const results = { logged: false, notified: false, confirmed: false };
    try { logLead_(lead); results.logged = true; } catch (err) { console.error('log failed', err); }
    try { engineInbound_(lead); results.pipeline = true; } catch (err) { console.error('pipeline failed', err); }
    try { notifyOwner_(lead); results.notified = true; } catch (err) { console.error('notify failed', err); }
    if (isEmail_(lead.email)) {
      try { confirmVisitor_(lead); results.confirmed = true; } catch (err) { console.error('confirm failed', err); }
    }
    return out_({ ok: results.logged || results.notified, results: results });
  } catch (err) {
    console.error('doPost failed', err);
    return out_({ ok: false, error: String(err) });
  }
}

function doGet() { return out_({ ok: true, service: 'dedd-leads' }); }

/** Run once from the editor to authorize and create the sheet. Safe to run again. */
function setup() {
  const sh = sheet_();
  console.log('Lead sheet ready: ' + sh.getParent().getUrl());
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function isEmail_(s) { return typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s); }
function s_(v) { return v === null || v === undefined ? '' : String(v); }
function esc_(v) { return s_(v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

function sheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = (typeof DDD !== 'undefined' && DDD.SHEET_ID) || props.getProperty('SHEET_ID');
  let ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (err) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('DE Dev & Design Leads');
    props.setProperty('SHEET_ID', ss.getId());
    const first = ss.getSheets()[0];
    first.setName('Leads');
    first.appendRow(HEADERS);
    first.setFrozenRows(1);
    first.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  return ss.getSheetByName('Website Leads') || ss.insertSheet('Website Leads');
}

function logLead_(lead) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    sheet_().appendRow([
      new Date(), LABELS[lead.type] || s_(lead.type), s_(lead.name), s_(lead.business), s_(lead.email), s_(lead.phone),
      lead.website ? s_(lead.website) : (lead.hasWebsite === false ? 'No website yet' : ''), s_(lead.industry), s_(lead.tier), s_(lead.size),
      Array.isArray(lead.features) ? lead.features.join(', ') : '', lead.carePlan === true ? 'Yes' : (lead.carePlan === false ? 'No' : ''),
      s_(lead.note), s_(lead.shareUrl), s_(lead.id),
    ]);
  } finally {
    lock.releaseLock();
  }
}

function notifyOwner_(lead) {
  const owner = Session.getEffectiveUser().getEmail();
  const label = LABELS[lead.type] || 'Website lead';
  const rows = [['Name', lead.name], ['Business', lead.business], ['Email', lead.email], ['Phone', lead.phone],
    ['Current site', lead.website || (lead.hasWebsite === false ? 'No website yet' : '')], ['Industry', lead.industry], ['Note', lead.note],
    ['Est. tier', lead.tier], ['Features', Array.isArray(lead.features) ? lead.features.join(', ') : ''], ['Lead ID', lead.id]]
    .filter(function (r) { return s_(r[1]); });
  const html = '<h2 style="margin:0 0 8px">' + esc_(label) + ': ' + esc_(lead.business) + '</h2><table>' +
    rows.map(function (r) { return '<tr><td style="padding:3px 12px 3px 0;color:#777">' + esc_(r[0]) + '</td><td><b>' + esc_(r[1]) + '</b></td></tr>'; }).join('') +
    '</table>' + (lead.shareUrl ? '<p><a href="' + esc_(lead.shareUrl) + '">Open their design</a></p>' : '') +
    '<p style="color:#777">Also saved to Nexus CRM. Reply to them within one business day.</p>';
  const opts = { htmlBody: html, name: 'DE Dev & Design site' };
  if (isEmail_(lead.email)) opts.replyTo = lead.email;
  GmailApp.sendEmail(owner, 'New lead: ' + s_(lead.business) + ' (' + label + ')', label + ': ' + s_(lead.business), opts);
}

function confirmVisitor_(lead) {
  const first = (s_(lead.name).split(' ')[0]) || 'there';
  const type = lead.type || 'design_saved';
  const intro = type === 'design_saved'
    ? 'Your design' + (lead.business ? ' for ' + esc_(lead.business) : '') + ' is saved. This link opens exactly what you built:'
    : type === 'industry_request'
      ? 'Thanks for telling us what you do. We\'re adding your industry to the studio and will walk you through a design made for it.'
      : 'Thanks for reaching out about a bigger build. We\'ll map the full site with you.';
  const button = type === 'design_saved' && lead.shareUrl
    ? '<p><a href="' + esc_(lead.shareUrl) + '" style="display:inline-block;padding:12px 20px;background:#d4af37;color:#0b0b0e;text-decoration:none;border-radius:999px;font-family:Arial,sans-serif;font-weight:bold">Open my design</a></p>'
    : '';
  const html = '<div style="font-family:Georgia,serif;max-width:560px;font-size:16px;line-height:1.5"><p>Hi ' + esc_(first) + ',</p><p>' + intro + '</p>' + button +
    '<p>Want to walk through it together? Pick a time that works:</p><p><a href="' + BOOKING_URL + '" style="font-family:Arial,sans-serif;font-weight:bold;color:#8d6a1f">Book a walkthrough &rarr;</a></p>' +
    '<p>We\'ll also reach out within one business day.</p><p>Delaware Dev &amp; Design<br>Wilmington, Delaware</p></div>';
  const subject = type === 'design_saved' ? 'Your website design is saved' : type === 'industry_request' ? 'We got your industry' : 'Let\'s map your bigger build';
  GmailApp.sendEmail(lead.email, subject, 'Your design: ' + s_(lead.shareUrl) + '\nBook a walkthrough: ' + BOOKING_URL, { htmlBody: html, name: FROM_NAME });
}
