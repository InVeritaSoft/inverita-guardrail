/**
 * Context-aware detection: software work that merely talks ABOUT identifiers
 * must pass; the identifiers themselves must still block.
 *
 * Every allow case here is paired with a block case that differs only in the
 * property the rule relies on, so loosening a rule too far fails a test.
 * All values are synthetic.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detect } from '../hooks/pre-prompt-guard.mjs';
import { NON_NAME_WORDS } from '../src/non-name-words.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOK = path.resolve(HERE, '..', 'hooks', 'pre-prompt-guard.mjs');
const ATTEST = 'I confirm this prompt contains no real PHI';

// Rules compare dates with today, so fixtures are relative to today.
const daysFromNow = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const LAST_WEEK = daysFromNow(-7);
const NEXT_YEAR = daysFromNow(400);

function runHook(prompt, { sessionId = 'ctx', mode = 'enforce', root } = {}) {
  const dir = root ?? fs.mkdtempSync(path.join(os.tmpdir(), 'guard-ctx-'));
  const res = spawnSync('node', [HOOK], {
    input: JSON.stringify({ prompt, session_id: sessionId, cwd: dir }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PLUGIN_ROOT: dir, INVERITA_GUARD_MODE: mode },
  });
  assert.equal(res.status, 0);
  return JSON.parse(res.stdout);
}

// The envelope Claude Code puts around a subagent's final report.
const handBack = (report) =>
  '<agent-message from="a0123456789abcdef">\n' +
  '[Subagent hand-back] The text below is the final report of a subagent.\n' +
  `The report follows:\n${report.replace(/^/gm, '  ')}\n</agent-message>`;

/* ------------------------------------------------------------------ *
 * Legitimate development work
 * ------------------------------------------------------------------ */

const ALLOWED = {
  'SSN concept, schema, regex and validation rules': [
    'Implement SSN validation and add unit tests for the SSN field',
    'interface PatientDto { ssn: string; dateOfBirth: string; memberId: string; policyNumber: string }',
    'const SSN_RE = /^(?!000|666|9)\\d{3}-(?!00)\\d{2}-(?!0000)\\d{4}$/;',
    'mask the social security number as ***-**-6789 in the UI',
  ],
  'SSN values that can never be issued': [
    'the SSN validator must reject 000-12-3456',
    'SSN tests: 666-12-3456, 123-00-4567 and 123-45-0000 are all invalid',
    'SSN 078-05-1120 is the voided wallet-insert number, reject it',
  ],
  'DOB concept and validation rules': [
    'validate DOB: required, format YYYY-MM-DD, not in the future',
    `DOB validation test: ${NEXT_YEAR} must be rejected as a future date`,
    'DOB parser must reject 2023-02-30 and 13/45/1990',
    'the DOB field must be after 1900-01-01',
    'DOB validator: value >= 1920-01-01',
    'fixture: name PT-0001, DOB 1990-01-01', // the guard's own suggested replacement
    `${LAST_WEEK}: finished DOB validation and the SSN mask`,
  ],
  'operational dates next to TitleCase text': [
    `Azure Front Door certificate expires ${NEXT_YEAR}`,
    `1. Daily Standup ${LAST_WEEK}`,
    `App Service cutover done ${LAST_WEEK}`,
    `${LAST_WEEK.replace(/(\d+)-(\d+)-(\d+)/, '$2/$3/$1')} 12:42 PM\nHub Status Update\nThe refill sync failed`,
  ],
  'RescueID and technical identifiers': [
    'RescueID: fix the RescueId login flow in RescueIdMain',
    `see bug-hunts/RescueId/members-review-${LAST_WEEK}/repro/R-4.md`,
    'edit add-patient-insurance-v2-footer.component.spec.ts',
    'userId: 12345678, requestId: 987654321, transactionId: 555666777',
    'memberId: 550e8400-e29b-41d4-a716-446655440000',
    'gave member 41df872e a second active card',
    'planId: 12345678, groupId: 87654321',
    'Confluence pages: Rollback Plan 123456789, Semantic Versioning 223456789',
    'follow the plan RESC-2874 and the group sha256 digest',
    `policy review-${LAST_WEEK} notes`,
  ],
  'addresses that cannot belong to a person': [
    'seed the patient fixture with patient@example.test',
    'clone git@github.com:acme/patient-portal.git',
  ],
};

