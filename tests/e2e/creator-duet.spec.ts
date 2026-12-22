import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, test } from 'playwright/test';

test('phone file chooser imports a MOV, guards duet framing, and exports source audio', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Focused mobile-browser test.');
  // Compose two mirrored instances of the checked-in authorized demo; no private video.
  const source = info.outputPath('duet.mov');
  mkdirSync(dirname(source), { recursive: true });
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-ss',
    '10',
    '-i',
    'fixtures/media/authorized-real-v1/source-a-web.mp4',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:sample_rate=48000',
    '-filter_complex',
    '[0:v]scale=640:360,crop=330:360:150:0,split[a][b];[b]hflip[c];[a][c]hstack[v]',
    '-map',
    '[v]',
    '-map',
    '1:a',
    '-c:a',
    'aac',
    '-t',
    '2',
    '-r',
    '30',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    source,
  ]);
  const nonReadRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET') nonReadRequests.push(request.url());
  });
  await page.goto('/creator.html');
  const chooser = page.waitForEvent('filechooser');
  await page.getByLabel('Choose video from Photos or Files', { exact: true }).click();
  await (await chooser).setFiles(source);
  await expect(page.getByLabel('Scrub source timeline')).toBeVisible();
  const panel = page.getByRole('region', { name: 'Smart Reframe controls' });
  if (!(await panel.isVisible()))
    await page.getByRole('button', { name: 'Tracking', exact: true }).click();
  await panel.getByRole('button', { name: 'Find dancers in this frame' }).click();
  const first = page.getByRole('button', { name: 'Select dancer 1 on video', exact: true });
  const second = page.getByRole('button', { name: 'Select dancer 2 on video', exact: true });
  await expect(second).toBeVisible({ timeout: 45_000 });
  await first.click();
  await second.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await panel.getByRole('button', { name: 'Track 2 dancers' }).click();
  await expect(panel.getByRole('button', { name: /Person 1/u })).toHaveAttribute(
    'aria-pressed',
    'true',
    { timeout: 45000 },
  );
  await expect(panel.getByRole('button', { name: /Person 2/u })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await panel.getByRole('button', { name: 'Generate crop path' }).click();
  await expect(panel.getByRole('alert')).toContainText('cut off a dancer');
  await expect(panel.getByRole('button', { name: 'Approve crop for local export' })).toBeDisabled();
  await panel.getByLabel('Preview crop aspect ratio').click();
  await page.getByRole('option', { name: '16:9' }).click();
  await expect(panel.getByLabel('Preview crop aspect ratio')).toHaveText('16:9');
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeDisabled();
  await panel.getByRole('button', { name: 'Approve crop for local export' }).click();
  await panel.getByRole('button', { name: 'Studio Lift', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeDisabled();
  await panel.getByRole('button', { name: 'Approve crop for local export' }).click();
  const exported = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const rendered = info.outputPath('duet-rendered.mp4');
  await (await exported).saveAs(rendered);
  await expect(page.getByLabel('Rendered dance video')).toBeVisible();
  const probe = JSON.parse(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'stream=codec_name,codec_type,width,height,start_time,duration,nb_frames',
        '-of',
        'json',
        rendered,
      ],
      { encoding: 'utf8' },
    ),
  );
  expect(probe.streams).toEqual([
    expect.objectContaining({
      codec_type: 'video',
      codec_name: 'h264',
      width: 1280,
      height: 720,
      nb_frames: '60',
      start_time: '0.000000',
      duration: '2.000000',
    }),
    expect.objectContaining({
      codec_type: 'audio',
      codec_name: 'aac',
      start_time: '0.000000',
      duration: '2.000000',
    }),
  ]);
  const pcm = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    rendered,
    '-vn',
    '-ac',
    '1',
    '-ar',
    '48000',
    '-f',
    's16le',
    '-',
  ]);
  let squared = 0;
  for (let i = 0; i < pcm.length; i += 2) squared += (pcm.readInt16LE(i) / 32768) ** 2;
  expect(Math.sqrt(squared / (pcm.length / 2))).toBeGreaterThan(0.02);
  const receiptDownload = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'Download export receipt' }).click();
  const receiptPath = info.outputPath('receipt.json');
  await (await receiptDownload).saveAs(receiptPath);
  const receipt = JSON.parse(readFileSync(receiptPath, 'utf8'));
  expect(receipt.output.digest).toBe(
    `sha256:${createHash('sha256').update(readFileSync(rendered)).digest('hex')}`,
  );
  expect(receipt.selectedTracks).toHaveLength(2);
  expect(receipt.approval.look).toBe('studioLift');
  expect(receipt.manifest.danceLook).toBe('studioLift');
  expect(nonReadRequests).toEqual([]);
});
