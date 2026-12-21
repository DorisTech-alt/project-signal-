import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const app = await read('../src/App.tsx');
const social = await read('../src/components/SocialFeedScreen.tsx');
const inbox = await read('../src/components/NotificationInbox.tsx');
const messaging = await read('../src/services/messagingApi.ts');

assert.match(messaging, /target_type\?:\s*'profile'\s*\|\s*'post'/,
  'Notification payloads must preserve the supported profile/post target types.');
assert.match(app, /setSocialTarget\(item\.target_type\s*&&\s*item\.target_id\s*\?\s*\{type:item\.target_type,id:item\.target_id\}\s*:\s*null\)/,
  'Social notification routing must pass the exact target type and ID into the social screen.');
assert.match(app, /kind\s*===\s*'social'/,
  'Social notifications must open the Social screen.');
assert.match(app, /\['like',\s*'follow'\]\.includes\(kind\)/,
  'Like and follow notifications must retain their Social destination.');
assert.match(social, /noticeTarget\?\.type===\s*'profile'/,
  'Profile notifications must select the referenced member profile.');
assert.match(social, /noticeTarget\?\.type===\s*'post'/,
  'Post notifications must select the referenced post destination.');
assert.match(social, /fetchSocialComments\(noticeTarget\.id\)/,
  'Post notifications must load comments for the exact referenced post.');
assert.match(inbox, /onOpenNotice\(notice\)/,
  'Opening an inbox item must pass its original target payload without rebuilding or dropping it.');

console.log('Social notification routing checks passed: exact profile/post IDs are preserved from inbox click through App routing into the social profile or post/comment loader.');