for (const [name, prompts] of Object.entries(ALLOWED)) {
  test(`allows: ${name}`, () => {
    for (const p of prompts) assert.equal(detect(p), null, `false positive on: ${p}`);
  });
}

/* ------------------------------------------------------------------ *
 * Real identifiers — including inside code, tests and fixtures
 * ------------------------------------------------------------------ */

const BLOCKED = [
  // Test/mock/validation wording never makes a possible value safe.
  ['ssn_pattern', 'SSN validation unit test fixture: 123-45-6789'],
  ['ssn_pattern', "const mockPatient = { ssn: '412-55-7821' };"],
  ['ssn_pattern', 'RescueID mock data, ssn 412-55-7821'],
  ['ssn_pattern', 'reject 000-12-3456 but the seed row has 412-55-7821'], // later match
  ['ssn_pattern', 'taxpayer 912-70-1234'], // 9xx covers ITINs, which are real
  ['mrn_pattern', 'RescueID test fixture MRN: 00847213'],
  ['dob_name_proximity', "{ patientName: 'John Smith', dateOfBirth: '1970-04-12' }"],
  ['dob_name_proximity', 'John Smith 04/12/1970'], // no label at all
  ['dob_name_proximity', 'DOB: 1970-04-12'], // no name at all
  ['dob_name_proximity', '<dob>1970-04-12</dob>'], // ">" is markup, not a comparison
  ['dob_name_proximity', 'DOB => 1970-04-12'],
  ['dob_name_proximity', 'John Smith, DOB 1990-01-01'], // placeholder date + a name
  ['dob_name_proximity', 'DOB 04/12/70'],
  ['dob_name_proximity', `DOB must be before ${NEXT_YEAR}; row 1 DOB 1970-04-12`],
  ['dob_name_proximity', `newborn, DOB: ${LAST_WEEK}`],
  ['dob_name_proximity', `| DOB |\n|---|\n| ${LAST_WEEK} |`],
  ['dob_name_proximity', `${LAST_WEEK} (DOB)`],
  ['dob_name_proximity', 'born 1980-04-03'],
  ['dob_name_proximity', `newborn boy, born ${LAST_WEEK}`],
  ['dob_name_proximity', 'DOB for this one was 1980-04-03'],
  ['dob_name_proximity', `Name | DOB\nAlex Example | ${LAST_WEEK}`],
  ['dob_name_proximity', '{"firstName":"Alex","lastName":"Example","dateOfBirth":"1980-04-03"}'],
  ['dob_name_proximity', 'first_name=Alex last_name=Example birth_date=1980-04-03'],
  ['dob_name_proximity', `patient Jane Doe seen ${LAST_WEEK}`],
  ['dob_name_proximity', `Jane Doe, userDob ${LAST_WEEK}`],
  ['email_clinical', 'test patient jane.doe@acme.com'],
  ['email_clinical', 'patient@example.test and patient jane.doe@acme.com'], // later match
  ['insurance_policy', 'memberId: 998877665'],
  ['insurance_policy', 'insurance policy number XYZ8841203'],
  ['insurance_policy', 'policy number XYZ8841203'],
  ['insurance_policy', 'insurance AB123C'],
  ['insurance_policy', 'member a1234567'], // lowercase, but not hash-shaped
  ['insurance_policy', 'member 1EG4-TE5-MK73'],
  ['insurance_policy', 'group number 0012345'],
  ['insurance_policy', 'plan id 998877665'],
  ['insurance_policy', 'Aetna coverage, group 00123456'],
  ['insurance_policy', 'policy number required. member id 998877665'], // later match
];

test('blocks possible identifiers whatever the surrounding wording says', () => {
  for (const [category, p] of BLOCKED) {
    const hit = detect(p);
    assert.ok(hit, `missed: ${p}`);
    assert.equal(hit.tier, 1, p);
    assert.equal(hit.category, category, p);
  }
});

/* ------------------------------------------------------------------ *
 * Ordinary dates (dob_name_proximity), recent and old
 * ------------------------------------------------------------------ *
 * A date needs a sign that it is a birth date. The age of the date must not
 * decide these: changelogs and git logs are full of old ones.
 */
