/**
 * Delaware Dev & Design: DDD Engine.
 * Turns the "DDD Pipeline" Google Sheet into the single source of truth and runs the whole
 * lead machine on Google's servers for free:
 *   find leads (SBA list, OpenStreetMap by town, DE nonprofits, new DE business licenses)
 *   -> audit each website -> score -> verify risky emails (Hunter) -> build a homepage concept page
 *   -> queue -> send first touch + 2 follow-ups from Gmail
 *   -> watch for replies/bounces/opt-outs -> alert Mark -> weekly digest.
 * Nothing is emailed to a prospect unless Settings!AUTO_SEND is TRUE.
 * Lives in the same Apps Script project as Code.gs (the website lead web app).
 */

const DDD = {
  SHEET_ID: '1XgRngvbLwiHMAejt5AFOotL7PBtZBHHCXrCI_5t1VPg',
  TZ: 'America/New_York',
  UA: 'Mozilla/5.0 (compatible; DEDevDesign-SiteCheck/1.0; +https://dedevanddesign.com)',
  TIME_BUDGET_MS: 270000,
};

const LEAD_HEADERS = ['Lead ID', 'Business', 'Website', 'Email', 'Contact Form', 'Contact Name', 'Phone', 'City', 'State', 'Zip',
  'Category', 'Source', 'Site Score', 'Site Issues', 'Stage', 'Touches', 'Last Touch', 'Next Touch', 'Thread ID', 'Hold',
  'Deal Value', 'Notes', 'Added', 'Updated', 'Email Check', 'Concept'];
const C = {}; LEAD_HEADERS.forEach(function (h, i) { C[h] = i; });

const STAGES = ['Inbound', 'New', 'Queued', 'Contacted', 'Replied', 'Meeting', 'Proposal', 'Won', 'Client', 'Lost',
  'Cold', 'Low Fit', 'Form Only', 'Bounced', 'Do Not Contact'];
const STAGE_COLORS = { Inbound: '#fde68a', New: '#e0f2fe', Queued: '#bae6fd', Contacted: '#ddd6fe', Replied: '#bbf7d0', Meeting: '#86efac',
  Proposal: '#4ade80', Won: '#22c55e', Client: '#16a34a', Lost: '#e5e7eb', Cold: '#f3f4f6', 'Low Fit': '#f3f4f6', 'Form Only': '#fef3c7',
  Bounced: '#fecaca', 'Do Not Contact': '#fca5a5' };

const SETTINGS_DEFAULTS = [
  ['AUTO_SEND', 'FALSE', 'TRUE = the engine emails prospects on its own (weekdays ~10am ET). FALSE = it finds and queues leads but sends nothing.'],
  ['FIRST_TOUCH_PER_DAY', '12', 'New prospects emailed per weekday. Keep at 15 or less on a free Gmail account.'],
  ['FOLLOWUP_DAYS', '4,10', 'Days after the first email that follow-up #1 and #2 go out (same thread).'],
  ['MIN_SCORE', '40', 'Only email leads whose site score is at least this (higher = worse site = better prospect).'],
  ['NEW_LEADS_PER_DAY', '30', 'Max new ready-to-email leads added per day (site score >= MIN_SCORE, has an email). The finder runs every 2 hours, 5am-9pm, until it hits this. Weak or uncontactable finds are skipped quietly.'],
  ['NOTIFY_EMAIL', 'dedevanddesign@gmail.com', 'Where reply alerts and the Monday digest go.'],
  ['FROM_NAME', 'Mark | Delaware Dev & Design', 'Sender name prospects see.'],
  ['BOOKING_URL', 'https://calendar.app.google/YQM26WttMeYMQbDv8', 'Your booking link.'],
  ['MAILING_ADDRESS', '604 Fallon Ave, Wilmington, DE 19804', 'Required in cold email footers (CAN-SPAM).'],
  ['OSM_AREAS', 'Wilmington DE|39.7447|-75.5484;Newark DE|39.6837|-75.7497;New Castle DE|39.6621|-75.5663;Bear DE|39.6293|-75.6585;Middletown DE|39.4496|-75.7163;Hockessin DE|39.7876|-75.6966;Claymont DE|39.8007|-75.4596;Pike Creek DE|39.7310|-75.6982;Dover DE|39.1582|-75.5244;Smyrna DE|39.2998|-75.6046;Milford DE|38.9126|-75.4277;Lewes DE|38.7746|-75.1393;Rehoboth Beach DE|38.7209|-75.0760;Georgetown DE|38.6901|-75.3855;Seaford DE|38.6412|-75.6110;Media PA|39.9168|-75.3877;West Chester PA|39.9607|-75.6055;Kennett Square PA|39.8468|-75.7116;Chester PA|39.8496|-75.3557;Ardmore PA|40.0068|-75.2852;Conshohocken PA|40.0793|-75.3016;Philadelphia Fishtown PA|39.9719|-75.1336;Philadelphia South PA|39.9259|-75.1700;Elkton MD|39.6068|-75.8333', 'Towns the zip-code finder rotates through (name|lat|lon; separated by ;).'],
  ['T1_SUBJECT', '{{topic}}', 'First email subject. {{topic}} = their domain (radiant-de.com) or "<Company> website" when they have none.'],
  ['T1_BODY', 'Hi {{first_name}},\n\n{{opener}} {{why}}\n\n{{concept}}\n\n{{roi}}\n\nWorth a look?\n\n{{signature}}', 'First email. Variables: {{first_name}} {{company}} {{opener}} {{why}} {{concept}} {{roi}} {{site}} {{city}} {{booking}} {{signature}}'],
  ['T2_BODY', 'Hi {{first_name}},\n\nHere\'s {{site}} the way a new visitor sees it today:\n\n{{screenshot}}\n\n{{shot_note}}\n\n{{concept_close}}\n\n{{signature}}', 'Follow-up #1 for leads WITH a site, when a screenshot is available. {{screenshot}} = the inline image; {{shot_note}} = what it shows.'],
  ['T2_BODY_NOSHOT', 'Hi {{first_name}},\n\nFollowing up on {{site}}. {{issue_note}}\n\n{{concept_close}}\n\n{{signature}}', 'Follow-up #1 for leads with a site when no screenshot could be taken.'],
  ['T2_BODY_NOSITE', 'Hi {{first_name}},\n\nOne more thought on {{company}}. Without a site, whatever listings people find, like Google, Yelp or Facebook, become your homepage by default, and you don\'t control what\'s on them. A site puts your hours, services and a way to reach you front and center.\n\n{{concept_close}} Here\'s {{booking_link}} if a quick call is easier.\n\n{{signature}}', 'Follow-up #1 for leads with NO website.'],
  ['T3_BODY', 'Hi {{first_name}},\n\nI\'ll leave this here so I\'m not cluttering your inbox. {{concept_leave}}\n\n{{signature}}', 'Follow-up #2 (last email, same thread).'],
  ['SIGNATURE', 'Mark\nPresident and Lead Web Designer\nDelaware Dev and Design\n302.588.0086 (Mobile - Call/Text)\nwww.dedevanddesign.com', 'Signature used as {{signature}} in every email.'],
  ['SHOT_TOUCH', 'followup1', 'Which email gets the site screenshot: followup1 (recommended for deliverability) or first.'],
  ['TEMPLATE_VERSION', '4', 'Set by the engine. Do not edit.'],
  ['VERIFY_PROVIDERS', 'hunter,zerobounce,neverbounce', 'Email checkers, tried in this order. Each one needs its API key in Apps Script > Project Settings > Script Properties (HUNTER_API_KEY, ZEROBOUNCE_API_KEY, NEVERBOUNCE_API_KEY). Providers without a key are skipped.'],
  ['VERIFY_PER_RUN', '10', 'Max emails checked per run (runs at 6am and 9am). Risky emails go first. Stops early when a provider is out of credits and picks up again when credits come back.'],
  ['HOLD_RISKY_UNVERIFIED', 'TRUE', 'TRUE = risky emails (SBA list, personal mailbox, email domain different from the website) are not emailed until a checker marks them Valid, Webmail or Catch-all. Type OK in a lead\'s Email Check cell to send anyway.'],
  ['LAST_FIND', '', 'Set by the engine.'],
  ['LAST_SEND', '', 'Set by the engine.'],
  ['LAST_REPLY_CHECK', '', 'Set by the engine.'],
  ['LAST_VERIFY', '', 'Set by the engine.'],
];

const OLD_T2_NOSITE = 'Hi {{first_name}},\n\nOne more thought on {{company}}. Without a site, whatever listings people find, like Google, Yelp or Facebook, become your homepage by default, and you don\'t control what\'s on them. A simple site puts your hours, services and a way to reach you front and center.\n\nHappy to walk you through what a site for {{company}} could look like. 15 minutes: {{booking}}\n\n{{signature}}';

const SOURCE_ROWS = [
  ['SBA', true, 0, '', 0, 'SBA Small Business Search export (Delaware). Named owner + email. Imported into the "Import SBA" tab.'],
  ['OSM', true, 0, '', 0, 'OpenStreetMap businesses with websites, rotating through the towns in Settings!OSM_AREAS.'],
  ['NONPROFIT', true, 0, '', 0, 'Delaware nonprofits (ProPublica / IRS). Website found automatically; .org first.'],
  ['DE_LICENSE', true, 0, '', 0, 'Newest Delaware business licenses (data.delaware.gov). Website found automatically.'],
];

const CHAINS = /\b(walmart|target|mcdonald|starbucks|wawa|cvs|walgreens|rite aid|dunkin|subway|7-eleven|wells fargo|bank of america|td bank|pnc|chase|citizens|santander|m&t|home depot|lowe|giant|acme|shoprite|safeway|dollar|autozone|advance auto|jiffy lube|planet fitness|chick-fil-a|wendy|burger king|taco bell|domino|papa john|pizza hut|ups store|fedex|verizon|at&t|t-mobile|sprint|panera|chipotle|applebee|olive garden|petsmart|petco|staples|best buy|aldi|lidl|marshalls|tj maxx|kohl|ross|five below|great clips|supercuts|sherwin|h&r block|jackson hewitt|state farm|allstate|geico|edward jones|re\/max|century 21|keller williams|coldwell|long & foster)\b/i;
const GENERIC = /^(university|college|church|school|schools|foundation|association|society|club|center|centre|academy|council|community|ministries|ministry|fellowship|league|union|alliance|network|institute|hospital|solutions|care|health|home|homes|learning|children|family|families|friends|youth|united|first|new|life|global|world|national|american|state|county|city|local|support|project|program|fund|partners|properties|consulting|management|construction|cleaning|design|designs|marketing|media|tech|technologies|systems|transport|trucking|logistics|auto|repair|beauty|salon|studio|restaurant|grill|cafe|pizza|kitchen|market|store|shop|express|plus|pro|pros|best|quality|premier|elite|royal|golden|green|blue|star)$/;
const FREE_MAIL = /@(gmail|yahoo|hotmail|outlook|aol|comcast|verizon|icloud|me|msn|live|att|sbcglobal|ymail|protonmail)\./i;

/* ============================== PUBLIC ENTRY POINTS ============================== */

/** Run once (or any time) from the editor. Builds tabs, migrates the old Pipeline, installs triggers. */
function setupEngine() {
  const ss = ss_();
  ensureTabs_(ss);
  migrateLegacy_(ss);
  buildDashboard_(ss);
  installTriggers_();
  ss.setActiveSheet(ss.getSheetByName('Dashboard'));
  log_('setupEngine done: ' + ss.getUrl());
  return ss.getUrl();
}

function runFinder() { guard_('LAST_FIND', findLeads_); }
function runSender() { guard_('LAST_SEND', sendDaily_); }
function runReplyCheck() { guard_('LAST_REPLY_CHECK', checkReplies_); }
function runNightly() { guard_(null, nightly_); }
function runWeeklyDigest() { guard_(null, weeklyDigest_); }
function runShots() { guard_(null, prefetchShots_); }
function runVerifier() { guard_('LAST_VERIFY', verifyEmails_); }

/** Emails Mark (NOTIFY_EMAIL) a preview of what the next prospects will receive. Sends nothing to prospects. */
function previewEmails() { guard_(null, previewEmails_); }

/** Manual test: screenshot one site and email it to NOTIFY_EMAIL. */
function testShot() {
  const r = blankRow_(); r[C['Website']] = 'http://radiant-de.com/'; r[C['Site Issues']] = humanIssues_(['nohttps', 'nomobile']);
  const img = takeShot_(r);
  if (!img) { console.log('no screenshot'); return; }
  GmailApp.sendEmail(setting_('NOTIFY_EMAIL', Session.getEffectiveUser().getEmail()), '[TEST] screenshot radiant-de.com', 'See inline image.', { htmlBody: '<img src="cid:shot" style="max-width:600px">', inlineImages: { shot: img }, name: 'DDD Engine (test)' });
  console.log('sent test screenshot, bytes ' + img.getBytes().length);
}

/** Manual test: shows how many checks each email verifier has left. Never prints a key. */
function testVerifiers() {
  providers_().forEach(function (p) { console.log(p.name + ': ' + (p.key ? 'key set, checks left: ' + p.left() : 'no key')); });
}

/** Manual test: builds a concept page for Radiant and prints the link. */
function testConcept() {
  const r = blankRow_(); r[C['Lead ID']] = 'TEST-RADIANT'; r[C['Business']] = 'Radiant Plumbing'; r[C['Website']] = 'http://radiant-de.com/';
  r[C['City']] = 'Wilmington'; r[C['State']] = 'DE'; r[C['Category']] = 'plumbing'; r[C['Email']] = 'dalewegman@radiant-de.com';
  console.log(conceptFor_(r) || 'concept failed (see log)');
}

/** Manual test: audit one URL and print the result. */
function testAudit() { console.log(JSON.stringify(auditSite_('http://radiant-de.com/'), null, 2)); }

/* ============================== SHEET STRUCTURE ============================== */

function ss_() { return SpreadsheetApp.openById(DDD.SHEET_ID); }

