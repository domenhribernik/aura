// The dancer, dancing: whatever the music does, she flows. (Her ear, her beat and her moves one by
// one are in dancer.test.js.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { add, dot, readBody, sub } from '../src/looks/styles/dancer/bones.js';
import { createDance } from '../src/looks/styles/dancer/dance.js';
import { createDress } from '../src/looks/styles/dancer/dress.js';
import { createPoise } from '../src/looks/styles/dancer/poise.js';

const file = readFileSync(new URL('../src/looks/styles/dancer/her/body.bin', import.meta.url));
const body = readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Dances for a while. Every frame: the pose, where her joints are, the music. `music` may change
// what she hears; it answers false when nothing plays.
function dancing({ place = true, energy = 0.5, bpm = 110, calm = false, seconds = 40, seed = 3, music = () => true }, each = () => {}) {
  const dance = createDance({ calm, random: dice(seed) });
  const poise = createPoise(body);
  const pulse = { count: 0, energy, bpm, sure: 1 };
  const watched = ['head', 'hand.L', 'hand.R', 'foot.L', 'foot.R'].map((n) => poise.id[n]);
  let before = null;
  let way = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const on = music(i / 60, pulse, dance);
    pulse.count += pulse.bpm / 3600;
    const pose = dance.step(pulse, on, 1 / 60);
    if (place) poise.place(pose, {}, 1 / 60);
    const now = watched.map((b) => poise.at[b].slice());
    if (before) now.forEach((p, k) => (way += Math.hypot(...sub(p, before[k])) / watched.length));
    before = now;
    each({ i, dance, pose, poise, pulse });
  }
  return way / seconds;
}

test('she moves more the more the music does, but is never wild', () => {
  const speed = [[0.05, 70], [0.35, 95], [0.65, 120], [0.95, 140]].map(([energy, bpm]) => dancing({ energy, bpm }));
  for (let i = 1; i < speed.length; i++) assert.ok(speed[i] > speed[i - 1], speed.map((v) => v.toFixed(2)).join(' '));
  assert.ok(speed[3] > 1.6 * speed[0]);
  assert.ok(speed[3] < 0.8, `too wild: ${speed[3]}`);
});

// The most that joints change their speed by, in metres a second, each second: a snap shows here.
function jolts() {
  const joints = { trunk: ['hips', 'chest', 'head'], hands: ['fore.L', 'fore.R', 'hand.L', 'hand.R', 'finger3-2.L', 'finger3-2.R'], feet: ['toe.L', 'toe.R', 'shin.L', 'shin.R'] };
  const most = { trunk: 0, hands: 0, feet: 0 };
  const when = {};
  let [one, two] = [null, null];
  return {
    most,
    when,
    look({ i, poise, dance }) {
      const now = Object.entries(joints).map(([part, names]) => [part, names.map((n) => poise.at[poise.id[n]].slice())]);
      if (two) {
        now.forEach(([part, places], g) => places.forEach((p, k) => {
          const much = Math.hypot(...p.map((v, a) => v - 2 * one[g][1][k][a] + two[g][1][k][a])) * 3600;
          if (much > most[part]) [most[part], when[part]] = [much, `${(i / 60).toFixed(1)} s, ${dance.label}`];
        }));
      }
      [two, one] = [one, now];
    },
  };
}

for (const [name, seed, music] of [
  ['one song after another', 5, (t, pulse) => {
    [pulse.bpm, pulse.energy] = [[70, 0.1], [128, 0.8], [90, 0.4], [150, 1], [62, 0.05], [174, 0.9]][Math.floor(t / 10) % 6];
    return true;
  }],
  ['new songs she turns into', 6, (t, pulse, dance) => {
    pulse.energy = 0.6;
    if (Math.abs((t % 7) - 3) < 0.005) dance.spin();
    return true;
  }],
  ['pausing in the middle of anything', 7, (t, pulse) => {
    pulse.energy = 0.8;
    return t % 5.3 < 3.6;
  }],
  ['an ear that cannot make up its mind', 8, (t, pulse) => {
    pulse.bpm = Math.floor(t / 1.7) % 2 ? 160 : 80;
    pulse.energy = Math.floor(t / 2.3) % 2;
    return true;
  }],
]) {
  test(`nothing ever snaps: ${name}`, () => {
    const { look, most, when } = jolts();
    dancing({ seconds: 60, seed, music }, look);
    // Recorded dancers, cut and joined, had 77 at the hips and 90 at the hands, at a medium tempo.
    assert.ok(most.trunk < 30, `trunk ${most.trunk.toFixed(0)} at ${when.trunk}`);
    assert.ok(most.hands < 40, `hands ${most.hands.toFixed(0)} at ${when.hands}`);
    assert.ok(most.feet < 220, `feet ${most.feet.toFixed(0)} at ${when.feet}`);
  });
}

