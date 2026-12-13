/**
 * End-to-end test for the Word Cloud XBlock on a real Open edX stack (e.g. tutor dev).
 *
 * Covers what lower test layers can't: adding the block in Studio, editing it
 * through the Studio editor, publishing, and a learner using it in the LMS.
 */
import { expect, test } from '../fixtures';
import { LearnerUnitPage } from '../pages/lms';
import { StudioUnitPage } from '../pages/studio';
import { WordCloud } from '../pages/wordCloud';

test('author creates a Word Cloud and a learner submits words', async ({ staffPage, learnerPage, studioApi, s }) => {
  // Unique names, so every run gets a fresh block with no earlier submissions.
  const runId = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  const unitKey = await studioApi.createUnit(`Word Cloud unit ${runId}`);
  const displayName = `Word Cloud e2e ${runId}`;
  const instructions = 'Name three fruits';

  // Author: add the block, configure it, check the preview, publish.
  const studio = await new StudioUnitPage(staffPage, s).goto(unitKey);
  const blockKey = await studio.addAdvancedComponent('Word cloud');
  expect(blockKey).toContain('type@word_cloud');

  const editor = await studio.edit(blockKey);
  await editor.fill('Display Name', displayName);
  await editor.fill('Inputs', '3');
  await editor.fill('Instructions', instructions);
  await editor.save();
  await expect(studio.preview.getByRole('heading', { name: displayName })).toBeVisible();
  await expect(new WordCloud(staffPage, studio.preview).inputs).toHaveCount(3);
  await studio.publish();

  // Learner: sees the configured block and submits words.
  const unit = await new LearnerUnitPage(learnerPage, s).goto(unitKey);
  await expect(unit.content.getByRole('heading', { name: displayName })).toBeVisible();
  await expect(unit.content.getByRole('group', { name: instructions })).toBeVisible();
  let cloud = new WordCloud(learnerPage, unit.content);
  await expect(cloud.inputs).toHaveCount(3);

  await cloud.submit(['apple', '  Banana ', 'apple']);

  // Words are trimmed and lowercased; duplicates are counted.
  await expect(cloud.inputs).toHaveCount(0);
  await expect(cloud.total).toHaveText('3 words submitted in total.');
  await expect(cloud.yourWords).toHaveText(['apple 67%', 'banana 33%']);
  // d3-cloud places words randomly and may drop one that doesn't fit; the top word is always drawn.
  await expect(cloud.cloudWords.filter({ hasText: 'apple' })).toHaveCount(1);

  // The submission is saved: after a reload the learner sees the results, not the inputs.
  await learnerPage.reload();
  cloud = new WordCloud(learnerPage, unit.content);
  await expect(cloud.yourWords).toHaveText(['apple 67%', 'banana 33%']);
  await expect(cloud.inputs).toHaveCount(0);
});
