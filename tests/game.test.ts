import test from "node:test";
import assert from "node:assert/strict";
import {
  accuracy,
  applyProgress,
  createRace,
  rankRacers,
  tickRace,
  typingText,
  wpm,
  STORIES,
} from "../src/game.ts";
import type { Player } from "../src/game.ts";

const players: Player[] = [0, 1, 2].map((i) => ({
  playerId: `p${i}`,
  nickname: `Player ${i}`,
  color: "#fff",
  joinedAt: i,
  isHost: i === 0,
  ready: true,
}));
test("correct streak grows and resets on a wrong key without losing progress", () => {
  let race = createRace(players, "es", 0);
  race = applyProgress(
    race,
    { playerId: "p0", raceId: race.id, chars: 15, keystrokes: 15, streak: 15 },
    5000,
  );
  assert.equal(race.racers[0].streak, 15);
  race = applyProgress(
    race,
    { playerId: "p0", raceId: race.id, chars: 15, keystrokes: 16, streak: 0 },
    5200,
  );
  assert.equal(race.racers[0].streak, 0);
  assert.equal(race.racers[0].chars, 15);
  race = applyProgress(
    race,
    { playerId: "p0", raceId: race.id, chars: 25, keystrokes: 26 },
    6000,
  );
  assert.equal(race.racers[0].streak, 10);
});
test("typing ignores case, accents, punctuation and repeated spaces", () => {
  assert.equal(typingText("¡Árbol, NIÑO!  Corre."), "arbol nino corre");
});
test("stories have 25–30 words and around 140–180 characters", () => {
  for (const stories of Object.values(STORIES))
    for (const story of stories) {
      assert.ok(
        story.split(/\s+/).length >= 25 && story.split(/\s+/).length <= 30,
        story,
      );
      assert.ok(
        story.length >= 140 && story.length <= 180,
        `${story.length}: ${story}`,
      );
    }
});
test("head start lasts five seconds after countdown; monster reaches finish near 57 seconds", () => {
  let race = createRace(players, "es", 0);
  race = tickRace(race, 7900);
  assert.equal(race.monster, 0);
  assert.equal(race.racers[0].status, "running");
  race = tickRace(race, 8100);
  assert.equal(race.racers[0].status, "caught");
  const moving = createRace(players, "es", 0);
  moving.racers.forEach((p) => {
    p.chars = typingText(moving.story).length - 1;
  });
  assert.ok(tickRace(moving, 59000).monster < 1);
  assert.equal(tickRace(moving, 60000).monster, 1);
});
test("first escape does not finish round, warns before fury, and preserves order", () => {
  let race = createRace(players, "es", 0);
  const total = typingText(race.story).length;
  race = applyProgress(
    race,
    { playerId: "p0", raceId: race.id, chars: total, keystrokes: total + 5 },
    20000,
  );
  assert.notEqual(race.phase, "results");
  assert.equal(race.fury, 1);
  assert.equal(tickRace(race, 20500).activeFury, 0);
  assert.equal(tickRace(race, 21100).activeFury, 1);
  race = applyProgress(
    race,
    { playerId: "p1", raceId: race.id, chars: total, keystrokes: total },
    22000,
  );
  race = tickRace(race, 65000);
  assert.equal(race.phase, "results");
  assert.deepEqual(
    rankRacers(race.racers).map((p) => p.playerId),
    ["p0", "p1", "p2"],
  );
  assert.equal(race.fury, 2);
});
test("ignores stale races, invalid and decreasing progress, and keys before countdown", () => {
  const race = createRace(players, "es", 0);
  for (const progress of [
    { raceId: "stale", chars: 10, keystrokes: 10 },
    { raceId: race.id, chars: -1, keystrokes: 10 },
    { raceId: race.id, chars: Infinity, keystrokes: Infinity },
    { raceId: race.id, chars: 10, keystrokes: 1 },
  ])
    assert.equal(
      applyProgress(race, { playerId: "p0", ...progress }, 4000),
      race,
    );
  assert.equal(
    applyProgress(
      race,
      { playerId: "p0", raceId: race.id, chars: 1, keystrokes: 1 },
      2000,
    ),
    race,
  );
});
test("metrics and captured ranking use actual progress", () => {
  assert.equal(accuracy({ chars: 90, keystrokes: 100 }), 90);
  assert.equal(wpm({ chars: 150, finishedAt: 30000 }, 45000), 60);
  const race = createRace(players, "es", 0);
  race.racers[1].chars = 30;
  race.racers[2].chars = 50;
  const done = tickRace(race, 70000);
  assert.deepEqual(
    rankRacers(done.racers).map((p) => p.playerId),
    ["p2", "p1", "p0"],
  );
});