function ensureTabs_(ss) {
  const leads = tab_(ss, 'Leads', LEAD_HEADERS);
  ensureLeadCols_(ss);
  const n = Math.max(leads.getMaxRows() - 1, 1);
  leads.getRange(2, C['Stage'] + 1, n, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(STAGES, true).setAllowInvalid(false).build());
  const hold = leads.getRange(2, C['Hold'] + 1, n, 1);
  hold.setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  const ids = leads.getRange(2, 1, n, 1).getValues();
  const hv = hold.getValues();
  if (hv.some(function (r, i) { return !ids[i][0] && r[0] !== ''; })) hold.setValues(hv.map(function (r, i) { return [ids[i][0] ? r[0] : '']; }));
  leads.getRange(2, C['Last Touch'] + 1, n, 2).setNumberFormat('yyyy-mm-dd');
  leads.getRange(2, C['Added'] + 1, n, 2).setNumberFormat('yyyy-mm-dd');
  leads.getRange(2, C['Deal Value'] + 1, n, 1).setNumberFormat('$#,##0');
  const stageCol = String.fromCharCode(65 + C['Stage']);
  const rules = Object.keys(STAGE_COLORS).map(function (s) {
    return SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$' + stageCol + '2="' + s + '"')
      .setBackground(STAGE_COLORS[s]).setRanges([leads.getRange('A2:' + colLetter_(LEAD_HEADERS.length) + leads.getMaxRows())]).build();
  });
  leads.setConditionalFormatRules(rules);
  if (!leads.getFilter()) leads.getRange(1, 1, leads.getMaxRows(), LEAD_HEADERS.length).createFilter();
  leads.setColumnWidth(C['Business'] + 1, 220); leads.setColumnWidth(C['Site Issues'] + 1, 260); leads.setColumnWidth(C['Notes'] + 1, 240);
  leads.setColumnWidth(C['Email Check'] + 1, 200); leads.setColumnWidth(C['Concept'] + 1, 260);

  tab_(ss, 'Website Leads', ['Received', 'Type', 'Name', 'Business', 'Email', 'Phone', 'Website', 'Industry', 'Tier', 'Size', 'Features', 'Care plan', 'Note', 'Design link', 'Lead ID']);
  const clients = tab_(ss, 'Clients', ['Client', 'Contact', 'Email', 'Phone', 'Website', 'Package', 'Project Price', 'Care Plan $/mo', 'Start Date', 'Launch Date', 'Status', 'Lead ID', 'Notes']);
  clients.getRange(2, 11, Math.max(clients.getMaxRows() - 1, 1), 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(['Kickoff', 'In Build', 'Review', 'Launched', 'Care Plan', 'Paused', 'Ended'], true).build());
  clients.getRange('G2:H').setNumberFormat('$#,##0');
  tab_(ss, 'Send Log', ['Date', 'Business', 'Email', 'Subject', 'Variant', 'Type (initial / day-4 / day-10)', 'Gmail Message ID']);
  tab_(ss, 'Do Not Contact', ['Email or Domain', 'Reason', 'Date']);
  const src = tab_(ss, 'Sources', ['Source', 'Enabled', 'Cursor', 'Last Run', 'Added (total)', 'What it is']);
  if (src.getLastRow() < 2) {
    src.getRange(2, 1, SOURCE_ROWS.length, 6).setValues(SOURCE_ROWS);
    src.getRange(2, 2, SOURCE_ROWS.length, 1).insertCheckboxes();
    src.getRange(2, 2, SOURCE_ROWS.length, 1).setValues(SOURCE_ROWS.map(function (r) { return [r[1]]; }));
  }
  const st = tab_(ss, 'Settings', ['Key', 'Value', 'What it does']);
  const have = st.getLastRow() > 1 ? st.getRange(2, 1, st.getLastRow() - 1, 1).getValues().map(function (r) { return r[0]; }) : [];
  SETTINGS_DEFAULTS.forEach(function (r) { if (have.indexOf(r[0]) < 0) st.appendRow(r); });
  const tv = have.indexOf('TEMPLATE_VERSION');
  const curVer = tv >= 0 ? Number(st.getRange(tv + 2, 2).getValue()) || 1 : 1;
  if (curVer < 4) {
    const vals = st.getRange(2, 1, st.getLastRow() - 1, 2).getValues();
    const keys = vals.map(function (r) { return r[0]; });
    const put = function (k) {
      const d = SETTINGS_DEFAULTS.filter(function (x) { return x[0] === k; })[0];
      const i = keys.indexOf(k);
      if (d && i >= 0) st.getRange(i + 2, 2, 1, 2).setValues([[d[1], d[2]]]);
    };
    if (curVer < 2) ['T1_SUBJECT', 'T1_BODY', 'T2_BODY', 'T3_BODY'].forEach(put);
    else if (curVer < 3) put('T2_BODY');
    // v4: link words instead of pasted URLs. Only replace a template Mark hasn't customized.
    const i = keys.indexOf('T2_BODY_NOSITE');
    if (i >= 0 && String(vals[i][1]).replace(/\\n/g, '\n') === OLD_T2_NOSITE) put('T2_BODY_NOSITE');
    put('TEMPLATE_VERSION');
  }
  st.setColumnWidth(2, 420); st.setColumnWidth(3, 420);
  st.getRange('B:C').setWrap(true);
  tab_(ss, 'Import SBA', ['Business name', 'Contact person\'s name', 'Contact person\'s email', 'Address line 1', 'Address line 2', 'City', 'State', 'Zipcode', 'Phone number', 'Website', 'Business trade name', 'County name', 'Year established', 'Primary NAICS code', 'Last updated date']);
  const seen = tab_(ss, '_Seen', ['Key', 'Reason', 'Date']);
  seen.hideSheet();

  const order = ['Dashboard', 'Leads', 'Website Leads', 'Clients', 'Send Log', 'Do Not Contact', 'Sources', 'Settings', 'Import SBA'];
  if (!ss.getSheetByName('Dashboard')) ss.insertSheet('Dashboard', 0);
  order.forEach(function (name, i) { const s = ss.getSheetByName(name); if (s) { ss.setActiveSheet(s); ss.moveActiveSheet(i + 1); } });
}

function tab_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#111827').setFontColor('#f9fafb');
  sh.setFrozenRows(1);
  return sh;
}

function buildDashboard_(ss) {
  const d = ss.getSheetByName('Dashboard') || ss.insertSheet('Dashboard', 0);
  d.clear();
  const L = 'Leads!', stage = L + '$O$2:$O', touches = L + '$P$2:$P', deal = L + '$U$2:$U', src = L + '$L$2:$L';
  const rows = [
    ['Delaware Dev & Design: Business Dashboard', ''],
    ['Updates live. Edit stages in the Leads tab; the engine does the rest.', ''],
    ['', ''],
    ['MONEY', ''],
    ['Won revenue (Won + Client deal values)', '=SUMIFS(' + deal + ',' + stage + ',"Won")+SUMIFS(' + deal + ',' + stage + ',"Client")'],
    ['Open pipeline (Meeting + Proposal deal values)', '=SUMIFS(' + deal + ',' + stage + ',"Meeting")+SUMIFS(' + deal + ',' + stage + ',"Proposal")'],
    ['Monthly care-plan revenue (Clients tab)', '=SUM(Clients!H2:H)'],
    ['', ''],
    ['OUTREACH', ''],
    ['Auto-send is', '=IFERROR(VLOOKUP("AUTO_SEND",Settings!A:B,2,FALSE),"")'],
    ['First emails sent, last 7 days', '=COUNTIFS(\'Send Log\'!A:A,">="&(TODAY()-7),\'Send Log\'!F:F,"initial")'],
    ['Follow-ups sent, last 7 days', '=COUNTIFS(\'Send Log\'!A:A,">="&(TODAY()-7),\'Send Log\'!F:F,"<>initial",\'Send Log\'!F:F,"<>")'],
    ['Prospects emailed (all time)', '=COUNTIF(' + touches + ',">0")'],
    ['Replies (Replied + Meeting + Proposal + Won + Client)', '=COUNTIF(' + stage + ',"Replied")+COUNTIF(' + stage + ',"Meeting")+COUNTIF(' + stage + ',"Proposal")+COUNTIF(' + stage + ',"Won")+COUNTIF(' + stage + ',"Client")'],
    ['Reply rate', '=IFERROR(B14/B13,0)'],
    ['Ready to email (New/Queued with email, score >= MIN_SCORE)', '=COUNTIFS(' + stage + ',"New",' + L + '$D$2:$D,"<>",' + L + '$M$2:$M,">="&IFERROR(VLOOKUP("MIN_SCORE",Settings!A:B,2,FALSE),40))+COUNTIFS(' + stage + ',"Queued",' + L + '$D$2:$D,"<>")'],
    ['SBA contacts still waiting to be checked', '=MAX(0,COUNTA(\'Import SBA\'!A2:A)-IFERROR(VLOOKUP("SBA",Sources!A:C,3,FALSE),0))'],
    ['', ''],
    ['LEADS BY STAGE', ''],
  ];
  STAGES.forEach(function (s) { rows.push([s, '=COUNTIF(' + stage + ',"' + s + '")']); });
  rows.push(['', ''], ['LEADS BY SOURCE', '']);
  ['SBA', 'OSM', 'NONPROFIT', 'DE_LICENSE', 'Website', 'Legacy'].forEach(function (s) { rows.push([s, '=COUNTIF(' + src + ',"' + s + '*")']); });
  rows.push(['', ''], ['ENGINE', ''],
    ['Last lead search', '=IFERROR(VLOOKUP("LAST_FIND",Settings!A:B,2,FALSE),"")'],
    ['Last send run', '=IFERROR(VLOOKUP("LAST_SEND",Settings!A:B,2,FALSE),"")'],
    ['Last reply check', '=IFERROR(VLOOKUP("LAST_REPLY_CHECK",Settings!A:B,2,FALSE),"")']);
  d.getRange(1, 1, rows.length, 2).setValues(rows);
  d.getRange('A1').setFontSize(18).setFontWeight('bold');
  d.getRange('A2').setFontColor('#6b7280');
  rows.forEach(function (r, i) { if (r[1] === '' && r[0] && i > 1) d.getRange(i + 1, 1, 1, 2).setFontWeight('bold').setBackground('#111827').setFontColor('#f9fafb'); });
  d.getRange('B5:B7').setNumberFormat('$#,##0');
  d.getRange('B15').setNumberFormat('0.0%');
  d.setColumnWidth(1, 430); d.setColumnWidth(2, 200);
}

/* ============================== MIGRATION (old Pipeline -> Leads) ============================== */

function migrateLegacy_(ss) {
  const leads = ss.getSheetByName('Leads');
  if (lastRow_(leads) > 1) return;
  const old = ss.getSheetByName('Pipeline') || ss.getSheetByName('Pipeline (archive)');
  if (!old || old.getLastRow() < 2) return;
  const v = old.getDataRange().getValues();
  const h = v[0].map(String);
  const col = function (name) { return h.indexOf(name); };
  const log = ss.getSheetByName('Send Log');
  const sends = {};
  if (log && log.getLastRow() > 1) {
    log.getRange(2, 1, log.getLastRow() - 1, 7).getValues().forEach(function (r) {
      const em = String(r[2]).toLowerCase().trim();
      if (!em) return;
      (sends[em] = sends[em] || []).push({ date: toDate_(r[0]), type: String(r[5]), id: String(r[6]) });
    });
  }
  const minScore = Number(setting_('MIN_SCORE', 40));
  const out = [];
  const now = new Date();
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    const biz = String(r[col('Business')] || '').trim();
    if (!biz) continue;
    const contact = String(r[col('Email or Contact-Form URL')] || '').trim();
    const email = /@/.test(contact) && !/^https?:/i.test(contact) ? contact.toLowerCase() : '';
    const form = email ? '' : contact;
    const cityRaw = String(r[col('City')] || '');
    const score = Number(r[col('Score')]) || 0;
    const row = blankRow_();
    row[C['Lead ID']] = newId_();
    row[C['Business']] = biz;
    row[C['Website']] = r[col('Site')] || '';
    row[C['Email']] = email;
    row[C['Contact Form']] = form;
    row[C['Contact Name']] = r[col('Contact Name')] || '';
    row[C['City']] = cityRaw.split(/[,–(]/)[0].trim();
    row[C['State']] = /\bPA\b/.test(cityRaw) ? 'PA' : 'DE';
    row[C['Category']] = r[col('Trade')] || '';
    row[C['Source']] = 'Legacy (daily run)';
    row[C['Site Score']] = score;
    row[C['Site Issues']] = [r[col('Biggest Gap / Angle')], r[col('Signals')]].filter(String).join(' | ');
    row[C['Notes']] = [r[col('Services')] ? 'Services: ' + r[col('Services')] : '', r[col('Notes')]].filter(String).join(' | ');
    row[C['Added']] = toDate_(r[col('Date Found')]) || now;
    row[C['Updated']] = now;
    const hist = email ? (sends[email] || []) : [];
    if (hist.length) {
      hist.sort(function (a, b) { return (a.date || 0) - (b.date || 0); });
      const first = hist[0], last = hist[hist.length - 1];
      row[C['Touches']] = Math.min(hist.length, 3);
      row[C['Last Touch']] = last.date || '';
      try { row[C['Thread ID']] = GmailApp.getMessageById(first.id).getThread().getId(); } catch (e) { row[C['Thread ID']] = ''; }
      if (hist.length >= 3) { row[C['Stage']] = 'Cold'; }
      else {
        row[C['Stage']] = 'Contacted';
        const days = followupDays_();
        row[C['Next Touch']] = addDays_(first.date || now, days[hist.length - 1]);
      }
    } else if (email && score >= minScore) row[C['Stage']] = 'New';
    else if (email) row[C['Stage']] = 'Low Fit';
    else if (form) row[C['Stage']] = 'Form Only';
    else row[C['Stage']] = 'Low Fit';
    out.push(row);
  }
  if (out.length) leads.getRange(2, 1, out.length, LEAD_HEADERS.length).setValues(out);
  if (old.getName() !== 'Pipeline (archive)') old.setName('Pipeline (archive)');
  const sb = ss.getSheetByName('Scoreboard');
  if (sb) sb.setName('Scoreboard (archive)');
  log_('Migrated ' + out.length + ' legacy rows');
}

/* ============================== FINDER ============================== */

