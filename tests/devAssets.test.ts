import { describe, it, before, after } from 'node:test';
import * as assert from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { devAssetsEnabled, localAssetRoot, resolveDevAsset } from '../src/server/devAssets';

// Owner, 05/12/2026: /dev-assets serves the local sound library in dev only, and never a file outside
// <library>/_audio_web, whatever the URL says.

describe('dev-assets: only inside the sound folder', () => {
  let tmp = '';
  let root = '';
  before(() => {
    tmp = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'tc-dev-assets-')));
    root = path.join(tmp, 'library');
    const audio = path.join(root, '_audio_web');
    mkdirSync(path.join(audio, 'sfx'), { recursive: true });
    mkdirSync(path.join(audio, 'folder.mp3'));
    writeFileSync(path.join(audio, 'click.mp3'), 'abc');
    writeFileSync(path.join(audio, 'sfx', 'splash.MP3'), 'abcd');
    writeFileSync(path.join(audio, 'notes.txt'), 'x');
    writeFileSync(path.join(root, 'outside.mp3'), 'secret');
    writeFileSync(path.join(tmp, 'secret.mp3'), 'secret');
    symlinkSync(path.join(tmp, 'secret.mp3'), path.join(audio, 'escape.mp3'));
    symlinkSync(path.join(audio, 'click.mp3'), path.join(audio, 'alias.mp3'));
    symlinkSync(path.join(audio, 'notes.txt'), path.join(audio, 'renamed.mp3'));
  });
  after(() => rmSync(tmp, { recursive: true, force: true }));

  it('serves an .mp3 in the folder or a subfolder, with its type and size', () => {
    assert.deepStrictEqual(resolveDevAsset(root, ['audio', 'click.mp3']), { file: path.join(root, '_audio_web', 'click.mp3'), type: 'audio/mpeg', size: 3 });
    assert.strictEqual(resolveDevAsset(root, ['audio', 'sfx', 'splash.MP3'])?.size, 4);
    assert.strictEqual(resolveDevAsset(root, ['audio', 'alias.mp3'])?.file, path.join(root, '_audio_web', 'click.mp3'), 'a symlink staying inside is fine');
  });

  it('refuses paths that leave the folder', () => {
    for (const segs of [
      ['audio', '..', 'outside.mp3'],
      ['audio', '..', '..', 'secret.mp3'],
      ['audio', 'sfx', '..', '..', 'outside.mp3'],
      ['audio', path.join(tmp, 'secret.mp3')], // absolute segment
      ['audio', '../outside.mp3'], // a decoded %2F
      ['audio', 'escape.mp3'], // symlink pointing out
    ]) assert.strictEqual(resolveDevAsset(root, segs), null, segs.join('/'));
  });

  it('refuses other kinds, other extensions, folders, missing files and NUL bytes', () => {
    for (const segs of [
      [],
      ['audio'],
      ['models', 'click.mp3'],
      ['__proto__', 'click.mp3'],
      ['audio', 'notes.txt'],
      ['audio', 'renamed.mp3'], // .mp3 name pointing at a .txt
      ['audio', 'folder.mp3'],
      ['audio', 'missing.mp3'],
      ['audio', 'click.mp3\0.mp3'],
      ['audio', '', 'click.mp3'],
    ]) assert.strictEqual(resolveDevAsset(root, segs), null, JSON.stringify(segs));
    assert.strictEqual(resolveDevAsset(path.join(tmp, 'no-library'), ['audio', 'click.mp3']), null);
  });

  it('on in dev, off in production unless TC_SERVE_LOCAL_ASSETS=1', () => {
    assert.strictEqual(devAssetsEnabled({ NODE_ENV: 'development' }), true);
    assert.strictEqual(devAssetsEnabled({ NODE_ENV: 'production' }), false);
    assert.strictEqual(devAssetsEnabled({ NODE_ENV: 'production', TC_SERVE_LOCAL_ASSETS: '1' }), true);
    assert.strictEqual(devAssetsEnabled({ NODE_ENV: 'test' }), false);
  });

  it('the library folder: TC_3D_DIR with ~ for the home folder, or the default', () => {
    assert.strictEqual(localAssetRoot('~/lib'), path.join(os.homedir(), 'lib'));
    assert.strictEqual(localAssetRoot('/abs/lib/'), '/abs/lib');
    assert.strictEqual(localAssetRoot(''), path.join(os.homedir(), 'Documents/3D_tutorcraft/TutorCraft/01_assets_source'));
  });
});
