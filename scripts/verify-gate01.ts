import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {
  computeCatalogStats,
  createInitialContentRegistry,
  tryImportLessonPackage,
} from '../src/content/catalogStore';
import { validateLessonPackage } from '../src/content/validator';
import { buildYouTubeEmbedUrl, isYouTubeVideo } from '../src/domain/video';
import { verifyCaseExpectedDebts } from '../src/domain/debt';
import { evaluateLessonGovernance } from '../src/domain/statusGuard';

function main() {
  // 1. Verify catalog & schema match SHA-256 of extracted input blocks, and QLT-002 only changed approved videoId/url
  const inputTxt = fs.readFileSync(
    'public/assets/aistudio/AI_Studio_Build_Input_7c13dbb4.txt',
    'utf8'
  );
  const extractBlock = (blockName: string) => {
    const startMarker = `===== BEGIN FILE ${blockName} =====\n`;
    const endMarker = `\n===== END FILE ${blockName} =====`;
    const s = inputTxt.indexOf(startMarker);
    const e = inputTxt.indexOf(endMarker, s);
    assert(s !== -1 && e !== -1, `Missing block ${blockName}`);
    return inputTxt.slice(s + startMarker.length, e).trim() + '\n';
  };

  const checkSeedUnchanged = (blockName: string, filePath: string) => {
    const expected = extractBlock(blockName);
    const actual = fs.readFileSync(filePath, 'utf8');
    const expectedHash = crypto.createHash('sha256').update(expected, 'utf8').digest('hex');
    const actualHash = crypto.createHash('sha256').update(actual, 'utf8').digest('hex');
    assert.equal(actualHash, expectedHash, `Seed mismatch for ${filePath}`);
    console.log(`[PASS] Seed unchanged: ${filePath} (sha256=${actualHash.slice(0, 16)}...)`);
  };

  checkSeedUnchanged('course.catalog.json', 'data/course.catalog.json');
  checkSeedUnchanged('lesson.schema.json', 'data/lesson.schema.json');

  // Verify QLT-002/lesson.json matches original seed on EVERY field except user-approved videoId/url update (5gnUUE0-5KM)
  const originalQlt002 = JSON.parse(extractBlock('QLT-002/lesson.json'));
  const currentQlt002 = JSON.parse(fs.readFileSync('data/QLT-002/lesson.json', 'utf8'));
  const normalizedCurrent = JSON.parse(JSON.stringify(currentQlt002));
  normalizedCurrent.video.videoId = originalQlt002.video.videoId;
  normalizedCurrent.video.url = originalQlt002.video.url;
  assert.deepEqual(
    normalizedCurrent,
    originalQlt002,
    'QLT-002/lesson.json must not alter any field other than approved videoId/url'
  );
  console.log(
    '[PASS] Seed QLT-002/lesson.json intact (sources, hashes, sections, refs, cases, quiz, flashcards, statuses unchanged; only approved YouTube ID updated to 5gnUUE0-5KM)'
  );

  // 2. Verify initial registry & catalog counts 35/1/2/32
  const registry = createInitialContentRegistry();
  assert.equal(registry.catalogResult.valid, true, 'Catalog must be valid');
  assert(registry.catalog, 'Catalog loaded');
  const stats = computeCatalogStats(registry.catalog);
  assert.equal(stats.total, 35, 'Catalog total must be 35');
  assert.equal(stats.pilotPackage, 1, 'Pilot package count must be 1');
  assert.equal(stats.draftSourceOnly, 2, 'Draft source only count must be 2');
  assert.equal(stats.planned, 32, 'Planned count must be 32');
  assert.deepEqual(stats.modules, ['A', 'B', 'C', 'D', 'E', 'F'], 'Modules A-F in order');

  const qlt001 = registry.catalog.lessons.find((l) => l.id === 'QLT-001');
  const qlt002Entry = registry.catalog.lessons.find((l) => l.id === 'QLT-002');
  assert.equal(qlt001?.availability, 'planned', 'QLT-001 must be planned');
  assert.equal(qlt002Entry?.availability, 'pilot_package', 'QLT-002 must be pilot_package');
  console.log(
    '[PASS] Catalog verified: 35 total (1 pilot, 2 draft, 32 planned), modules A-F, QLT-002 openable while QLT-001 planned'
  );

  // 3. Verify QLT-002 lesson structure, hashes, refs, diagram, cases, YouTube embed
  const qlt002 = registry.lessons['QLT-002'];
  assert(qlt002, 'QLT-002 must be loaded');
  const valRes = registry.lessonValidationResults['QLT-002'];
  assert.equal(valRes.valid, true, 'QLT-002 validation must pass');
  assert.equal(qlt002.sections.length, 10, 'Must have 10 sections');
  assert.equal(qlt002.sources.length, 3, 'Must have 3 sources');
  assert.equal(valRes.summary?.verifiedSourceHashes, 3, 'All 3 source hashes must verify');
  assert.equal(qlt002.references.length, 12, 'Must have 12 references');
  assert.equal(qlt002.diagram?.steps.length, 3, 'Must have 3 diagram steps');
  assert.equal(qlt002.quiz.length, 5, 'Must have 5 quiz items');
  assert.equal(qlt002.flashcards.length, 3, 'Must have 3 flashcards');
  assert.equal(qlt002.cases.length, 2, 'Must have 2 cases');

  const caseM = verifyCaseExpectedDebts(qlt002.cases[0]);
  assert.equal(caseM.baseDebtVnd, 101_000_000);
  assert.equal(caseM.variantDebtVnd, 71_000_000);
  const caseN = verifyCaseExpectedDebts(qlt002.cases[1]);
  assert.equal(caseN.baseDebtVnd, 46_000_000);
  assert.equal(caseN.variantDebtVnd, 34_000_000);
  console.log(
    '[PASS] QLT-002 verified: 10 sections, 3 sources (SHA-256 ok), 12 refs, 3 diagram steps, debt 101/71 & 46/34M'
  );

  assert(isYouTubeVideo(qlt002.video), 'QLT-002 video must be YouTube');
  assert.equal(qlt002.video.videoId, '5gnUUE0-5KM');
  assert.equal(qlt002.video.url, 'https://www.youtube.com/watch?v=5gnUUE0-5KM');
  assert.equal(
    buildYouTubeEmbedUrl(qlt002.video.videoId),
    'https://www.youtube-nocookie.com/embed/5gnUUE0-5KM'
  );
  console.log(
    '[PASS] YouTube embed URL verified: https://www.youtube-nocookie.com/embed/5gnUUE0-5KM'
  );

  const gov = evaluateLessonGovernance(qlt002);
  assert.equal(gov.isInternalPilot, true);
  assert.equal(gov.isLegalExpertApproved, false);
  assert.equal(gov.isPublicationBlocked, true);
  assert.equal(qlt002.video.status, 'unreviewed');
  assert.equal(qlt002.video.transcriptStatus, 'missing');
  console.log(
    '[PASS] Governance guard verified: internal pilot, not expert approved, video unreviewed/missing transcript, publication blocked'
  );

  // 4. Negative validation tests (DAT04)
  const cloneBase = () => JSON.parse(JSON.stringify(qlt002));

  const tamperedHash = cloneBase();
  tamperedHash.sources[0].text += ' TAMPERED';
  assert.equal(validateLessonPackage(tamperedHash).valid, false, 'Tampered source hash must fail');

  const tamperedPaid = cloneBase();
  tamperedPaid.cases[0].rows[0].paidVnd = tamperedPaid.cases[0].rows[0].amountVnd + 1;
  assert.equal(validateLessonPackage(tamperedPaid).valid, false, 'paidVnd > amountVnd must fail');

  const tamperedDebt = cloneBase();
  tamperedDebt.cases[0].expectedDebtVnd = 999_000_000;
  assert.equal(validateLessonPackage(tamperedDebt).valid, false, 'Wrong expectedDebtVnd must fail');

  const tamperedRef = cloneBase();
  tamperedRef.sections[0].refs.push('non-existent-ref');
  assert.equal(validateLessonPackage(tamperedRef).valid, false, 'Broken ref must fail');

  const tamperedDup = cloneBase();
  tamperedDup.flashcards.push({ ...tamperedDup.flashcards[0] });
  assert.equal(validateLessonPackage(tamperedDup).valid, false, 'Duplicate ID must fail');

  const tamperedSections = cloneBase();
  tamperedSections.sections.pop();
  assert.equal(validateLessonPackage(tamperedSections).valid, false, '!= 10 sections must fail');

  const tamperedYtUrl = cloneBase();
  tamperedYtUrl.video.url = 'https://www.youtube.com/watch?v=AAAAAAAAAAA';
  assert.equal(validateLessonPackage(tamperedYtUrl).valid, false, 'Mismatched YouTube URL must fail');

  const rejectedImport = tryImportLessonPackage(registry, JSON.stringify(tamperedHash));
  assert.equal(rejectedImport.result.valid, false);
  assert.equal(rejectedImport.nextState.lessons['QLT-002'].title, qlt002.title);
  assert.equal(rejectedImport.nextState.lessons['QLT-002'].sources[0].text, qlt002.sources[0].text);
  console.log(
    '[PASS] Negative validator tests passed (hash, paid>amount, debt, ref, duplicate ID, section count, YT URL, no-overwrite)'
  );

  // 5. Generic renderer fixture test (DAT05)
  const validFixture = cloneBase();
  validFixture.id = 'QLT-FIXTURE-099';
  validFixture.title = 'Technical Fixture Lesson';
  const acceptedImport = tryImportLessonPackage(registry, JSON.stringify(validFixture));
  assert.equal(acceptedImport.result.valid, true, 'Valid fixture with new ID must pass');
  assert(acceptedImport.nextState.lessons['QLT-FIXTURE-099'], 'Fixture loaded generically');
  console.log('[PASS] Generic package import fixture test passed');

  console.log('\nALL GATE 01 REGRESSION CHECKS PASSED.');
}

main();