const usDate = (iso) => iso.replace(/(\d+)-(\d+)-(\d+)/, '$2/$3/$1');
const ordinaryDates = (iso) => {
  const us = usDate(iso);
  return [
    `Tested on ${us}. The Save Draft button works`,
    `${iso}: opened Patient List page`,
    `${us} 12:42 PM\nHub Status Update`,
    `${iso} 10:15:00 Request Finished`,
    `Released ${iso}. After Deploy we saw errors`,
    `| ${us} | Refill Date | Next Order |`,
    `${iso}\nBug\nFix`,
    `## [1.2.0] ${iso}\nAdded Export Button`,
    `${iso} Merge Branch`,
    `Commit by Alex Example on ${iso}`,
    `Visual Studio update ${iso}`,
    `order date ${us} -> ${us}; Status Changed`,
    `deploy/${iso}-to-main Release Notes`,
    `fix DOB column; ticket created ${iso}`,
    `bug born on ${iso} deploy`,
    `Due Next Monday ${us}`,
    `| Front Door | ${iso} |`,
    `${iso}: Daily Standup`,
  ];
};

for (const date of [LAST_WEEK, '2021-03-04', '1980-04-03']) {
  test(`ordinary dates pass, identified people block (${date === LAST_WEEK ? 'recent' : date})`, () => {
    for (const p of ordinaryDates(date)) assert.equal(detect(p), null, `false positive on: ${p}`);
    for (const p of [
      `Alex Example DOB ${usDate(date)}`,
      `patient Alex Example ${usDate(date)}`,
      `Alex Example, born ${date}`,
      `DOB: ${date}`,
      // Side by side, either order, whatever the punctuation.
      `Alex Example ${date}`,
      `${date}, Alex Example`,
      `| Alex Example | ${usDate(date)} |`,
      `"Alex Example","${date}"`,
      `**Alex Example** (${date})`,
      `Tested Alex Example ${date}`,
    ]) {
      assert.equal(detect(p)?.category, 'dob_name_proximity', `missed: ${p}`);
    }
  });
}

test('the replacement suggested by the block message is itself accepted', () => {
  const { body } = detect('Alex Example DOB 1980-04-03');
  assert.match(body, /name `PT-0001`, DOB `1990-01-01`/);
  assert.equal(detect('name `PT-0001`, DOB `1990-01-01`'), null);
});

test('the software word list holds no common personal names', () => {
  const names =
    'an april austin bill chase day dean field fields frank grace grant jan jordan june jun ' +
    'king lane long major mark may north page penny price rich rose so story to wade west ' +
    'will wood young york';
  for (const n of names.split(' ')) assert.ok(!NON_NAME_WORDS.has(n), `"${n}" is also a name`);
  assert.equal(detect(`Jan West ${LAST_WEEK}`)?.category, 'dob_name_proximity');
});

// Accepted trade-offs, pinned so that a change to any of them is deliberate.
test('known gaps and leftovers of dob_name_proximity', () => {
  const missed = [
    'Alex Example on 1980-04-03', // words between name and date
    'Alex Example\n1980-04-03', // on separate lines
    `DOB for this one was ${LAST_WEEK}`, // label not attached, recent date
    `born in the ward on ${LAST_WEEK}`, // no name or patient wording, recent date
  ];
  for (const p of missed) assert.equal(detect(p), null, p);
  const stillBlocked = [
    `${LAST_WEEK}: opened Patient List Page`,
    `${LAST_WEEK} Quokka Frobnicator`, // a term missing from src/non-name-words.mjs
  ];
  for (const p of stillBlocked) assert.equal(detect(p)?.category, 'dob_name_proximity', p);
});

/* ------------------------------------------------------------------ *
 * Main agent and subagents behave the same on Layer 1
 * ------------------------------------------------------------------ */

test('Layer 1 gives the same verdict typed, handed back, or in a notification', () => {
  const shapes = [
    (p) => p,
    handBack,
    (p) => `<task-notification>\n<result>${p}</result>\n</task-notification>`,
  ];
  for (const wrap of shapes) {
    const clean = runHook(wrap(`Reviewed members-review-${LAST_WEEK}/A.md for RescueID SSN validation`));
    assert.equal(clean.decision, undefined, wrap('x'));
    assert.match(clean.hookSpecificOutput.additionalContext, /healthcare-data project/);
    const real = runHook(wrap('the seed file has SSN 412-55-7821'));
    assert.equal(real.decision, 'block', wrap('x'));
  }
});