test('she knows a lot, mixes it, and does nothing twice in a row', () => {
  const legs = [];
  const arms = [];
  const both = new Set();
  dancing({ place: false, energy: 0.55, bpm: 115, seconds: 240 }, ({ dance }) => {
    if (dance.legs !== legs.at(-1)) legs.push(dance.legs);
    if (dance.arms !== arms.at(-1)) arms.push(dance.arms);
    both.add(dance.label);
  });
  assert.ok(new Set(legs).size >= 9, [...new Set(legs)].join(' '));
  assert.ok(new Set(arms).size >= 12, [...new Set(arms)].join(' '));
  assert.ok(both.size > 40, `${both.size} together`);
  for (const list of [legs, arms]) list.forEach((name, i) => assert.ok(name === 'round' || name === 'turning' || name !== list[i - 2], `${name} again`));
});

test('now and then the music takes her and she dances larger, but not for long', () => {
  const size = [];
  dancing({ place: false, energy: 0.6, bpm: 115, seconds: 240 }, ({ dance }) => size.push(dance.size));
  const usual = size.slice().sort((a, b) => a - b)[size.length >> 1];
  const large = size.filter((v) => v > 1.15 * usual).length / size.length;
  assert.ok(large > 0.08 && large < 0.4, `${(100 * large).toFixed(0)} % of the time`);
});

for (const [energy, bpm] of [[0, 60], [0.2, 80], [0.5, 128], [1, 174], [1, 200], [0, 200], [1, 60]]) {
  test(`there is a dance for energy ${energy} at ${bpm} a minute`, () => {
    const seen = new Set();
    dancing({ energy, bpm, seconds: 30 }, ({ dance, poise }) => {
      seen.add(dance.legs);
      assert.ok(poise.at.every((p) => p.every(Number.isFinite)) && poise.skin.every(Number.isFinite));
      assert.ok(Math.hypot(poise.at[0][0], poise.at[0][2]) < 0.6, 'she left her place');
    });
    assert.ok(seen.size > 2, 'always the same');
  });
}

test('she turns into a new song, on the beat, and faces us again', () => {
  let asked = null;
  let turned = null;
  let end = null;
  dancing({ energy: 0.6, bpm: 120, seconds: 14 }, ({ i, dance, pose }) => {
    if (i === 340) {
      asked = dance.groove.beat;
      dance.spin();
      end = pose.turn;
    }
    if (asked && !turned && dance.legs === 'round') turned = dance.groove.beat;
    if (i === 340 + 60 * 5) end = Math.abs(pose.turn - end);
  });
  assert.ok(turned && turned - asked < 1.1, `${asked} ${turned}`);
  assert.ok(end > 4.7 && end < 8, `she turned ${end}`);
});

test('she looks our way, except while she turns', () => {
  dancing({ place: false, energy: 0.5, bpm: 110, seconds: 90 }, ({ i, dance, pose }) => {
    if (dance.legs === 'round') return;
    assert.ok(Math.cos(pose.turn) > 0.5, `she faces away at ${i / 60}`);
  });
});

test('when the music stops she stands completely still, dress and hair too, and starts again', () => {
  const dance = createDance({ random: dice(4) });
  const poise = createPoise(body);
  const dress = createDress(body, poise);
  const pulse = { count: 0, energy: 0.7, bpm: 120, sure: 1 };
  // The most that any joint, and any point of the skirt, moves in a frame.
  const go = (on, seconds) => {
    let most = 0;
    let last = null;
    for (let i = 0; i < seconds * 60; i++) {
      pulse.count += 120 / 3600;
      poise.place(dance.step(pulse, on, 1 / 60), {}, 1 / 60);
      const now = [...poise.at.flat(), ...dress.move(1 / 60).filter((_, k) => k % 6 < 3)];
      if (last) now.forEach((v, k) => (most = Math.max(most, Math.abs(v - last[k]))));
      last = now;
    }
    return most;
  };
  go(true, 6);
  go(false, 7);
  assert.ok(dance.resting);
  const moved = go(false, 4);
  assert.ok(moved < 3e-6, `she twitches: ${moved * 1000} mm in a frame`);
  assert.ok(go(true, 3) > 1e-3);
  assert.ok(!dance.resting);
});

test('her arms never go into her body, and her hands leave her face alone', () => {
  const deep = (poise, p, [bone, from, to, r]) => {
    const a = poise.carry(poise.id[bone], from);
    const line = sub(poise.carry(poise.id[bone], to), a);
    const t = Math.min(1, Math.max(0, dot(sub(p, a), line) / dot(line, line)));
    return r - Math.hypot(...sub(p, add(a, line, t)));
  };
  const trunk = body.round.filter(([, a]) => a[1] > body.waist);
  for (const [energy, bpm] of [[0.2, 80], [0.6, 120], [0.95, 150]]) {
    let deepest = -1;
    let where = '';
    let hidden = 0;
    let frames = 0;
    dancing({ energy, bpm, seconds: 60, seed: 11 }, ({ poise, dance }) => {
      frames++;
      for (const s of ['L', 'R']) {
        const [elbow, wrist, finger] = ['fore', 'hand', 'finger3-2'].map((n) => poise.at[poise.id[`${n}.${s}`]]);
        for (const p of [add(elbow, sub(wrist, elbow), 0.5), wrist, finger]) {
          const now = Math.max(...trunk.map((part) => deep(poise, p, part)));
          if (now > deepest) [deepest, where] = [now, dance.label];
        }
        if (deep(poise, finger, ['head', [0, 1.5, 0.08], [0, 1.5, 0.45], 0.06]) > 0) hidden++;
      }
    });
    assert.ok(deepest < 0.015, `${(deepest * 100).toFixed(1)} cm inside her, ${where}`);
    assert.ok(hidden / frames < 0.01, `a hand before her face ${((100 * hidden) / frames).toFixed(1)} % of the time`);
  }
});

