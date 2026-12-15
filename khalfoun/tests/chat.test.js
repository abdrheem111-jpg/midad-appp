import test from 'node:test';
import assert from 'node:assert/strict';
import { Brain } from '../src/core/brain.js';
import { defaultMemory } from '../src/core/memory.js';

test('brain keeps a short chat history and reacts to the model reply', () => {
  const b = new Brain({ memoryData: { ...defaultMemory(0), onboarded: true, level: 2 }, clock: () => 0 });
  for (let i = 0; i < 8; i += 1) b.chatReply(`سؤال ${i}`, 'زين واجد يا الغالي');
  assert.equal(b.chatHistory.length, 6);
  const q = b.chatReply('شو تحب؟', 'أحب البحر، وأنت شو تحب؟');
  assert.equal(q.situation, 'chat');
  assert.equal(q.animation, 'think');
  assert.equal(q.emotion.emotion, 'curious');
});

import { Brain as Brain2 } from '../src/core/brain.js';
import { defaultMemory as dm2 } from '../src/core/memory.js';

test('a command understood by the model is checked by the rules and asked about first', () => {
  const now = Date.UTC(2026, 10, 17, 8);
  const brain = new Brain2({ memoryData: { ...dm2(now), onboarded: true, level: 3 }, clock: () => now, rng: () => 0.3 });
  const ask = brain.modelCommand('ودي أسمع أغاني فيروز', 'دور في يوتيوب عن أغاني فيروز');
  assert.equal(ask.situation, 'model_command');
  assert.equal(ask.awaitingConfirm, true);
  const yes = brain.hear('ايوه');
  assert.deepEqual(yes.action.params, { query: 'أغاني فيروز', engine: 'youtube' });
  assert.equal(brain.modelCommand('كم الوقت عندك', 'كم الساعة').situation, 'time'); // harmless: answered directly
  assert.equal(brain.modelCommand('x', 'طير في السما'), null); // not a real command: ignored
});

