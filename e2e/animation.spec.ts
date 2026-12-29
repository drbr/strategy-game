import { Page } from '@playwright/test';
import {
  ARC_DELAY_MS,
  ARC_EASING,
  BUMP_DELAY_MS,
  BUMP_EASING,
  BUMP_MS,
  COMPUTER_HOLD_MS,
  COMPUTER_THINKING_MS,
  FOCUS_MS,
  GRADUATE_DELAY_MS,
  GRADUATE_EASING,
  HIGHLIGHT_MS,
  SHRINK_DELAY_MS,
  SHRINK_EASING,
  SHRINK_MS,
} from '../ui/motion';
import {
  clickAt,
  expect,
  chooseOpponent,
  fixComputerChoice,
  getCenter,
  getGraduateButton,
  getSquare,
  getStack,
  openNewGame,
  openScenario,
  pointAt,
  test,
} from './helpers';

/** How far off the measured times can be, in milliseconds */
const TOLERANCE_MS = 100;

function expectDuration(actual: number, expected: number) {
  expect(Math.abs(actual - expected), `${actual} ms, not ${expected} ms`).toBeLessThan(TOLERANCE_MS);
}

/** Records when each part of the computer's next turn starts, until it drops its piece. */
function recordComputerTurn(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{
        thinking: number;
        playing: number;
        arrived: number;
        arrows: number | null;
        dropped: number;
      }>((resolve) => {
        const times: Record<string, number> = {};
        const check = () => {
          const now = performance.now();
          const record = (name: string, isHappening: boolean) => {
            if (isHappening) times[name] ??= now;
          };
          const status = document.querySelector('[role=status]')?.textContent ?? '';
          const piece = document.querySelector('.is-moving-play');
          record('thinking', status.includes('thinking'));
          record('playing', piece !== null);
          record('arrived', piece?.getAnimations()[0]?.playState === 'finished');
          record('arrows', piece !== null && document.querySelector('.arrow') !== null);
          if (times.playing !== undefined && !piece) {
            resolve({
              thinking: times.thinking!,
              playing: times.playing,
              arrived: times.arrived!,
              arrows: times.arrows ?? null,
              dropped: now,
            });
          } else {
            requestAnimationFrame(check);
          }
        };
        check();
      }),
  );
}

/** The delay and duration of each animation on the elements, and where the last one ends. */
function getAnimations(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => {
      const animations = element.getAnimations();
      const getCenterAt = (time: number) => {
        for (const animation of animations) {
          animation.pause();
          animation.currentTime = time;
        }
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2, width };
      };
      const timings = animations.map((animation) => {
        const { delay, duration, endTime, easing } = animation.effect!.getComputedTiming();
        return { delay: delay!, duration: Number(duration), endTime: Number(endTime), easing };
      });
      return {
        timings,
        start: getCenterAt(0),
        end: getCenterAt(timings.at(-1)!.endTime),
      };
    }),
  );
}

const getDistance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

test.describe("the computer's turn", () => {
  // From near its holding to far from it. All of them bump something, so there are arrows.
  for (const choice of [0.1, 0.5, 0.9]) {
    test(`has the right timing (choice ${choice})`, async ({ page }) => {
      await fixComputerChoice(page, choice);
      await openScenario(page, 'bumps');
      await chooseOpponent(page, 'Random');
      const recording = recordComputerTurn(page);
      await getStack(page, 'You', 'small').click();
      await getSquare(page, 5, 3).click();
      const { thinking, playing, arrived, arrows, dropped } = await recording;

      expectDuration(playing - thinking, COMPUTER_THINKING_MS);
      expectDuration(dropped - arrived, COMPUTER_HOLD_MS);
      expect(arrows).not.toBeNull();
      // The arrows show when it arrives, not while it's on the way
      expectDuration(arrows! - arrived, 0);
    });
  }

  test('moves pieces out of its holding at the same speed for any distance', async ({ page }) => {
    const speeds: number[] = [];
    // The first and last squares are the closest to its holding and the furthest from it
    for (const choice of [0, 0.99]) {
      await fixComputerChoice(page, choice);
      await openNewGame(page);
      await chooseOpponent(page, 'Random');
      await getStack(page, 'You', 'small').click();
      await getSquare(page, 3, 2).click();
      await page.locator('.is-moving-play').waitFor();
      const [play] = await getAnimations(page, '.is-moving-play');
      const holding = await getCenter(getStack(page, 'Computer', 'small').locator('[data-holding]'));
      expect(getDistance(play!.start, holding)).toBeLessThan(1);
      speeds.push(getDistance(play!.start, play!.end) / play!.timings[0]!.duration);
    }
    expect(speeds[0]).toBeCloseTo(speeds[1]!, 3);
  });
});