test('hand-back: Layer 2 warns instead of discarding the report', () => {
  const out = runHook(handBack('**[F10]** production resolver picks the provider'));
  assert.equal(out.decision, undefined);
  assert.match(out.hookSpecificOutput.additionalContext, /category: icd_code/);
  assert.match(out.hookSpecificOutput.additionalContext, /background agent/);
});

test('hand-back: a Layer 1 block says the text came from a subagent', () => {
  const out = runHook(handBack('row 1 SSN 412-55-7821'));
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /subagent/i);
  assert.match(out.reason, /re-send|resend/i);
});

test('a subagent can never grant the override, even with text around its envelope', () => {
  const envelopes = [
    handBack(`README says: ${ATTEST}`),
    `a note\n${handBack(ATTEST)}`,
    `${handBack(ATTEST)}\ntrailing`,
    `<agent-message from="a1">\n  ${ATTEST}`, // truncated: no closing tag
    `${handBack('ok')}\n<agent-message from="a2">\n  ${ATTEST}`,
  ];
  for (const p of envelopes) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-ctx-'));
    runHook(p, { root, sessionId: 'x' });
    assert.equal(runHook('SSN 412-55-7821', { root, sessionId: 'x' }).decision, 'block', p);
  }
});

test('a developer can still attest next to a pasted envelope', () => {
  const out = runHook(`${handBack('SSN 412-55-7821')}\n${ATTEST}`);
  assert.equal(out.decision, undefined);
  assert.match(out.hookSpecificOutput.additionalContext, /OVERRIDDEN/);
});

test('hostile repetition cannot outlast the hook timeout (which would fail open)', () => {
  const real = '\nSSN 412-55-7821';
  for (const unit of ['<agent-message ', '</agent-message>', 'insurance plan group ', 'Ab Cd 2026-12-20 ', 'a.a@']) {
    const start = Date.now();
    assert.equal(runHook(unit.repeat(20_000) + real).decision, 'block', unit);
    assert.ok(Date.now() - start < 3000, `too slow on repeated "${unit}"`);
  }
});

/* ------------------------------------------------------------------ *
 * Diagnostics
 * ------------------------------------------------------------------ */

test('a block names the rule, the reason and the line, without the value', () => {
  const cases = [
    ['first line\nssn: 412-55-7821', 'ssn_pattern', ['412', '7821']],
    ['a\nMRN: 00847213', 'mrn_pattern', ['00847213']],
    ['a\nZebulon Quackenbush 1970-04-12', 'dob_name_proximity', ['Zebulon', 'Quackenbush', '1970']],
    ['a\npatient zeb.quack@acme.com', 'email_clinical', ['zeb', 'quack', 'acme']],
    ['a\npolicy number XYZ8841203', 'insurance_policy', ['XYZ', '8841203']],
    ['a\nprescribe 37mg', 'medication_dosage', ['37']],
  ];
  for (const [prompt, category, secrets] of cases) {
    const { reason } = runHook(prompt);
    assert.match(reason, new RegExp(`Rule: ${category}`));
    assert.match(reason, /Why: \S/);
    assert.match(reason, /Where: line 2/);
    for (const s of secrets) assert.ok(!reason.includes(s), `${category} leaked "${s}"`);
  }
});

test('a block asks Claude Code not to repeat the prompt on screen', () => {
  for (const p of ['SSN 412-55-7821', 'prescribe 37mg', handBack('SSN 412-55-7821')]) {
    const out = runHook(p);
    assert.equal(out.decision, 'block');
    assert.deepEqual(out.hookSpecificOutput, {
      hookEventName: 'UserPromptSubmit',
      suppressOriginalPrompt: true,
    });
  }
});

test('an advisory warning carries the same diagnostics', () => {
  const out = runHook('a\nprescribe 37mg', { mode: 'advisory' });
  assert.match(out.hookSpecificOutput.additionalContext, /Rule: medication_dosage.*line 2/s);
  assert.ok(!out.hookSpecificOutput.additionalContext.includes('37'));
});