function findLeads_() {
  const t0 = Date.now();
  const ss = ss_();
  const hour = Number(Utilities.formatDate(new Date(), DDD.TZ, 'H'));
  const props = PropertiesService.getScriptProperties();
  const dayKey = 'FOUND_' + today_();
  const already = Number(props.getProperty(dayKey) || 0);
  const target = Number(setting_('NEW_LEADS_PER_DAY', 30)) - already;
  if (target <= 0) return 'daily target reached (' + already + ')';
  if (hour < 5 || hour > 21) return 'outside hours';
  const dd = dedupeIndex_(ss);
  const src = ss.getSheetByName('Sources');
  const srcRows = src.getRange(2, 1, src.getLastRow() - 1, 6).getValues();
  const enabled = srcRows.map(function (r, i) { return { name: r[0], on: r[1] === true, cursor: Number(r[2]) || 0, row: i + 2, added: Number(r[4]) || 0 }; })
    .filter(function (s) { return s.on && FINDERS[s.name]; });
  if (!enabled.length) return 'no sources enabled';
  const rot = Number(props.getProperty('FINDER_ROT') || 0) % enabled.length;
  props.setProperty('FINDER_ROT', String(rot + 1));
  const ordered = enabled.slice(rot).concat(enabled.slice(0, rot));
  const perSource = Math.max(3, Math.ceil(target / enabled.length));
  const minScore = Number(setting_('MIN_SCORE', 40));
  let addedTotal = 0, checked = 0;
  const newRows = [];
  ordered.forEach(function (s) {
    let addedHere = 0, guard = 0;
    while (addedHere < perSource && Date.now() - t0 < DDD.TIME_BUDGET_MS && guard++ < 6) {
      let batch;
      try { batch = FINDERS[s.name](s, 15); } catch (err) { log_('finder ' + s.name + ' failed: ' + err); break; }
      if (!batch || !batch.length) break;
      for (let i = 0; i < batch.length && addedHere < perSource && Date.now() - t0 < DDD.TIME_BUDGET_MS; i++) {
        const lead = batch[i];
        if (isDup_(dd, lead)) continue;
        const row = qualify_(lead, minScore);
        remember_(dd, lead);
        checked++;
        if (row.skip) { seen_(ss, lead, row.skip); continue; }
        newRows.push(row); addedHere++;
      }
    }
    s.added += addedHere; addedTotal += addedHere;
    src.getRange(s.row, 3, 1, 3).setValues([[s.cursor, now_(), s.added]]);
  });
  if (newRows.length) {
    const leads = ss.getSheetByName('Leads');
    leads.getRange(lastRow_(leads) + 1, 1, newRows.length, LEAD_HEADERS.length).setValues(newRows);
  }
  props.setProperty(dayKey, String(already + addedTotal));
  return 'checked ' + checked + ', added ' + addedTotal + ' ready-to-email (today ' + (already + addedTotal) + ')';
}

/** Audit + score a raw lead. Returns a Leads row, or null if it can't be contacted. */
function qualify_(lead, minScore) {
  let site = normUrl_(lead.website);
  if (!site && lead.email && !FREE_MAIL.test(lead.email)) site = 'https://' + lead.email.split('@')[1];
  let audit = null;
  if (site) audit = auditSite_(site);
  if (!site || (audit && audit.down && !lead.website)) {
    if (lead.discover) {
      const found = guessWebsite_(lead.business, lead.org);
      if (found) { site = found; audit = auditSite_(found); }
    }
  }
  let email = (lead.email || '').toLowerCase().trim();
  let form = '';
  let score, issues;
  if (audit) {
    if (!email && audit.email) email = audit.email;
    form = audit.contactForm || '';
    score = audit.score; issues = audit.issueText;
    if (audit.parked || (audit.down && !normUrl_(lead.website))) { site = ''; score = 95; issues = 'No website found'; }
  } else { score = 95; issues = 'No website found'; site = ''; }
  if (audit && audit.closed) return { skip: 'site says closed' };
  if (!email) return { skip: form ? 'contact form only' : 'no contact' };
  if (!hasMx_(email)) return { skip: 'email domain has no mail server' };
  if (score < minScore) return { skip: 'site looks fine (score ' + score + ')' };
  const row = blankRow_();
  row[C['Lead ID']] = newId_();
  row[C['Business']] = lead.business;
  row[C['Website']] = site || '';
  row[C['Email']] = email;
  row[C['Contact Form']] = email ? '' : form;
  row[C['Contact Name']] = lead.contactName || '';
  row[C['Phone']] = lead.phone || '';
  row[C['City']] = lead.city || '';
  row[C['State']] = lead.state || '';
  row[C['Zip']] = lead.zip || '';
  row[C['Category']] = lead.category || '';
  row[C['Source']] = lead.source;
  row[C['Site Score']] = score;
  row[C['Site Issues']] = issues;
  row[C['Stage']] = 'New';
  row[C['Touches']] = 0;
  row[C['Notes']] = lead.notes || '';
  row[C['Added']] = new Date();
  row[C['Updated']] = new Date();
  return row;
}

const FINDERS = {
  /** SBA Small Business Search export rows sitting in the "Import SBA" tab. */
  SBA: function (s, n) {
    const sh = ss_().getSheetByName('Import SBA');
    const last = sh.getLastRow();
    if (s.cursor + 2 > last) return [];
    const take = Math.min(n, last - (s.cursor + 1));
    const rows = sh.getRange(s.cursor + 2, 1, take, 15).getValues();
    s.cursor += take;
    const clean = function (v) { v = String(v || '').trim(); return /hidden this/i.test(v) ? '' : v; };
    return rows.map(function (r) {
      r = r.map(clean);
      const name = String(r[10] || r[0]).trim();
      const upd = toDate_(r[14]);
      if (upd && upd < addDays_(new Date(), -1095)) return { business: '', email: '' };
      return { business: titleCase_(name), contactName: titleCase_(String(r[1]).trim()), email: String(r[2]).trim(), city: titleCase_(String(r[5])),
        state: /delaware/i.test(r[6]) ? 'DE' : String(r[6]), zip: String(r[7]).slice(0, 5), phone: String(r[8]), website: String(r[9]), category: naics_(r[13]),
        notes: ['Active: SBA profile' + (upd ? ' updated ' + Utilities.formatDate(upd, DDD.TZ, 'yyyy-MM-dd') : ''), r[12] ? 'Est. ' + r[12] : ''].filter(String).join(' | '), source: 'SBA', discover: !String(r[9]).trim() };
    }).filter(function (l) { return l.business && /@/.test(l.email); });
  },

  /** OpenStreetMap: businesses with a website or email near a town center. */
  OSM: function (s, n) {
    const areas = String(setting_('OSM_AREAS', '')).split(';').map(function (a) { const p = a.split('|'); return { name: p[0], lat: p[1], lon: p[2] }; }).filter(function (a) { return a.lat; });
    if (!areas.length) return [];
    const a = areas[s.cursor % areas.length];
    s.cursor = (s.cursor + 1) % areas.length;
    const q = '[out:json][timeout:60];(' +
      'nwr(around:3500,' + a.lat + ',' + a.lon + ')["name"]["website"][~"^(shop|craft|office|healthcare)$"~"."];' +
      'nwr(around:3500,' + a.lat + ',' + a.lon + ')["name"]["website"]["amenity"~"^(restaurant|cafe|bar|pub|fast_food|dentist|doctors|clinic|veterinary|car_repair|car_wash|childcare|kindergarten|driving_school|place_of_worship|community_centre|events_venue)$"];' +
      'nwr(around:3500,' + a.lat + ',' + a.lon + ')["name"]["website"]["leisure"~"^(fitness_centre|sports_centre|dance)$"];' +
      ');out center tags 400;';
    const json = overpass_(q);
    const state = (a.name.match(/\b([A-Z]{2})$/) || [])[1] || '';
    return (json.elements || []).map(function (e) {
      const t = e.tags || {};
      const cat = t.shop || t.craft || t.office || t.amenity || t.healthcare || t.leisure || '';
      return { business: t.name, website: t.website || t['contact:website'] || '', email: t.email || t['contact:email'] || '',
        phone: t.phone || t['contact:phone'] || '', city: t['addr:city'] || a.name.replace(/\s+[A-Z]{2}$/, ''), state: t['addr:state'] || state,
        zip: t['addr:postcode'] || '', category: String(cat).replace(/_/g, ' '), source: 'OSM ' + a.name, discover: false };
    }).filter(function (l) { return l.business && !CHAINS.test(l.business); });
  },

  /** Delaware nonprofits via ProPublica Nonprofit Explorer (IRS data). */
  NONPROFIT: function (s, n) {
    const page = s.cursor;
    const res = fetchJson_('https://projects.propublica.org/nonprofits/api/v2/search.json?state%5Bid%5D=DE&page=' + page);
    s.cursor = page + 1;
    if (!res || !res.organizations || !res.organizations.length) { s.cursor = 0; return []; }
    const yr = new Date().getFullYear();
    return res.organizations.filter(function (o) {
      return !/\b(TRUST|FUND|PAC|POLITICAL|HOMEOWNERS|CONDOMINIUM|CONDO|MAINTENANCE CORP|PATIENT ASSISTANCE|RETIREMENT|PENSION|VEBA|EMPLOYEES BENEFIT|INSURANCE|UNIVERSITY|COLLEGE|HOSPITAL|HEALTH SYSTEM|LINUX|NATIONAL|INTERNATIONAL|AMERICAN|GLOBAL|WORLD)\b/i.test(o.name);
    }).map(function (o) {
      const det = fetchJson_('https://projects.propublica.org/nonprofits/api/v2/organizations/' + o.ein + '.json');
      const f = det && Array.isArray(det.filings_with_data) && det.filings_with_data[0];
      const rev = f ? Number(f.totrevenue) || 0 : 0;
      if (!f || Number(f.tax_prd_yr) < yr - 3 || rev < 25000 || rev > 5000000) return null;
      return { business: titleCase_(o.name), city: titleCase_(o.city), state: o.state, category: 'nonprofit' + (o.ntee_code ? ' (' + o.ntee_code + ')' : ''),
        notes: 'Active: IRS filing for ' + f.tax_prd_yr + ', revenue $' + Math.round(rev).toLocaleString('en-US') + ' | EIN ' + (o.strein || o.ein), source: 'NONPROFIT', discover: true, org: true };
    }).filter(Boolean);
  },

  /** Newest Delaware business licenses (data.delaware.gov). Sole props list the owner's name. */
  DE_LICENSE: function (s, n) {
    const where = encodeURIComponent("state='DE' AND category NOT IN ('TRADE NAME ONLY REGISTRANT','WHOLESALER','MANUFACTURER','LESSOR OF REAL ESTATE') AND current_license_valid_to >= '" + today_() + "T00:00:00'");
    const url = 'https://data.delaware.gov/resource/5zy2-grhr.json?$where=' + where + '&$order=license_number%20DESC&$limit=40&$offset=' + s.cursor;
    const rows = fetchJson_(url) || [];
    s.cursor += rows.length;
    if (s.cursor > 4000 || !rows.length) s.cursor = 0;
    return rows.map(function (r) {
      const legal = String(r.business_name || ''), trade = String(r.trade_name || legal);
      const isPerson = !/\b(LLC|INC|CORP|CO|LTD|LP|LLP|PLLC|PA|COMPANY|GROUP|SERVICES|ASSOCIATES|TRUST)\b/i.test(legal) && legal.split(/\s+/).length <= 4 && legal !== trade;
      return { business: titleCase_(trade), contactName: isPerson ? titleCase_(legal) : '', city: titleCase_(r.city), state: 'DE', zip: String(r.zip || '').slice(0, 5),
        category: titleCase_(r.category || ''), notes: 'Active: DE license ' + r.license_number + ' valid through ' + String(r.current_license_valid_to || '').slice(0, 10),
        source: 'DE_LICENSE', discover: true, org: false };
    });
  },
};

function overpass_(q) {
  const urls = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  for (let i = 0; i < urls.length; i++) {
    try {
      const r = UrlFetchApp.fetch(urls[i], { method: 'post', payload: { data: q }, muteHttpExceptions: true, headers: { 'User-Agent': DDD.UA } });
      const txt = r.getContentText();
      if (r.getResponseCode() === 200 && txt.charAt(0) === '{') return JSON.parse(txt);
      log_('overpass ' + urls[i] + ' HTTP ' + r.getResponseCode());
    } catch (e) { log_('overpass ' + urls[i] + ' ' + e); }
  }
  return { elements: [] };
}

/* ============================== SITE AUDIT ============================== */