test('with reduced motion she only dances softly, whatever plays, and never turns round', () => {
  const lively = dancing({ energy: 1, bpm: 150, seconds: 30 });
  const soft = dancing({ energy: 1, bpm: 150, calm: true, seconds: 30 }, ({ i, dance }) => {
    if (i === 600) dance.spin();
    assert.notEqual(dance.legs, 'round');
  });
  assert.ok(soft < 0.75 * lively, `${soft} ${lively}`);
});

test('her feet do not go through the floor, stay where they stand, and her legs reach them', () => {
  let low = Infinity;
  let slid = 0;
  let stood = 0;
  let missed = 0;
  let before = null;
  dancing({ energy: 0.7, bpm: 118, seconds: 60 }, ({ pose, poise }) => {
    const toes = ['toe.L', 'toe.R'].map((n) => poise.at[poise.id[n]].slice());
    low = Math.min(low, ...toes.map((p) => p[1]));
    toes.forEach((p, k) => {
      missed = Math.max(missed, Math.hypot(p[0] - pose.feet[k].x, p[2] - pose.feet[k].z));
      if (!before || pose.feet[k].y > 0) return;
      slid += Math.hypot(p[0] - before[k][0], p[2] - before[k][2]);
      stood += 1 / 60;
    });
    before = toes;
  });
  assert.ok(low > 0.03, `a toe at ${low}`);
  assert.ok(slid / stood < 0.02, `${((100 * slid) / stood).toFixed(1)} cm/s`);
  assert.ok(missed < 0.02, `a leg ${(missed * 100).toFixed(1)} cm too short`);
});

test('no joint is ever outside what is drawn of her', () => {
  dancing({ energy: 0.9, bpm: 130 }, ({ poise }) => {
    for (const p of poise.at) assert.ok(Math.abs(p[0] - poise.at[0][0]) < 1.15 && p[1] < 2.12);
  });
});

test('the skirt covers her thighs, and no leg goes through it', () => {
  let dress = null;
  dancing({ energy: 0.8, bpm: 130, seconds: 25 }, ({ i, poise }) => {
    dress ??= createDress(body, poise);
    const grid = dress.move(1 / 60);
    if (i % 5) return;
    assert.ok(grid.every(Number.isFinite));
    const round = dress.wide - 1;
    const point = (j, k) => [grid[(j * dress.wide + k) * 6], grid[(j * dress.wide + k) * 6 + 1], grid[(j * dress.wide + k) * 6 + 2]];
    const row = (j) => Array.from({ length: round }, (_, k) => point(j, k)[1]);
    const middle = (list) => list.reduce((a, b) => a + b) / list.length;
    const long = middle(row(0)) - middle(row(dress.down - 1));
    assert.ok(long > 0.25 && long < 0.54, `it hangs ${long} m at ${i}`);

    const centre = [0, 2].map((k) => middle(Array.from({ length: round }, (_, c) => point(0, c)[k])));
    const off = (p) => Math.hypot(p[0] - centre[0], p[2] - centre[1]);
    for (const s of ['L', 'R']) {
      const [hip, knee] = ['thigh', 'shin'].map((n) => poise.at[poise.id[`${n}.${s}`]]);
      for (const t of [0.4, 0.6, 0.8, 1]) {
        const p = add(hip, sub(knee, hip), t);
        const way = Math.atan2(p[0] - centre[0], p[2] - centre[1]);
        const near = (k) => Math.cos(Math.atan2(point(12, k)[0] - centre[0], point(12, k)[2] - centre[1]) - way);
        const column = Array.from({ length: round }, (_, k) => k).reduce((a, b) => (near(b) > near(a) ? b : a));
        const j = Array.from({ length: dress.down - 1 }, (_, k) => k).find((k) => point(k, column)[1] >= p[1] && point(k + 1, column)[1] <= p[1]);
        if (j === undefined) continue; // below the hem
        const reach = Math.min(off(point(j, column)), off(point(j + 1, column)));
        assert.ok(off(p) + 0.03 < reach, `a leg ${((off(p) - reach) * 100).toFixed(1)} cm out of the skirt at ${i}`);
      }
    }
  });
});