test('pieces bumped off the board shrink, wait, and go back to their holdings', async ({ page }) => {
  await openScenario(page, 'bumps');
  await getStack(page, 'You', 'large').click();
  await getSquare(page, 2, 1).click();

  const holdings = [
    await getCenter(getStack(page, 'Computer', 'small').locator('[data-holding]')),
    await getCenter(getStack(page, 'You', 'small').locator('[data-holding]')),
  ];
  const pieces = await getAnimations(page, '.is-moving-bump');
  expect(pieces).toHaveLength(2);
  pieces.forEach(({ timings, start, end }, i) => {
    const bumpedAt = BUMP_DELAY_MS + BUMP_MS;
    expect(timings).toMatchObject([
      { delay: BUMP_DELAY_MS, duration: BUMP_MS, easing: BUMP_EASING },
      { delay: bumpedAt + SHRINK_DELAY_MS, duration: SHRINK_MS, easing: SHRINK_EASING },
      { delay: bumpedAt + ARC_DELAY_MS, easing: ARC_EASING },
    ]);
    expect(end.width).toBeLessThan(start.width / 2);
    expect(getDistance(end, holdings[i]!)).toBeLessThan(1);
  });
});

test('squares of a line change color together, and always for the same time', async ({ page }) => {
  await openScenario(page, 'choose-line');
  const changes = [
    () => pointAt(page, 3, 2), // blue
    () => clickAt(page, 3, 2), // to yellow
    () => pointAt(page, 2, 3), // the other line to blue, including the yellow corner
    () => pointAt(page, 0, 0), // back to the colors before that
  ];
  for (const change of changes) {
    await page.evaluate(() => {
      const events: { square: string; time: number; duration: number }[] = [];
      Object.assign(window, { transitions: events });
      document.ontransitionrun = (event) => {
        const { square } = (event.target as HTMLElement).dataset;
        const [animation] = (event.target as HTMLElement).getAnimations();
        if (!square || !animation) return;
        const duration = Number(animation.effect!.getTiming().duration);
        events.push({ square, time: Number(animation.timeline!.currentTime), duration });
      };
    });
    await change();
    await page.waitForTimeout(HIGHLIGHT_MS + 100);
    const events = await page.evaluate(
      () => (window as never as { transitions: { time: number; duration: number }[] }).transitions,
    );
    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(new Set(events.map(({ time }) => time)).size).toBe(1);
    for (const { duration } of events) expect(duration).toBe(HIGHLIGHT_MS);
  }
});

test.describe('graduating pieces', () => {
  test('go back to the holding at the same speed for any distance', async ({ page }) => {
    await openScenario(page, 'choose-line');
    await getSquare(page, 4, 2).click();
    await getGraduateButton(page).click();

    const holding = await getCenter(getStack(page, 'You', 'large').locator('[data-holding]'));
    const pieces = await getAnimations(page, '.is-moving-graduate');
    expect(pieces).toHaveLength(3);
    const speeds = pieces.map(({ timings, start, end }) => {
      const flight = timings.at(-1)!;
      expect(flight).toMatchObject({ delay: GRADUATE_DELAY_MS, easing: GRADUATE_EASING });
      expect(getDistance(end, holding)).toBeLessThan(1);
      return getDistance(start, end) / flight.duration;
    });
    for (const speed of speeds) expect(speed).toBeCloseTo(speeds[0]!, 3);
  });

  for (const { type, x, y } of [
    { type: 'small', x: 2, y: 5 },
    { type: 'large', x: 0, y: 5 },
  ]) {
    test(`get bigger on their square first (${type})`, async ({ page }) => {
      await openScenario(page, 'choose-any');
      await getSquare(page, x, y).click();
      await getGraduateButton(page).click();

      const piece = page.locator('.is-moving-graduate');
      // Small pieces are covered by a large one that grows out of them
      await expect(piece.locator('.token-large')).toHaveCount(1);
      await expect(piece.locator('.graduate-rings')).toHaveCount(1);
      const [grow] = (await getAnimations(page, '.is-moving-graduate'))[0]!.timings;
      expect(grow!.delay).toBe(FOCUS_MS);
      expect(grow!.delay + grow!.duration).toBeLessThanOrEqual(GRADUATE_DELAY_MS);
    });
  }

  test('fade into focus', async ({ page }) => {
    await openScenario(page, 'computer-graduates-one');
    const opacities = await page.evaluate(
      (focusMs) =>
        new Promise<number[]>((resolve) => {
          const values: number[] = [];
          let start: number | null = null;
          const check = () => {
            const other = document.querySelector('.is-faded');
            if (other) {
              start ??= performance.now();
              values.push(Number(getComputedStyle(other).opacity));
            }
            if (start !== null && performance.now() - start > focusMs + 100) resolve(values);
            else requestAnimationFrame(check);
          };
          check();
        }),
      FOCUS_MS,
    );
    expect(opacities[0]).toBeGreaterThan(0.9);
    expect(opacities.at(-1)).toBeCloseTo(0.4);
    expect(opacities.some((opacity) => opacity > 0.5 && opacity < 0.9)).toBe(true);
  });
});