function auditSite_(url) {
  const host = hostOf_(url);
  const res = { url: url, score: 0, issues: [], issueText: '', email: '', contactForm: '', down: false, https: false, year: null };
  if (!host) { res.down = true; res.score = 90; res.issueText = 'Website address is invalid'; return res; }
  let page = get_('https://' + host);
  if (page && page.code < 400) res.https = true;
  else {
    const p2 = get_('http://' + host);
    if (p2 && (!page || p2.code < 400)) page = p2;
  }
  if (page && [401, 403, 406, 429, 503].indexOf(page.code) >= 0) {
    res.score = 30; res.issues.push('blocked'); res.issueText = 'Could not check the site (it blocks automated checks)';
    return res;
  }
  if (page && page.code < 400 && PARKED.test(page.html.slice(0, 20000))) {
    res.down = true; res.parked = true; res.score = 95; res.issues.push('parked'); res.issueText = 'No website found (domain is parked or for sale)';
    return res;
  }
  if (page && page.code < 400 && page.html.length < 20000 && PLACEHOLDER.test(page.html)) {
    res.score = 90; res.issues.push('placeholder'); res.issueText = 'Website is an under-construction placeholder';
    res.email = pickEmail_(page.html, host);
    return res;
  }
  if (!page || page.code >= 500 || page.code === 404 || page.code === 410 || page.html.length < 200) {
    res.down = true; res.score = 90; res.issues.push('down'); res.issueText = 'Website did not load';
    return res;
  }
  const html = page.html;
  const head = html.slice(0, 60000);
  if (/permanently closed|we have closed|closed (our doors )?for good|no longer in business|out of business|has (permanently )?closed its doors/i.test(html.slice(0, 80000))) {
    res.closed = true; res.score = 0; res.issueText = 'Site says the business has closed';
    return res;
  }
  const yr = new Date().getFullYear();
  if (!res.https) { res.score += 25; res.issues.push('nohttps'); }
  if (!/<meta[^>]+name=["']?viewport/i.test(head)) { res.score += 25; res.issues.push('nomobile'); }
  const years = (html.match(/(?:©|&copy;|&#169;|copyright)[^0-9]{0,40}((?:19|20)\d{2})(?:\s*[-–]\s*((?:19|20)\d{2}))?/gi) || [])
    .map(function (m) { const ys = m.match(/(?:19|20)\d{2}/g) || []; return Math.max.apply(null, ys.map(Number)); }).filter(function (y) { return y <= yr; });
  res.year = years.length ? Math.max.apply(null, years) : null;
  if (res.year && res.year <= yr - 4) { res.score += 15; res.issues.push('old:' + res.year); }
  else if (res.year && res.year <= yr - 2) { res.score += 8; res.issues.push('old:' + res.year); }
  else if (!res.year) res.score += 3;
  if (/frontpage|homestead|web\.com|sitebuilder|dreamweaver|iweb|\.swf|shockwave|<font[\s>]|<frameset|<marquee|jquery[-.]1\.[0-9]\./i.test(head) || (head.match(/<table/gi) || []).length >= 4) {
    res.score += 15; res.issues.push('legacy');
  }
  if (!/<form|book (now|online|an appointment|a consultation)|schedule (now|online|an appointment|service)|request (a )?(quote|estimate|appointment)|get (a |your )?(free )?(quote|estimate)|calendly|acuity|squareup\.com\/appointments|booksy|vagaro|mindbody|housecallpro|jobber|servicetitan/i.test(html)) {
    res.score += 10; res.issues.push('nocta');
  }
  if (page.ms > 3500) { res.score += 7; res.issues.push('slow'); }
  if (/wix\.com|squarespace|shopify|webflow/i.test(head)) res.score -= 5;
  res.score = Math.max(0, Math.min(100, res.score));
  res.issueText = humanIssues_(res.issues);
  res.email = pickEmail_(html, host);
  const contact = (html.match(/href=["']([^"'#]*(?:contact|about|reach|location)[^"'#]*)["']/i) || [])[1];
  if (contact) {
    const cu = absUrl_(contact, (res.https ? 'https://' : 'http://') + host + '/');
    if (!res.email && cu) {
      const cp = get_(cu);
      if (cp && cp.code < 400) {
        res.email = pickEmail_(cp.html, host);
        if (/<form/i.test(cp.html)) res.contactForm = cu;
      }
    } else if (cu) res.contactForm = cu;
  }
  return res;
}

const ENGINE_PHRASE = /isn't set up for phones|security warning|Not secure"|hasn't been updated since|older platform|no easy way to request a quote|loads slowly/;
const PLACEHOLDER = /under construction|coming soon|launching soon|site is being built|website is on its way|check back (soon|later)/i;
const PARKED = /domainmarket|domain market|is available for purchase|make an offer on this domain|domain (is )?for sale|buy this domain|this domain (has expired|may be for sale)|parked (free|domain)|sedoparking|hugedomains|godaddy\.com\/forsale|dan\.com|afternic|account suspended/i;

function humanIssues_(codes) {
  const map = { nomobile: 'it isn\'t set up for phones', nohttps: 'Chrome now stops visitors with a security warning before it\'ll open it', legacy: 'it\'s built on an older platform',
    nocta: 'there\'s no easy way to request a quote or book online', slow: 'it loads slowly' };
  const parts = [];
  codes.forEach(function (c) {
    if (map[c]) parts.push(map[c]);
    else if (c.indexOf('old:') === 0) parts.push('it looks like it hasn\'t been updated since ' + c.slice(4));
  });
  return parts.join('; ');
}

function pickEmail_(html, host) {
  const text = html.replace(/&#64;|&#x40;|\[at\]|\(at\)/gi, '@').replace(/%40/g, '@');
  const found = (text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []).map(function (e) { return e.toLowerCase().replace(/^(mailto:|u003e)/, ''); })
    .filter(function (e) { return !/\.(png|jpe?g|gif|svg|webp|css|js)$/.test(e) && !/(example|domain|yourdomain|email|sentry|wixpress|sentry-next|godaddy|wordpress|schema|w3|domainmarket|sedo|hugedomains|afternic|dan)\.(com|org|io)$/.test(e) && !/^(noreply|no-reply|donotreply|privacy|abuse|webmaster)@/.test(e); });
  if (!found.length) return '';
  const base = host.replace(/^www\./, '');
  const same = found.filter(function (e) { return e.split('@')[1].indexOf(base) >= 0; });
  const pick = (same.length ? same : found);
  const pref = pick.filter(function (e) { return /^(info|contact|office|hello|sales|admin|owner)@/.test(e); });
  return (pref[0] || pick[0]);
}

/** Try likely domains for a business name. Returns a working URL that mentions the business, or ''. */
function guessWebsite_(name, preferOrg) {
  const stop = /\b(llc|l\.l\.c|inc|incorporated|corp|corporation|co|company|ltd|lp|llp|pllc|pa|the|of|de|delaware|services|service|group|enterprises|holdings)\b/g;
  const clean = String(name).toLowerCase().replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9 ]/g, ' ');
  const tokens = clean.replace(stop, ' ').split(/\s+/).filter(Boolean);
  if (!tokens.length || tokens.join('').length < 4) return '';
  const full = clean.split(/\s+/).filter(function (t) { return t && !/^(llc|inc|corp|co|ltd|the)$/.test(t); });
  const slugs = unique_([tokens.join(''), full.join(''), tokens.filter(function (t) { return t !== 'and'; }).join(''), tokens.join('-'), tokens.join('') + 'de', tokens.slice(0, 2).join('')])
    .filter(function (s) { return s.length >= 4 && s.length <= 40; }).slice(0, 4);
  const tlds = preferOrg ? ['.org', '.com'] : ['.com', '.net'];
  const key = tokens.filter(function (t) { return t.length >= 3 && t !== 'and' && !GENERIC.test(t); });
  if (!key.length || (key.length === 1 && key[0].length < 6)) return '';
  for (let i = 0; i < slugs.length; i++) {
    for (let j = 0; j < tlds.length; j++) {
      const url = 'https://' + slugs[i] + tlds[j];
      const p = get_(url);
      if (!p || p.code >= 400 || PARKED.test(p.html.slice(0, 20000))) continue;
      const txt = p.html.slice(0, 30000).toLowerCase();
      const title = ((txt.match(/<title[^>]*>([^<]*)/) || [])[1] || '');
      const hits = key.filter(function (t) { return txt.indexOf(t) >= 0; }).length;
      const inTitle = key.some(function (t) { return title.indexOf(t) >= 0; });
      if (inTitle && hits / key.length >= 0.75) return url;
    }
  }
  return '';
}

/* ============================== SENDER ============================== */

function sendDaily_() {
  const day = Number(Utilities.formatDate(new Date(), DDD.TZ, 'u'));
  if (day >= 6) return 'weekend';
  const ss = ss_();
  const auto = String(setting_('AUTO_SEND', 'FALSE')).toUpperCase() === 'TRUE';
  const sh = ss.getSheetByName('Leads');
  const data = sh.getDataRange().getValues();
  const minScore = Number(setting_('MIN_SCORE', 40));
  const cap = Number(setting_('FIRST_TOUCH_PER_DAY', 12));
  const days = followupDays_();
  const dnc = dncSet_(ss);
  const today = startOfDay_(new Date());
  const me = Session.getEffectiveUser().getEmail().toLowerCase();
  let sentFirst = 0, sentFollow = 0;
  const dirty = {};

  // Queue: mark eligible New leads as Queued (visible even when auto-send is off).
  const eligible = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (r[C['Stage']] === 'New' && isEmail_(r[C['Email']]) && Number(r[C['Site Score']]) >= minScore && r[C['Hold']] !== true) eligible.push(i);
    if (r[C['Stage']] === 'Queued' && r[C['Hold']] !== true) eligible.push(i);
  }
  eligible.sort(function (a, b) { return (Number(data[b][C['Site Score']]) || 0) - (Number(data[a][C['Site Score']]) || 0); });
  if (!auto) {
    eligible.slice(0, cap).forEach(function (i) { if (data[i][C['Stage']] !== 'Queued') { data[i][C['Stage']] = 'Queued'; data[i][C['Updated']] = new Date(); dirty[i] = true; } });
    flush_(sh, data, dirty);
    return 'auto-send off; queued ' + Object.keys(dirty).length;
  }

  // 1) Follow-ups due today.
  let liveShots = 0;
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (r[C['Stage']] !== 'Contacted' || r[C['Hold']] === true) continue;
    const t = Number(r[C['Touches']]) || 0;
    const due = toDate_(r[C['Next Touch']]);
    if (t < 1 || t > 2 || !due || startOfDay_(due) > today || !r[C['Thread ID']]) continue;
    if (MailApp.getRemainingDailyQuota() < 10) break;
    try {
      const msg = composeFollowUp_(r, t, liveShots);
      if (msg.liveShot) liveShots++;
      const msgId = sendFollowUp_(r, msg, me);
      logSend_(ss, r, '(thread reply)', t === 1 ? 'day-' + days[0] : 'day-' + days[1], msgId);
      r[C['Touches']] = t + 1;
      r[C['Last Touch']] = new Date();
      r[C['Next Touch']] = t === 1 ? addDays_(new Date(), Math.max(1, days[1] - days[0])) : '';
      r[C['Updated']] = new Date();
      dirty[i] = true; sentFollow++;
      Utilities.sleep(1500);
    } catch (err) { log_('follow-up failed ' + r[C['Business']] + ': ' + err); r[C['Notes']] = appendNote_(r[C['Notes']], 'follow-up failed: ' + err); dirty[i] = true; }
  }

  // 2) First touches. Brake: if recent bounces are high, stop and turn auto-send off.
  const brake = bounceRate_(ss, data);
  if (brake.sent >= 20 && brake.rate > 0.05) {
    setSetting_('AUTO_SEND', 'FALSE');
    GmailApp.sendEmail(setting_('NOTIFY_EMAIL', me), 'DDD paused: bounce rate ' + Math.round(brake.rate * 100) + '%',
      brake.bounced + ' of the last ' + brake.sent + ' first emails bounced. Auto-send is now OFF to protect the Gmail account. Check the Bounced leads, then set AUTO_SEND back to TRUE.', { name: 'DDD Engine' });
    flush_(sh, data, dirty);
    return 'paused: bounce rate ' + brake.bounced + '/' + brake.sent;
  }
  for (let k = 0; k < eligible.length && sentFirst < cap; k++) {
    const i = eligible[k], r = data[i];
    const email = String(r[C['Email']]).toLowerCase().trim();
    if (!isEmail_(email)) continue;
    if (dnc[email] || dnc[email.split('@')[1]]) { r[C['Stage']] = 'Do Not Contact'; dirty[i] = true; continue; }
    if (!hasMx_(email)) { r[C['Stage']] = 'Bounced'; r[C['Notes']] = appendNote_(r[C['Notes']], 'Email domain has no mail server; not sent'); dirty[i] = true; continue; }
    if (!sendableEmail_(r)) continue; // risky and not verified yet: waits for the verifier
    if (MailApp.getRemainingDailyQuota() < 10) break;
    const siteNow = String(r[C['Website']] || '');
    if (siteNow && !/No website/i.test(String(r[C['Site Issues']])) && !ENGINE_PHRASE.test(String(r[C['Site Issues']])) && !/under-construction|did not load/i.test(String(r[C['Site Issues']]))) {
      const a = auditSite_(siteNow);
      if (a.closed || (!a.down && a.score < minScore)) {
        r[C['Stage']] = 'Low Fit'; r[C['Site Score']] = a.score; r[C['Site Issues']] = a.issueText || 'Re-checked: site looks fine';
        r[C['Updated']] = new Date(); dirty[i] = true; continue;
      }
      r[C['Site Score']] = a.score; r[C['Site Issues']] = a.issueText; dirty[i] = true;
    }
    if (GmailApp.search('in:sent to:' + email, 0, 1).length) {
      r[C['Stage']] = 'Contacted'; r[C['Touches']] = Math.max(1, Number(r[C['Touches']]) || 0);
      r[C['Notes']] = appendNote_(r[C['Notes']], 'Already emailed before (found in Sent); not re-sent');
      dirty[i] = true; continue;
    }
    try {
      if (!r[C['Concept']]) { conceptFor_(r); dirty[i] = true; }
      const subject = fill_(setting_('T1_SUBJECT', ''), r);
      let body = fill_(setting_('T1_BODY', ''), r) + footer_();
      const opts = { name: setting_('FROM_NAME', 'Delaware Dev & Design') };
      if (String(setting_('SHOT_TOUCH', 'followup1')).toLowerCase() === 'first' && r[C['Website']] && !/No website/i.test(String(r[C['Site Issues']])) && sentFirst < 6) {
        const img = takeShot_(r);
        if (img) {
          const parts = body.split('\n\n');
          parts.splice(2, 0, '{{screenshot}}');
          body = parts.join('\n\n');
          opts.inlineImages = { shot: img };
        }
      }
      opts.htmlBody = toHtml_(body);
      const textBody = toText_(body.replace('{{screenshot}}', '[Screenshot of the site]'));
      const msg = GmailApp.createDraft(email, subject, textBody, opts).send();
      r[C['Thread ID']] = msg.getThread().getId();
      r[C['Stage']] = 'Contacted';
      r[C['Touches']] = 1;
      r[C['Last Touch']] = new Date();
      r[C['Next Touch']] = addDays_(new Date(), days[0]);
      r[C['Updated']] = new Date();
      logSend_(ss, r, subject, 'initial', msg.getId());
      dirty[i] = true; sentFirst++;
      Utilities.sleep(2000 + Math.floor(Math.random() * 3000));
    } catch (err) { log_('send failed ' + r[C['Business']] + ': ' + err); r[C['Notes']] = appendNote_(r[C['Notes']], 'send failed: ' + err); dirty[i] = true; }
  }
  flush_(sh, data, dirty);
  return 'sent ' + sentFirst + ' first + ' + sentFollow + ' follow-ups';
}

/** Builds follow-up #1 (with screenshot when possible) or #2. Returns { text, html?, img?, liveShot? }. */
function composeFollowUp_(r, touch, liveShotsUsed) {
  const site = String(r[C['Website']] || '').trim();
  const noSite = !site || /No website/i.test(String(r[C['Site Issues']]));
  const plain = function (key, live) { const t = fill_(setting_(key, ''), r) + footer_(); return { text: toText_(t), html: toHtml_(t), liveShot: live }; };
  if (touch >= 2) return plain('T3_BODY');
  if (noSite) return plain('T2_BODY_NOSITE');
  if (String(setting_('SHOT_TOUCH', 'followup1')).toLowerCase() === 'first') return plain('T2_BODY_NOSHOT');
  let img = loadShot_(r[C['Lead ID']]), live = false;
  if (!img && liveShotsUsed < 3) { img = takeShot_(r); live = true; }
  if (!img) return plain('T2_BODY_NOSHOT', live);
  const tpl = fill_(setting_('T2_BODY', ''), r) + footer_();
  return { text: toText_(tpl.replace('{{screenshot}}', '[Screenshot of ' + site.replace(/^https?:\/\//, '') + ']')), html: toHtml_(tpl), img: img, liveShot: live };
}

function sendFollowUp_(r, msg, me) {
  const email = String(r[C['Email']]).toLowerCase();
  const thread = GmailApp.getThreadById(String(r[C['Thread ID']]));
  const msgs = thread.getMessages();
  const lastMine = msgs.filter(function (m) { return m.getFrom().toLowerCase().indexOf(me) >= 0; }).pop() || msgs[msgs.length - 1];
  const opts = { name: setting_('FROM_NAME', 'Delaware Dev & Design') };
  if (msg.html) opts.htmlBody = msg.html;
  if (msg.img) opts.inlineImages = { shot: msg.img };
  const draft = lastMine.createDraftReplyAll(msg.text, opts);
  const to = (draft.getMessage().getTo() || '').toLowerCase();
  let id;
  if (to.indexOf(email) >= 0 && to.indexOf(me) < 0) id = draft.send().getId();
  else {
    draft.deleteDraft();
    id = GmailApp.createDraft(email, 'Re: ' + thread.getFirstMessageSubject(), msg.text, opts).send().getId();
  }
  clearShot_(r[C['Lead ID']]);
  return id;
}

/** Email text -> simple HTML. [words](url) becomes a link on the words (no pasted URLs); bare URLs still link; {{screenshot}} -> inline image. */
function toHtml_(text) {
  const links = [];
  let esc = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  esc = esc.replace(MD_LINK, function (m, words, url) { links.push('<a href="' + url.replace(/"/g, '%22') + '" style="color:#1d4ed8">' + words + '</a>'); return '\u0000' + (links.length - 1) + '\u0000'; });
  esc = esc.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/(^|[\s(])(www\.[a-z0-9.-]+\.[a-z]{2,}[^\s<]*)/gi, '$1<a href="https://$2">$2</a>');
  esc = esc.replace(/\u0000(\d+)\u0000/g, function (m, n) { return links[Number(n)]; });
  return '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#111">' +
    esc.replace('{{screenshot}}', '<img src="cid:shot" alt="Screenshot of the site" style="display:block;max-width:560px;width:100%;border:1px solid #d1d5db;border-radius:6px">')
      .replace(/\n/g, '<br>') + '</div>';
}

/** Plain-text fallback for mail apps that don't show HTML: [words](url) -> words (url). */
function toText_(text) { return String(text).replace(MD_LINK, '$1 ($2)'); }
const MD_LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;

/* ---------- screenshots (Cloudflare Browser Run via dedevanddesign.com/api/shot) ---------- */

function takeShot_(r) {
  const site = normUrl_(r[C['Website']]);
  if (!site || typeof SECRET === 'undefined') return null;
  const issues = String(r[C['Site Issues']] || '');
  const https = /security warning|Not secure|no HTTPS|nohttps|HTTP only/i.test(issues);
  const url = https ? site.replace(/^https:/, 'http:') : site;
  const mode = /phones/.test(issues) && !https ? 'mobile' : 'desktop';
  try {
    const res = UrlFetchApp.fetch('https://dedevanddesign.com/api/shot', { method: 'post', contentType: 'application/json',
      payload: JSON.stringify({ secret: SECRET, url: url, mode: mode }), muteHttpExceptions: true });
    if (res.getResponseCode() !== 200 || String(res.getHeaders()['Content-Type'] || res.getHeaders()['content-type']).indexOf('image') < 0) {
      log_('shot failed ' + url + ' HTTP ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 120));
      return null;
    }
    const blob = res.getBlob().setName('shot.jpg');
    return blob.getBytes().length > 12000 ? blob : null;
  } catch (e) { log_('shot error ' + url + ': ' + e); return null; }
}

function saveShot_(leadId, blob) {
  const sh = shotsTab_();
  const b64 = Utilities.base64Encode(blob.getBytes());
  const parts = []; for (let i = 0; i < b64.length; i += 45000) parts.push(b64.slice(i, i + 45000));
  clearShot_(leadId);
  sh.appendRow([leadId, new Date()].concat(parts));
}
function loadShot_(leadId) {
  const sh = shotsTab_();
  if (sh.getLastRow() < 2) return null;
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
  for (let i = 0; i < v.length; i++) if (String(v[i][0]) === String(leadId)) {
    const b64 = v[i].slice(2).join('');
    return b64 ? Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', 'shot.jpg') : null;
  }
  return null;
}
function clearShot_(leadId) {
  const sh = shotsTab_();
  if (sh.getLastRow() < 2) return;
  const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === String(leadId)) sh.deleteRow(i + 2);
}
function shotsTab_() {
  const ss = ss_();
  let sh = ss.getSheetByName('_Shots');
  if (!sh) { sh = ss.insertSheet('_Shots'); sh.appendRow(['Lead ID', 'Taken']); sh.hideSheet(); }
  return sh;
}

/** 8am: grab screenshots for follow-ups due today so the 10am send is fast. */
function prefetchShots_() {
  const t0 = Date.now();
  const sh = ss_().getSheetByName('Leads');
  const data = sh.getDataRange().getValues();
  const tomorrow = startOfDay_(addDays_(new Date(), 1));
  let n = 0;
  for (let i = 1; i < data.length && Date.now() - t0 < DDD.TIME_BUDGET_MS && n < 15; i++) {
    const r = data[i];
    const due = toDate_(r[C['Next Touch']]);
    if (r[C['Stage']] !== 'Contacted' || Number(r[C['Touches']]) !== 1 || !due || startOfDay_(due) > tomorrow) continue;
    if (!r[C['Website']] || /No website/i.test(String(r[C['Site Issues']])) || loadShot_(r[C['Lead ID']])) continue;
    const img = takeShot_(r);
    if (img) { saveShot_(r[C['Lead ID']], img); n++; }
  }
  // Concept pages for the leads most likely to be emailed today, so the 10am send doesn't wait on them.
  const cap = Number(setting_('FIRST_TOUCH_PER_DAY', 12));
  const next = [];
  for (let i = 1; i < data.length; i++) if (['New', 'Queued'].indexOf(data[i][C['Stage']]) >= 0 && !data[i][C['Concept']] && isEmail_(data[i][C['Email']]) && sendableEmail_(data[i])) next.push(i);
  next.sort(function (a, b) { return (Number(data[b][C['Site Score']]) || 0) - (Number(data[a][C['Site Score']]) || 0); });
  let made = 0;
  next.slice(0, cap).forEach(function (i) {
    if (Date.now() - t0 > DDD.TIME_BUDGET_MS) return;
    if (conceptFor_(data[i])) { sh.getRange(i + 1, C['Concept'] + 1).setValue(data[i][C['Concept']]); made++; }
  });
  return 'shots ' + n + ', concepts ' + made;
}

/* ---------- preview ---------- */
function previewEmails_() {
  const to = setting_('NOTIFY_EMAIL', Session.getEffectiveUser().getEmail());
  const data = ss_().getSheetByName('Leads').getDataRange().getValues();
  const pool = data.slice(1).filter(function (r) { return ['New', 'Queued'].indexOf(r[C['Stage']]) >= 0 && r[C['Email']]; });
  const withSite = pool.filter(function (r) { return r[C['Website']] && !/No website/i.test(String(r[C['Site Issues']])); })[0]
    || data.slice(1).filter(function (r) { return /radiant-de\.com/.test(String(r[C['Website']])); })[0];
  const noSite = pool.filter(function (r) { return !r[C['Website']] || /No website/i.test(String(r[C['Site Issues']])); })[0];
  let sent = 0;
  const sh = ss_().getSheetByName('Leads');
  [withSite, noSite].filter(Boolean).forEach(function (r) {
    if (!r[C['Concept']]) {
      const url = conceptFor_(r);
      const at = data.indexOf(r);
      if (url && at > 0) sh.getRange(at + 1, C['Concept'] + 1).setValue(url);
    }
    const subj = fill_(setting_('T1_SUBJECT', ''), r);
    const first = fill_(setting_('T1_BODY', ''), r) + footer_();
    const fu = composeFollowUp_(r, 1, 0);
    const check = String(r[C['Email Check']] || '') || (emailRisk_(r).length ? 'not checked yet (risky: ' + emailRisk_(r).join(', ') + ')' : 'not checked yet (low risk)');
    const head = 'PREVIEW ONLY. Nothing was sent to ' + r[C['Email']] + '.\nEmail check: ' + check + '\nConcept page: ' + (r[C['Concept']] || 'studio link') + '\n\n=== EMAIL 1 (day 0) ===\nSubject: ' + subj + '\n\n';
    const mid = '\n\n=== EMAIL 2 (follow-up #1, same thread) ===\n\n';
    const opts = { name: 'DDD Engine (preview)', htmlBody: toHtml_(head + first + mid) + fu.html };
    if (fu.img) opts.inlineImages = { shot: fu.img };
    GmailApp.sendEmail(to, '[PREVIEW] ' + subj, toText_(head + first + mid) + fu.text, opts);
    sent++;
  });
  return 'previews sent: ' + sent;
}

function fill_(tpl, r) {
  const site = String(r[C['Website']] || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const company = cleanName_(r[C['Business']]) || 'your business';
  const first = String(r[C['Contact Name']] || '').trim().split(/\s+/)[0];
  const issues = String(r[C['Site Issues']] || '');
  const noSite = !site || /No website/i.test(issues);
  let opener;
  if (noSite) opener = 'I was looking for ' + company + ' online and couldn\'t find a website.';
  else if (/under-construction/i.test(issues)) opener = 'I went to ' + site + ' and it\'s still showing an under-construction page.';
  else if (/did not load/i.test(issues)) opener = 'I tried to pull up ' + site + ' and it didn\'t load for me.';
  else {
    const top = issues.split(/;\s*|\s\|\s/).filter(function (x) { return ENGINE_PHRASE.test(x); }).slice(0, 2);
    opener = top.length ? 'I was on ' + site + ' and noticed ' + top.join(', and ') + '.' : 'I was on ' + site + ' and had a few ideas to bring in more calls from it.';
  }
  const t = trade_(r);
  const curl = conceptUrl_(r, t);
  const concept = curl
    ? 'So you can see it instead of hearing about it, I put together a [homepage concept](' + curl + ') for ' + cleanName_(company) + '.'
    : 'If you want to see what a modern version could look like, you can [start a free design](https://dedevanddesign.com) for ' + cleanName_(company) + ' in a couple of minutes.';
  const google = '[Google\'s announcement](https://blog.google/security/https-by-defau/)';
  const https = /security warning|Not secure|no HTTPS|nohttps|HTTP only/i.test(issues);
  const shotNote = https
    ? 'Before they even get that far, Chrome now stops first-time visitors with a full-page warning: "This site doesn\'t support a secure connection." That started with Chrome 154 in October 2026 for any site without a security certificate (' + google + '). A certificate comes standard with every site I build.'
    : /phones/.test(issues) ? 'That\'s the phone view. It isn\'t built for small screens, and that\'s how a lot of people will find you.'
      : 'That\'s the first impression a new customer gets.';
  const issueNote = https
    ? 'Since Chrome 154 (October 2026), Chrome stops first-time visitors with a full-page warning, "This site doesn\'t support a secure connection," before it will open a site without a security certificate, and ' + site + ' doesn\'t have one yet (' + google + '). A certificate comes standard with every site I build.'
    : /phones/.test(issues) ? 'It isn\'t set up for phones yet, and that\'s how a lot of people will find you.'
      : 'Happy to show you what a refresh would look like side by side.';
  return String(tpl)
    .replace(/\{\{first_name\}\}/g, first && first.length > 1 ? cap_(first) : 'there')
    .replace(/\{\{topic\}\}/g, noSite ? cleanName_(company) + ' website' : site.replace(/^www\./, '').split('/')[0])
    .replace(/\{\{company\}\}/g, cleanName_(company)).replace(/\{\{opener\}\}/g, opener).replace(/\{\{site\}\}/g, site || cleanName_(company))
    .replace(/\{\{city\}\}/g, String(r[C['City']] || 'Delaware')).replace(/\{\{booking\}\}/g, setting_('BOOKING_URL', ''))
    .replace(/\{\{booking_link\}\}/g, '[15 minutes on my calendar](' + setting_('BOOKING_URL', 'https://dedevanddesign.com') + ')')
    .replace(/\{\{why\}\}/g, t.why).replace(/\{\{roi\}\}/g, t.roi).replace(/\{\{concept\}\}/g, concept)
    .replace(/\{\{concept_url\}\}/g, curl || 'https://dedevanddesign.com')
    .replace(/\{\{concept_close\}\}/g, curl ? 'The [homepage concept](' + curl + ') I put together for ' + cleanName_(company) + ' is still up if you want ' + (noSite ? 'another look.' : 'to compare.') : 'If you want to see a modern version for ' + company + ', you can [start a free design](https://dedevanddesign.com) in a couple of minutes.')
    .replace(/\{\{concept_leave\}\}/g, curl ? 'The [homepage concept](' + curl + ') for ' + company + ' stays up if you want it later.' : 'If a new site for ' + company + ' moves up the list later, just reply here.')
    .replace(/\{\{shot_note\}\}/g, shotNote).replace(/\{\{issue_note\}\}/g, issueNote)
    .replace(/\{\{signature\}\}/g, String(setting_('SIGNATURE', 'Mark')).replace(/\\n/g, '\n'));
}

/** Business name as a person would say it: no "(Plumbing, Heating...)", no Inc/LLC. */
function cleanName_(n) {
  return String(n || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim().replace(/\s*\([^)]*\)\s*/g, ' ').replace(/,?\s+(inc\.?|incorporated|llc|l\.l\.c\.?|co\.?|corp\.?|corporation|ltd\.?|pllc|p\.a\.?)$/i, '')
    .replace(/,?\s+(inc\.?|llc)$/i, '').replace(/[,.\s]+$/, '').replace(/\s{2,}/g, ' ').trim().slice(0, 60).replace(/^.*$/, function (x) { return titleCase_(x); });
}

/** The finished concept page (/c/<slug>) when one exists, else the DDD studio with a homepage started. */
function conceptUrl_(r, t) {
  if (r[C['Concept']]) return String(r[C['Concept']]);
  if (!t.ind) return '';
  return 'https://dedevanddesign.com/?for=' + encodeURIComponent(cleanName_(r[C['Business']])) + '&industry=' + t.ind + (t.sub ? '&sub=' + t.sub : '');
}

/** Trade profile: why a site matters, matching studio industry, and sourced cost math. */
function trade_(r) {
  const cat = String(r[C['Category']] || '').toLowerCase(), name = String(r[C['Business']] || '').toLowerCase();
  const city = String(r[C['City']] || '').trim();
  const where = city ? ' in ' + city : ' around here';
  const base = 'Sites start at $250';
  const T = [
    { theme: 'childcare', re: /child|daycare|day care|learning center|preschool|early learning/, why: 'For families comparing options' + where + ', the website is usually what decides who they call for a tour.', roi: base + '. With child care averaging about $13,184 a year per child (Child Care Aware of America, 2025), one new enrollment covers it many times over.' },
    { theme: 'education', re: /tutor|school|academy|education|training/, why: 'For families comparing options' + where + ', the website is usually what decides who they call.', roi: base + ', so one new student usually covers it.' },
    { theme: 'hvac', re: /hvac|heating|cooling|air condition/, ind: 'hvac', sub: 'residential', why: 'For a contractor, the website is where homeowners' + where + ' decide who gets the call.', roi: base + '. With the average HVAC repair around $350 (Angi, 2026), one extra service call covers it.' },
    { theme: 'plumbing', re: /plumb/, ind: 'hvac', why: 'For a contractor, the website is where homeowners' + where + ' decide who gets the call.', roi: base + '. With the average plumbing repair around $341 (Angi, 2026), one extra job covers it.' },
    { theme: 'roofing', re: /roof/, ind: 'construction', why: 'For a contractor, the website is where homeowners' + where + ' decide who gets the call for an estimate.', roi: base + '. With the average roof repair around $1,176 (Angi, 2026), one job covers it several times over.' },
    { theme: 'landscaping', re: /landscap|lawn|tree|hardscape|snow/, ind: 'landscaping', why: 'For a contractor, the website is where homeowners' + where + ' decide who gets the call for an estimate.', roi: base + '. Lawn mowing runs $50 to $250 a visit (Angi, 2026), so one new weekly client covers it in a season.' },
    { theme: 'restaurant', re: /restaurant|cafe|coffee|bakery|pizza|bar\b|pub|grill|diner|catering|food|deli|kitchen|brew|winery|ice cream/, ind: 'restaurant', why: 'For a place like yours, that\'s where people check the menu, hours and ordering before they decide where to eat' + where + '.', roi: base + ', so a handful of new regulars covers it.' },
    { theme: 'construction', re: /construct|contract|electric|fence|paving|excavat|pool|remodel|carpent|paint|masonry|concrete|gutter|siding|flooring|cabinet|cleaning|janitorial|pest|moving|handyman|locksmith|builder|renovat/, ind: 'construction', why: 'For a contractor, the website is where customers' + where + ' decide who gets the call for an estimate.', roi: base + ', and one new job covers it.' },
    { theme: 'barber', re: /barber/, ind: 'salon', sub: 'barber', why: 'For a shop like yours, most new clients want to see your work and book online before they walk in.', roi: base + ', so one new regular covers it.' },
    { theme: 'salon', re: /salon|spa\b|beauty|nail|massage|lash|brow|esthetic/, ind: 'salon', why: 'For a practice like yours, most new clients want to see your services and book online before they ever pick up the phone.', roi: base + ', so one new regular client covers it.' },
    { theme: 'martial', re: /martial|karate|taekwondo|jiu|judo/, ind: 'fitness', sub: 'martial', why: 'For a studio like yours, parents and new students check the schedule and pricing online before they ever visit.', roi: base + ', so one new member covers it.' },
    { theme: 'fitness', re: /fitness|gym|yoga|pilates|dance|crossfit|training studio/, ind: 'fitness', why: 'For a studio like yours, new members check classes and pricing online before they ever visit.', roi: base + ', so one new member covers it.' },
    { theme: 'medical', re: /dent|medical|health care|clinic|doctor|chiro|therap|physical|counsel|mental|wellness|vet|optom|eye|home care|nursing/, why: 'For a practice like yours, most new patients want to see your services and book online before they ever pick up the phone.', roi: base + ', so one new patient usually covers it.' },
    { theme: 'accounting', re: /account|cpa|tax|bookkeep/, ind: 'law', sub: 'accounting', why: 'For a professional firm, the website is the first credibility check a referral does before they call you.', roi: base + ', so one new client covers it.' },
    { theme: 'law', re: /law|legal|attorney|financ|insur|consult|engineer|architect|professional services/, ind: 'law', why: 'For a professional firm, the website is the first credibility check a referral does before they call you.', roi: base + ', so one new client covers it.' },
    { theme: 'realestate', re: /real estate|realt|propert|mortgage|broker/, ind: 'realestate', why: 'For an agency, the website is where buyers and sellers' + where + ' decide who to trust with the biggest purchase they\'ll make.', roi: base + ', and one closing covers it many times over.' },
    { theme: 'auto', re: /auto|tire|car repair|car |motor|mechanic|collision|detail/, ind: 'auto', why: 'For a shop like yours, people check reviews, services and hours online before they trust someone with their car.', roi: base + '. With the average car repair around $838 (Kelley Blue Book), one extra customer covers it.' },
    { theme: 'jewelry', re: /jewel/, ind: 'retail', sub: 'jewelry', why: 'For a shop like yours, it\'s where people check what you carry and when you\'re open before they make the trip.', roi: base + ', so one sale usually covers it.' },
    { theme: 'retail', re: /retail|shop|store|boutique|florist|gift|furniture|upholster|tailor|alteration|apparel|clothing/, ind: 'retail', why: 'For a shop like yours, it\'s where people check what you carry and when you\'re open before they make the trip.', roi: base + ', so a few new customers cover it.' },
    { theme: 'nonprofit', re: /nonprofit|church|ministr|foundation|charit|association|society|community/, why: 'For a nonprofit, the site is where donors and volunteers decide whether to give their time or money.', roi: base + ', and I keep nonprofit builds lean.' },
    { theme: 'b2b', re: /manufactur|wholesale|transport|trucking|logistic|industrial|supply|distribut/, why: 'For B2B buyers, a dated or missing site makes it harder to get on approved-vendor lists and win bids.', roi: base + ', so one new account covers it.' },
  ];
  const pick = function (txt) { for (let i = 0; i < T.length; i++) if (T[i].re.test(txt)) return T[i]; return null; };
  const hit = (T[0].re.test(name) ? pick(name) : null) || pick(cat) || pick(name + ' ' + cat);
  return hit || { theme: 'general', why: 'For a local business, the website is usually the first impression before anyone calls' + (city ? ', especially for people searching' + where : '') + '.', roi: base + ', so one new customer usually covers it.' };
}

function footer_() {
  return '\n\n--\nDelaware Dev & Design, ' + setting_('MAILING_ADDRESS', 'Wilmington, DE') + '\nNot interested? Reply "no thanks" and I won\'t email again.';
}

function logSend_(ss, r, subject, type, msgId) {
  ss.getSheetByName('Send Log').appendRow([new Date(), r[C['Business']], r[C['Email']], subject, 'engine', type, msgId]);
}

/* ============================== REPLIES / BOUNCES / OPT-OUTS ============================== */

function checkReplies_() {
  const ss = ss_();
  const sh = ss.getSheetByName('Leads');
  const data = sh.getDataRange().getValues();
  const me = Session.getEffectiveUser().getEmail().toLowerCase();
  const dirty = {};
  const alerts = [];
  const recent = {};
  GmailApp.search('newer_than:3d -from:me', 0, 300).forEach(function (t) { recent[t.getId()] = 1; });
  GmailApp.search('from:(mailer-daemon OR postmaster) newer_than:90d', 0, 300).forEach(function (t) { recent[t.getId()] = 1; });
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (['Contacted', 'Cold'].indexOf(r[C['Stage']]) < 0 || !r[C['Thread ID']] || !recent[String(r[C['Thread ID']])]) continue;
    let thread;
    try { thread = GmailApp.getThreadById(String(r[C['Thread ID']])); } catch (e) { continue; }
    if (!thread) continue;
    const msgs = thread.getMessages();
    const theirs = msgs.filter(function (m) { return m.getFrom().toLowerCase().indexOf(me) < 0; });
    if (!theirs.length) continue;
    const m = theirs[theirs.length - 1];
    const from = m.getFrom().toLowerCase(), subj = m.getSubject() || '', body = (m.getPlainBody() || '').slice(0, 1500);
    if (/mailer-daemon|postmaster|mail delivery/i.test(from) || /delivery status notification|undeliverable|returned mail|delivery has failed/i.test(subj)) {
      r[C['Stage']] = 'Bounced'; addDnc_(ss, r[C['Email']], 'bounced');
    } else if (/automatic reply|auto[- ]?reply|out of (the )?office|autoreply/i.test(subj + ' ' + body.slice(0, 200))) {
      if (String(r[C['Notes']]).indexOf('auto-reply') < 0) r[C['Notes']] = appendNote_(r[C['Notes']], 'auto-reply received ' + today_());
      else continue;
    } else if (/\b(no thanks|not interested|unsubscribe|remove me|take me off|stop emailing|do not (contact|email)|don'?t (contact|email))\b/i.test(body.split(/\n>|On .+wrote:/)[0])) {
      r[C['Stage']] = 'Do Not Contact'; addDnc_(ss, r[C['Email']], 'opted out');
    } else {
      r[C['Stage']] = 'Replied';
      alerts.push({ biz: r[C['Business']], from: m.getFrom(), snippet: body.split(/\nOn .+wrote:|\n>/)[0].slice(0, 600), link: 'https://mail.google.com/mail/u/' + encodeURIComponent(me) + '/#all/' + thread.getId() });
    }
    r[C['Next Touch']] = '';
    r[C['Updated']] = new Date();
    dirty[i] = true;
  }
  flush_(sh, data, dirty);
  if (alerts.length) {
    const html = '<div style="font-family:Arial,sans-serif;font-size:14px"><h2 style="margin:0 0 10px">' + alerts.length + ' prospect repl' + (alerts.length > 1 ? 'ies' : 'y') + '</h2>' +
      alerts.map(function (a) { return '<p><b>' + esc_(a.biz) + '</b> (' + esc_(a.from) + ')<br><span style="color:#374151">' + esc_(a.snippet).replace(/\n/g, '<br>') + '</span><br><a href="' + a.link + '">Open the thread and reply</a></p>'; }).join('') +
      '<p style="color:#6b7280">Follow-ups to these leads are stopped. Update their Stage in the Leads tab when you book a meeting or send a proposal.</p></div>';
    GmailApp.sendEmail(setting_('NOTIFY_EMAIL', me), 'Reply from ' + alerts[0].biz + (alerts.length > 1 ? ' + ' + (alerts.length - 1) + ' more' : ''), alerts.map(function (a) { return a.biz + ': ' + a.snippet; }).join('\n\n'), { htmlBody: html, name: 'DDD Engine' });
  }
  return alerts.length + ' replies';
}

/* ============================== NIGHTLY + DIGEST ============================== */

function nightly_() {
  const ss = ss_();
  const sh = ss.getSheetByName('Leads');
  const data = sh.getDataRange().getValues();
  const dirty = {};
  const weekAgo = addDays_(new Date(), -7);
  const clients = ss.getSheetByName('Clients');
  const clientIds = clients.getLastRow() > 1 ? clients.getRange(2, 12, clients.getLastRow() - 1, 1).getValues().map(function (x) { return String(x[0]); }) : [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (r[C['Stage']] === 'Contacted' && Number(r[C['Touches']]) >= 3 && toDate_(r[C['Last Touch']]) && toDate_(r[C['Last Touch']]) < weekAgo) {
      r[C['Stage']] = 'Cold'; r[C['Updated']] = new Date(); dirty[i] = true;
    }
    if ((r[C['Stage']] === 'Won' || r[C['Stage']] === 'Client') && clientIds.indexOf(String(r[C['Lead ID']])) < 0) {
      clients.appendRow([r[C['Business']], r[C['Contact Name']], r[C['Email']], r[C['Phone']], r[C['Website']], '', r[C['Deal Value']] || '', '', new Date(), '', 'Kickoff', r[C['Lead ID']], '']);
      clientIds.push(String(r[C['Lead ID']]));
    }
    if (!r[C['Lead ID']] && r[C['Business']]) { r[C['Lead ID']] = newId_(); r[C['Added']] = r[C['Added']] || new Date(); dirty[i] = true; }
  }
  flush_(sh, data, dirty);
  return 'ok';
}

function weeklyDigest_() {
  const ss = ss_();
  const data = ss.getSheetByName('Leads').getDataRange().getValues().slice(1);
  const log = ss.getSheetByName('Send Log').getDataRange().getValues().slice(1);
  const since = addDays_(new Date(), -7);
  const count = function (st) { return data.filter(function (r) { return r[C['Stage']] === st; }).length; };
  const added = data.filter(function (r) { return toDate_(r[C['Added']]) >= since; });
  const bySrc = {};
  added.forEach(function (r) { const k = String(r[C['Source']]).split(' ')[0]; bySrc[k] = (bySrc[k] || 0) + 1; });
  const firsts = log.filter(function (r) { return toDate_(r[0]) >= since && String(r[5]) === 'initial'; }).length;
  const follows = log.filter(function (r) { return toDate_(r[0]) >= since && String(r[5]) !== 'initial'; }).length;
  const replied = data.filter(function (r) { return r[C['Stage']] === 'Replied'; });
  const ready = data.filter(function (r) { return (r[C['Stage']] === 'New' || r[C['Stage']] === 'Queued') && isEmail_(r[C['Email']]) && Number(r[C['Site Score']]) >= Number(setting_('MIN_SCORE', 40)); }).length;
  const auto = String(setting_('AUTO_SEND', 'FALSE')).toUpperCase() === 'TRUE';
  const lines = [
    ['New leads found', added.length + ' (' + Object.keys(bySrc).map(function (k) { return k + ' ' + bySrc[k]; }).join(', ') + ')'],
    ['First emails sent', firsts], ['Follow-ups sent', follows],
    ['Waiting on you (Replied)', replied.length], ['Meetings', count('Meeting')], ['Proposals out', count('Proposal')], ['Won', count('Won') + count('Client')],
    ['Ready to email', ready], ['Auto-send', auto ? 'ON' : 'OFF (nothing is being sent)'],
  ];
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px"><h2 style="margin:0 0 10px">DE Dev & Design: weekly numbers</h2><table>' +
    lines.map(function (l) { return '<tr><td style="padding:3px 16px 3px 0;color:#6b7280">' + esc_(l[0]) + '</td><td><b>' + esc_(l[1]) + '</b></td></tr>'; }).join('') + '</table>' +
    (replied.length ? '<h3>Replies to answer</h3><ul>' + replied.map(function (r) { return '<li>' + esc_(r[C['Business']]) + ' (' + esc_(r[C['Email']]) + ')</li>'; }).join('') + '</ul>' : '') +
    '<p><a href="https://docs.google.com/spreadsheets/d/' + DDD.SHEET_ID + '/edit">Open the dashboard</a></p></div>';
  GmailApp.sendEmail(setting_('NOTIFY_EMAIL', Session.getEffectiveUser().getEmail()), 'DDD weekly: ' + firsts + ' sent, ' + replied.length + ' replies waiting', lines.map(function (l) { return l[0] + ': ' + l[1]; }).join('\n'), { htmlBody: html, name: 'DDD Engine' });
  return 'sent';
}

/* ============================== WEB APP OPS (called from Code.gs doPost) ============================== */

/** Inbound website lead -> Website Leads tab (Code.gs) + a Leads row so it lives in the pipeline. */
function engineInbound_(lead) {
  const ss = ss_();
  const sh = ss.getSheetByName('Leads');
  const email = String(lead.email || '').toLowerCase().trim();
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (email && String(data[i][C['Email']]).toLowerCase() === email) {
      data[i][C['Stage']] = 'Inbound';
      data[i][C['Hold']] = true;
      data[i][C['Notes']] = appendNote_(data[i][C['Notes']], 'Website form ' + today_() + ': ' + (lead.type || '') + (lead.shareUrl ? ' ' + lead.shareUrl : ''));
      data[i][C['Updated']] = new Date();
      sh.getRange(i + 1, 1, 1, LEAD_HEADERS.length).setValues([fit_(data[i])]);
      return 'updated';
    }
  }
  const row = blankRow_();
  row[C['Lead ID']] = lead.id || newId_();
  row[C['Business']] = lead.business || lead.name || '(website visitor)';
  row[C['Website']] = lead.website || '';
  row[C['Email']] = email;
  row[C['Contact Name']] = lead.name || '';
  row[C['Phone']] = lead.phone || '';
  row[C['Category']] = lead.industry || '';
  row[C['Source']] = 'Website';
  row[C['Stage']] = 'Inbound';
  row[C['Hold']] = true;
  row[C['Touches']] = 0;
  row[C['Notes']] = [lead.type, lead.tier ? 'tier ' + lead.tier : '', lead.note, lead.shareUrl].filter(Boolean).join(' | ');
  row[C['Added']] = new Date();
  row[C['Updated']] = new Date();
  sh.getRange(lastRow_(sh) + 1, 1, 1, LEAD_HEADERS.length).setValues([row]);
  return 'added';
}

/** Ops posted to the web app with the shared secret. */
function engineOp_(body) {
  if (body.op === 'import_sba' && Array.isArray(body.rows)) {
    const sh = ss_().getSheetByName('Import SBA');
    const rows = body.rows.filter(function (r) { return Array.isArray(r) && r.length >= 10; }).map(function (r) { const x = r.slice(0, 14); while (x.length < 14) x.push(''); return x; });
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, 14).setValues(rows);
    return { ok: true, appended: rows.length, total: sh.getLastRow() - 1 };
  }
  if (body.op === 'ping') return { ok: true, engine: true };
  if (body.op === 'concept_view') return conceptViewed_(body);
  return { ok: false, error: 'unknown op' };
}

/* ============================== EMAIL VERIFICATION ============================== */

/** Why an email is risky to send to blind. Empty list = low risk (found on their own site, same domain). */
function emailRisk_(r) {
  const email = String(r[C['Email']] || '').toLowerCase().trim();
  const dom = email.split('@')[1] || '';
  const host = hostOf_(r[C['Website']]);
  const out = [];
  if (/^(SBA|Legacy)/i.test(String(r[C['Source']]))) out.push('from a list, not their site');
  if (FREE_MAIL.test(email)) out.push('personal mailbox');
  if (!host || /No website/i.test(String(r[C['Site Issues']]))) out.push('no website to confirm it');
  else if (dom && host !== dom && host.slice(-dom.length - 1) !== '.' + dom && dom.slice(-host.length - 1) !== '.' + host) out.push('email domain differs from the website');
  return out;
}

/** May the sender email this lead now? Risky addresses wait for a verifier verdict (or Mark typing OK). */
function sendableEmail_(r) {
  const check = String(r[C['Email Check']] || '');
  if (/^(Invalid|Disposable)/i.test(check)) return false;
  if (/^(Valid|Webmail|Catch-all|OK|Approved)/i.test(check)) return true;
  if (String(setting_('HOLD_RISKY_UNVERIFIED', 'TRUE')).toUpperCase() !== 'TRUE') return true;
  return emailRisk_(r).length === 0;
}

/** Verifier adapters. Each returns { verdict: ok|risky|bad|unknown|retry|out, label }. Add a provider by adding an entry + its key. */
function providers_() {
  const props = PropertiesService.getScriptProperties();
  const get = function (url) { return UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true }); };
  const all = {
    hunter: {
      keyName: 'HUNTER_API_KEY',
      left: function () {
        const res = get('https://api.hunter.io/v2/account?api_key=' + encodeURIComponent(this.key));
        if (res.getResponseCode() !== 200) return null;
        const v = ((JSON.parse(res.getContentText()).data || {}).requests || {}).verifications || {};
        return typeof v.available === 'number' ? Math.max(0, v.available - (v.used || 0)) : null;
      },
      check: function (email) {
        const res = get('https://api.hunter.io/v2/email-verifier?email=' + encodeURIComponent(email) + '&api_key=' + encodeURIComponent(this.key));
        const code = res.getResponseCode();
        if (code === 202 || code === 222 || code >= 500) return { verdict: 'retry' };
        if (code === 429 || code === 402 || code === 403) return { verdict: 'out', label: 'HTTP ' + code };
        if (code !== 200) return { verdict: 'retry', label: 'HTTP ' + code };
        const d = JSON.parse(res.getContentText()).data || {};
        const map = { valid: ['ok', 'Valid'], invalid: ['bad', 'Invalid'], disposable: ['bad', 'Disposable'], accept_all: ['risky', 'Catch-all'],
          webmail: d.result === 'undeliverable' ? ['bad', 'Invalid'] : ['ok', 'Webmail'], unknown: ['unknown', 'Unknown'] };
        const m = map[d.status] || ['unknown', 'Unknown'];
        return { verdict: m[0], label: m[1] + (typeof d.score === 'number' ? ' ' + d.score : '') };
      },
    },
    zerobounce: {
      keyName: 'ZEROBOUNCE_API_KEY',
      left: function () {
        const res = get('https://api.zerobounce.net/v2/getcredits?api_key=' + encodeURIComponent(this.key));
        const n = res.getResponseCode() === 200 ? Number(JSON.parse(res.getContentText()).Credits) : NaN;
        return isNaN(n) ? null : Math.max(0, n);
      },
      check: function (email) {
        const res = get('https://api.zerobounce.net/v2/validate?api_key=' + encodeURIComponent(this.key) + '&email=' + encodeURIComponent(email) + '&ip_address=');
        if (res.getResponseCode() !== 200) return { verdict: 'retry', label: 'HTTP ' + res.getResponseCode() };
        const d = JSON.parse(res.getContentText());
        if (d.error && /credit/i.test(d.error)) return { verdict: 'out' };
        const map = { valid: ['ok', 'Valid'], invalid: ['bad', 'Invalid'], spamtrap: ['bad', 'Invalid'], abuse: ['bad', 'Invalid'], do_not_mail: ['bad', 'Invalid'],
          'catch-all': ['risky', 'Catch-all'], unknown: ['unknown', 'Unknown'] };
        const m = map[String(d.status || '').toLowerCase()] || ['unknown', 'Unknown'];
        return { verdict: m[0], label: m[1] };
      },
    },
    neverbounce: {
      keyName: 'NEVERBOUNCE_API_KEY',
      left: function () {
        const res = get('https://api.neverbounce.com/v4/account/info?key=' + encodeURIComponent(this.key));
        if (res.getResponseCode() !== 200) return null;
        const c = JSON.parse(res.getContentText()).credits_info || {};
        const n = Number(c.free_credits_remaining || 0) + Number(c.paid_credits_remaining || 0);
        return isNaN(n) ? null : n;
      },
      check: function (email) {
        const res = get('https://api.neverbounce.com/v4/single/check?key=' + encodeURIComponent(this.key) + '&email=' + encodeURIComponent(email));
        if (res.getResponseCode() !== 200) return { verdict: 'retry', label: 'HTTP ' + res.getResponseCode() };
        const d = JSON.parse(res.getContentText());
        if (d.status !== 'success') return { verdict: /credit|balance/i.test(String(d.message)) ? 'out' : 'retry' };
        const map = { valid: ['ok', 'Valid'], invalid: ['bad', 'Invalid'], disposable: ['bad', 'Disposable'], catchall: ['risky', 'Catch-all'], unknown: ['unknown', 'Unknown'] };
        const m = map[d.result] || ['unknown', 'Unknown'];
        return { verdict: m[0], label: m[1] };
      },
    },
  };
  return String(setting_('VERIFY_PROVIDERS', 'hunter')).split(',').map(function (x) { return x.trim().toLowerCase(); })
    .filter(function (n) { return all[n]; })
    .map(function (n) { const p = all[n]; p.name = n; p.key = props.getProperty(p.keyName) || ''; return p; });
}

/** Checks the emails the sender will use next. Risky ones first. Stops per provider when it runs out; resumes on later runs. */
function verifyEmails_() {
  const t0 = Date.now();
  const props = PropertiesService.getScriptProperties();
  const ready = providers_().filter(function (p) { return p.key && props.getProperty('VERIFY_OUT_' + p.name) !== today_(); });
  if (!ready.length) return 'no verifier available (no key, or all out of credits today)';
  const ss = ss_();
  const sh = ss.getSheetByName('Leads');
  const data = sh.getDataRange().getValues();
  const minScore = Number(setting_('MIN_SCORE', 40));
  const weekAgo = addDays_(new Date(), -7);
  const due = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (['New', 'Queued'].indexOf(r[C['Stage']]) < 0 || r[C['Hold']] === true || !isEmail_(r[C['Email']]) || Number(r[C['Site Score']]) < minScore) continue;
    const check = String(r[C['Email Check']] || '');
    const m = check.match(/(\d{4}-\d{2}-\d{2})$/);
    const retry = /^(Unknown|Retry)/i.test(check) && (!m || toDate_(m[1]) < weekAgo);
    if (check && !retry) continue;
    due.push({ i: i, risky: emailRisk_(r).length > 0, score: Number(r[C['Site Score']]) || 0 });
  }
  due.sort(function (a, b) { return (b.risky - a.risky) || (b.score - a.score); });
  let budget = Number(setting_('VERIFY_PER_RUN', 10)), done = 0, bad = 0;
  const left = {};
  ready.forEach(function (p) { try { left[p.name] = p.left(); } catch (e) { left[p.name] = null; } });
  const dirty = {};
  for (let k = 0; k < due.length && done < budget && Date.now() - t0 < DDD.TIME_BUDGET_MS; k++) {
    const r = data[due[k].i];
    const email = String(r[C['Email']]).toLowerCase().trim();
    let res = null, used = null;
    for (let j = 0; j < ready.length && !res; j++) {
      const p = ready[j];
      if (props.getProperty('VERIFY_OUT_' + p.name) === today_() || left[p.name] === 0) continue;
      let out;
      try { out = p.check(email); } catch (e) { log_('verify ' + p.name + ' error: ' + e); continue; }
      if (out.verdict === 'out') { props.setProperty('VERIFY_OUT_' + p.name, today_()); log_(p.name + ' out of credits'); continue; }
      if (out.verdict === 'retry') continue;
      res = out; used = p;
      if (typeof left[p.name] === 'number') left[p.name]--;
    }
    if (!res) {
      if (!ready.some(function (p) { return props.getProperty('VERIFY_OUT_' + p.name) !== today_() && left[p.name] !== 0; })) break;
      continue;
    }
    r[C['Email Check']] = res.label + ' (' + used.name + ') ' + today_();
    if (res.verdict === 'bad') {
      r[C['Stage']] = 'Bounced';
      r[C['Notes']] = appendNote_(r[C['Notes']], 'Email failed verification (' + used.name + ': ' + res.label + '); not sent');
      addDnc_(ss, email, 'Verifier: ' + res.label);
      bad++;
    }
    r[C['Updated']] = new Date();
    dirty[due[k].i] = true; done++;
  }
  flush_(sh, data, dirty);
  const waiting = due.filter(function (d) { return d.risky; }).length;
  return 'checked ' + done + ' (' + bad + ' bad); ' + Math.max(0, due.length - done) + ' still unchecked, ' + waiting + ' were risky; credits left: ' +
    ready.map(function (p) { return p.name + ' ' + (left[p.name] === null ? '?' : left[p.name]); }).join(', ');
}

/* ============================== CONCEPT PAGES ============================== */

/** Builds (or reuses) the finished homepage concept at dedevanddesign.com/c/<slug>. Writes the link into the Concept column. */
function conceptFor_(r) {
  if (r[C['Concept']]) return String(r[C['Concept']]);
  if (typeof SECRET === 'undefined') return '';
  const t = trade_(r);
  const site = String(r[C['Website']] || '');
  const payload = {
    secret: SECRET, leadId: String(r[C['Lead ID']] || ''), name: cleanName_(r[C['Business']]) || String(r[C['Business']] || ''),
    theme: t.theme || 'general', city: titleCase_(String(r[C['City']] || '')), state: String(r[C['State']] || ''), phone: String(r[C['Phone']] || ''),
    email: String(r[C['Email']] || ''), site: site && !/No website/i.test(String(r[C['Site Issues']])) ? normUrl_(site) : '',
    booking: setting_('BOOKING_URL', ''),
  };
  try {
    const res = UrlFetchApp.fetch('https://dedevanddesign.com/api/concept', { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true });
    const out = JSON.parse(res.getContentText() || '{}');
    if (res.getResponseCode() !== 200 || !out.ok) { log_('concept failed ' + payload.name + ' HTTP ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 150)); return ''; }
    r[C['Concept']] = out.url;
    const f = out.found || {};
    if (payload.site) log_('concept ' + payload.name + ': photos ' + f.photos + ', logo ' + f.logo + ', services ' + f.services + ', about ' + f.description);
    return out.url;
  } catch (e) { log_('concept error ' + payload.name + ': ' + e); return ''; }
}

/** First real visit to a concept page: note it on the lead and alert Mark. It's the warmest signal the engine gets. */
function conceptViewed_(body) {
  const ss = ss_();
  const sh = ss.getSheetByName('Leads');
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (String(r[C['Lead ID']]) !== String(body.leadId) && String(r[C['Concept']]).indexOf('/c/' + body.slug) < 0) continue;
    r[C['Notes']] = appendNote_(r[C['Notes']], 'Opened homepage concept ' + now_());
    r[C['Updated']] = new Date();
    sh.getRange(i + 1, 1, 1, LEAD_HEADERS.length).setValues([fit_(r)]);
    const replied = ['Replied', 'Meeting', 'Proposal', 'Won', 'Client'].indexOf(r[C['Stage']]) >= 0;
    GmailApp.sendEmail(setting_('NOTIFY_EMAIL', Session.getEffectiveUser().getEmail()),
      'Hot lead: ' + cleanName_(r[C['Business']]) + ' opened their homepage concept',
      cleanName_(r[C['Business']]) + (r[C['Contact Name']] ? ' (' + r[C['Contact Name']] + ')' : '') + ' just opened the concept page we built for them.\n\n' +
      'Concept: ' + r[C['Concept']] + '\nEmail: ' + r[C['Email']] + '\nPhone: ' + (r[C['Phone']] || 'n/a') + '\nStage: ' + r[C['Stage']] + ', touches sent: ' + (r[C['Touches']] || 0) + '\n\n' +
      (replied ? 'They are already talking to you.' : 'Good moment for a quick call or a personal reply in the same thread.'), { name: 'DDD Engine' });
    return { ok: true, matched: true };
  }
  return { ok: true, matched: false };
}

/* ============================== HELPERS ============================== */

/** Adds the newer Leads columns (Email Check, Concept) to an existing sheet. Cheap; runs before every engine job. */
function ensureLeadCols_(ss) {
  const sh = (ss || ss_()).getSheetByName('Leads');
  if (!sh) return;
  const need = LEAD_HEADERS.length;
  if (sh.getMaxColumns() < need) sh.insertColumnsAfter(sh.getMaxColumns(), need - sh.getMaxColumns());
  const hdr = sh.getRange(1, 1, 1, need).getValues()[0];
  if (hdr[need - 1] === LEAD_HEADERS[need - 1]) return;
  sh.getRange(1, 1, 1, need).setValues([LEAD_HEADERS]).setFontWeight('bold').setBackground('#111827').setFontColor('#f9fafb');
  const f = sh.getFilter();
  if (f) { f.remove(); sh.getRange(1, 1, sh.getMaxRows(), need).createFilter(); }
}
function fit_(row) { const r = row.slice(0, LEAD_HEADERS.length); while (r.length < LEAD_HEADERS.length) r.push(''); return r; }
function colLetter_(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }


function guard_(stampKey, fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) { log_('skipped: another engine run is active'); return; }
  try {
    ensureLeadCols_();
    const result = fn();
    if (stampKey) setSetting_(stampKey, now_() + ' (' + result + ')');
    log_(fn.name + ': ' + result);
  } catch (err) {
    log_('FAILED ' + fn.name + ': ' + (err && err.stack || err));
    if (stampKey) setSetting_(stampKey, now_() + ' FAILED: ' + String(err).slice(0, 200));
  } finally { lock.releaseLock(); }
}

function installTriggers_() {
  const handlers = ['runFinder', 'runSender', 'runReplyCheck', 'runNightly', 'runWeeklyDigest', 'runShots', 'runVerifier'];
  ScriptApp.getProjectTriggers().forEach(function (t) { if (handlers.indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('runFinder').timeBased().everyHours(2).create();
  ScriptApp.newTrigger('runSender').timeBased().everyDays(1).atHour(10).inTimezone(DDD.TZ).create();
  ScriptApp.newTrigger('runShots').timeBased().everyDays(1).atHour(8).inTimezone(DDD.TZ).create();
  ScriptApp.newTrigger('runVerifier').timeBased().everyDays(1).atHour(6).inTimezone(DDD.TZ).create();
  ScriptApp.newTrigger('runVerifier').timeBased().everyDays(1).atHour(9).inTimezone(DDD.TZ).create();
  ScriptApp.newTrigger('runReplyCheck').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('runNightly').timeBased().everyDays(1).atHour(22).inTimezone(DDD.TZ).create();
  ScriptApp.newTrigger('runWeeklyDigest').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).inTimezone(DDD.TZ).create();
}

let SETTINGS_CACHE = null;
function setting_(key, dflt) {
  if (!SETTINGS_CACHE) {
    SETTINGS_CACHE = {};
    const sh = ss_().getSheetByName('Settings');
    if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) { SETTINGS_CACHE[r[0]] = r[1]; });
  }
  const v = SETTINGS_CACHE[key];
  return v === undefined || v === null || v === '' ? dflt : v;
}
function setSetting_(key, value) {
  const sh = ss_().getSheetByName('Settings');
  if (!sh) return;
  const keys = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues().map(function (r) { return r[0]; });
  const i = keys.indexOf(key);
  if (i >= 0) sh.getRange(i + 2, 2).setValue(value); else sh.appendRow([key, value, '']);
  if (SETTINGS_CACHE) SETTINGS_CACHE[key] = value;
}

function dedupeIndex_(ss) {
  const idx = { domain: {}, email: {}, name: {} };
  const add = function (domain, email, name) { if (domain) idx.domain[domain] = 1; if (email) idx.email[email] = 1; if (name) idx.name[name] = 1; };
  const leads = ss.getSheetByName('Leads').getDataRange().getValues().slice(1);
  leads.forEach(function (r) { add(hostOf_(r[C['Website']]), String(r[C['Email']]).toLowerCase(), nameKey_(r[C['Business']])); });
  const seen = ss.getSheetByName('_Seen');
  if (seen && seen.getLastRow() > 1) seen.getRange(2, 1, seen.getLastRow() - 1, 1).getValues().forEach(function (r) { const k = String(r[0]); if (k.indexOf('@') > 0) idx.email[k] = 1; else if (k.indexOf('.') > 0) idx.domain[k] = 1; else idx.name[k] = 1; });
  const dnc = ss.getSheetByName('Do Not Contact');
  if (dnc && dnc.getLastRow() > 1) dnc.getRange(2, 1, dnc.getLastRow() - 1, 1).getValues().forEach(function (r) { const k = String(r[0]).toLowerCase().trim(); if (k.indexOf('@') > 0) idx.email[k] = 1; else if (k) idx.domain[k] = 1; });
  return idx;
}
function isDup_(idx, l) {
  const d = hostOf_(l.website), e = String(l.email || '').toLowerCase(), n = nameKey_(l.business);
  return (d && idx.domain[d]) || (e && idx.email[e]) || (e && idx.domain[e.split('@')[1]] && !FREE_MAIL.test(e)) || (n && idx.name[n]);
}
function remember_(idx, l) {
  const d = hostOf_(l.website), e = String(l.email || '').toLowerCase(), n = nameKey_(l.business);
  if (d) idx.domain[d] = 1; if (e) idx.email[e] = 1; if (n) idx.name[n] = 1;
}
function seen_(ss, l, reason) {
  const key = hostOf_(l.website) || String(l.email || '').toLowerCase() || nameKey_(l.business);
  if (key) ss.getSheetByName('_Seen').appendRow([key, reason, new Date()]);
}
function dncSet_(ss) {
  const s = {}; const sh = ss.getSheetByName('Do Not Contact');
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(function (r) { const k = String(r[0]).toLowerCase().trim(); if (k) s[k] = 1; });
  return s;
}
function addDnc_(ss, email, reason) { if (email) ss.getSheetByName('Do Not Contact').appendRow([String(email).toLowerCase(), reason, new Date()]); }

/** True if the email's domain can receive mail (free DNS check via Google). Fails open if DNS lookup errors. */
const MX_CACHE = {};
function hasMx_(email) {
  const d = String(email || '').split('@')[1];
  if (!d) return false;
  if (FREE_MAIL.test(email)) return true;
  if (MX_CACHE[d] !== undefined) return MX_CACHE[d];
  let ok = true;
  try {
    const r = UrlFetchApp.fetch('https://dns.google/resolve?type=MX&name=' + encodeURIComponent(d), { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) {
      const j = JSON.parse(r.getContentText());
      ok = j.Status === 0 && Array.isArray(j.Answer) && j.Answer.some(function (a) { return a.type === 15 && !/^0 \.$/.test(a.data); });
    }
  } catch (e) { ok = true; }
  MX_CACHE[d] = ok;
  return ok;
}

/** Bounces among first emails sent in the last 14 days. */
function bounceRate_(ss, data) {
  const since = addDays_(new Date(), -14);
  const log = ss.getSheetByName('Send Log').getDataRange().getValues().slice(1)
    .filter(function (r) { return String(r[5]) === 'initial' && toDate_(r[0]) && toDate_(r[0]) >= since; });
  const sentTo = {}; log.forEach(function (r) { sentTo[String(r[2]).toLowerCase()] = 1; });
  const bounced = data.slice(1).filter(function (r) { return r[C['Stage']] === 'Bounced' && sentTo[String(r[C['Email']]).toLowerCase()]; }).length;
  return { sent: log.length, bounced: bounced, rate: log.length ? bounced / log.length : 0 };
}

/** Last row with a value in column A (checkbox/format-only rows don't count). */
function lastRow_(sh) {
  const n = sh.getLastRow();
  if (n < 2) return n;
  const a = sh.getRange(1, 1, n, 1).getValues();
  for (let i = a.length - 1; i >= 0; i--) if (String(a[i][0]) !== '') return i + 1;
  return 1;
}

function flush_(sh, data, dirty) {
  Object.keys(dirty).forEach(function (k) { const i = Number(k); sh.getRange(i + 1, 1, 1, LEAD_HEADERS.length).setValues([fit_(data[i])]); });
}

function get_(url) {
  try {
    const t = Date.now();
    const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, validateHttpsCertificates: true, headers: { 'User-Agent': DDD.UA } });
    const html = r.getContentText().slice(0, 400000);
    return { code: r.getResponseCode(), html: html, ms: Date.now() - t };
  } catch (e) { return null; }
}
function fetchJson_(url) {
  try { const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { 'User-Agent': DDD.UA, Accept: 'application/json' } }); return r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : null; }
  catch (e) { log_('fetchJson ' + url + ' ' + e); return null; }
}

function normUrl_(u) { u = String(u || '').trim(); if (!u || /facebook\.com|instagram\.com|yelp\.com|linkedin\.com|google\.com/i.test(u)) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/+/, ''); return hostOf_(u) ? u : ''; }
function hostOf_(u) { const m = String(u || '').toLowerCase().match(/^(?:https?:\/\/)?([^\/\s:?#]+\.[a-z]{2,})/); return m ? m[1].replace(/^www\./, '') : ''; }
function absUrl_(href, base) { if (/^https?:\/\//i.test(href)) return href; if (/^(mailto|tel|javascript):/i.test(href)) return ''; if (href.indexOf('//') === 0) return 'https:' + href; return base.replace(/\/$/, '') + '/' + href.replace(/^\.?\//, ''); }
function nameKey_(n) { return String(n || '').toLowerCase().replace(/&/g, 'and').replace(/\b(llc|inc|corp|co|ltd|the|company|corporation|pllc|pa)\b/g, '').replace(/[^a-z0-9]/g, ''); }
function blankRow_() { const r = LEAD_HEADERS.map(function () { return ''; }); r[C['Hold']] = false; return r; }
function newId_() { return 'DDD-' + Utilities.formatDate(new Date(), DDD.TZ, 'yyMMdd') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); }
function followupDays_() { const d = String(setting_('FOLLOWUP_DAYS', '4,10')).split(',').map(Number).filter(function (x) { return x > 0; }); return d.length >= 2 ? d : [4, 10]; }
function addDays_(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function startOfDay_(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function toDate_(v) {
  if (v instanceof Date) return v;
  if (!v) return null;
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(v);
  return isNaN(d) ? null : d;
}
function now_() { return Utilities.formatDate(new Date(), DDD.TZ, 'yyyy-MM-dd HH:mm'); }
function today_() { return Utilities.formatDate(new Date(), DDD.TZ, 'yyyy-MM-dd'); }
function appendNote_(n, add) { return n ? String(n) + ' | ' + add : add; }
function unique_(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }
function cap_(s) { return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }
function titleCase_(s) { s = String(s || '').trim(); if (!s || /[a-z]/.test(s)) return s; return s.toLowerCase().replace(/\b([a-z])/g, function (m) { return m.toUpperCase(); }).replace(/\b(Llc|Inc|Pa|Dds|Md|Cpa|Usa|Hvac|Ii|Iii)\b/g, function (m) { return m.toUpperCase(); }); }
function log_(m) { console.log('[DDD] ' + m); }

function naics_(code) {
  const c = String(code || '').slice(0, 2);
  const m = { '11': 'Agriculture', '21': 'Mining', '22': 'Utilities', '23': 'Construction', '31': 'Manufacturing', '32': 'Manufacturing', '33': 'Manufacturing',
    '42': 'Wholesale', '44': 'Retail', '45': 'Retail', '48': 'Transportation', '49': 'Transportation', '51': 'Information', '52': 'Finance', '53': 'Real estate',
    '54': 'Professional services', '55': 'Management', '56': 'Admin & support services', '61': 'Education', '62': 'Health care', '71': 'Arts & recreation',
    '72': 'Food & lodging', '81': 'Other services', '92': 'Public administration' };
  return code ? (m[c] || 'Other') + ' (NAICS ' + code + ')' : '';
}
