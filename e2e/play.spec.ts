import { SCENARIOS } from '../ui/scenarios';
import {
  dragAndDrop,
  dragOver,
  expect,
  expectCount,
  expectStatus,
  getArrows,
  getCenter,
  getGraduateButton,
  getSquare,
  getStack,
  moveTo,
  openScenario,
  test,
} from './helpers';

test.describe('scenarios', () => {
  for (const key of Object.keys(SCENARIOS)) {
    test(`${key} opens`, async ({ page }) => {
      await openScenario(page, key);
      await expect(page.locator('.square')).toHaveCount(SCENARIOS[key]!.createGame().boardSize ** 2);
      await expect(page.getByLabel('Start from')).toHaveValue(key);
    });
  }
});

test.describe('placing a piece', () => {
  test('dropping it plays it, and then the computer plays', async ({ page }) => {
    await openScenario(page, 'new');
    await expectCount(page, 'You', 'small', 8);
    await dragAndDrop(page, 'small', 2, 2);
    await expectCount(page, 'You', 'small', 7);
    await expectCount(page, 'Computer', 'small', 7);
    await expectStatus(page, /^Your turn/);
  });

  test('works by clicking, with a preview of the bumps', async ({ page }) => {
    await openScenario(page, 'bumps');
    await getStack(page, 'You', 'large').click();
    await getSquare(page, 2, 4).hover();
    await expect(getArrows(page)).toHaveCount(3);
    await getSquare(page, 2, 4).click();
    await expect(page.locator('.is-dropped')).toHaveCount(1);
    await expect(page.locator('.arrows')).toHaveCount(0);
  });

  test('works with the keyboard, with a preview of the bumps', async ({ page }) => {
    await openScenario(page, 'bumps');
    await getStack(page, 'You', 'large').press('Enter');
    await getSquare(page, 2, 4).focus();
    await expect(getArrows(page)).toHaveCount(3);
    await page.keyboard.press('Enter');
    await expect(page.locator('.is-dropped')).toHaveCount(1);
  });

  test('does nothing when dropped on another piece or outside of the board', async ({ page }) => {
    await openScenario(page, 'bumps');
    await dragAndDrop(page, 'large', 1, 1);
    await expectCount(page, 'You', 'large', 2);
    await dragOver(page, 'large', page.getByLabel('Start from'));
    await page.mouse.up();
    await expectCount(page, 'You', 'large', 2);
    await expectStatus(page, /^Your turn/);
  });

  test('is not possible for a type with none left', async ({ page }) => {
    await openScenario(page, 'new');
    await expect(getStack(page, 'You', 'large')).toBeDisabled();
    await dragOver(page, 'large', getSquare(page, 3, 3));
    await expect(page.locator('.drag-piece')).toHaveCount(0);
    await expectCount(page, 'You', 'large', 0);
  });

  test('takes the piece out of the count while dragging it', async ({ page }) => {
    await openScenario(page, 'win');
    await dragOver(page, 'large', getSquare(page, 2, 0));
    await expectCount(page, 'You', 'large', 0);
    await page.mouse.up();
    await expect(page.locator('.is-dropped')).toHaveCount(1);
  });

  test('only highlights squares that can be played', async ({ page }) => {
    await openScenario(page, 'bumps');
    const getColor = (x: number, y: number) =>
      getSquare(page, x, y).evaluate((element) => getComputedStyle(element).backgroundColor);
    const normalColor = await getColor(5, 5);
    await dragOver(page, 'large', getSquare(page, 1, 1));
    expect(await getColor(1, 1)).toBe(normalColor);
    await moveTo(page, getSquare(page, 0, 0));
    expect(await getColor(0, 0)).not.toBe(normalColor);
  });

  test('shows arrows that follow the piece', async ({ page }) => {
    await openScenario(page, 'bumps');
    await dragOver(page, 'large', getSquare(page, 2, 1));
    await expect(getArrows(page)).toHaveCount(2);
    await moveTo(page, getSquare(page, 2, 4));
    await expect(getArrows(page)).toHaveCount(3);
    // The old arrows are removed after they fade out
    await expect(page.locator('.arrows')).toHaveCount(1);
    await moveTo(page, getSquare(page, 1, 1));
    await expect(page.locator('.arrows')).toHaveCount(0);
  });

  test('returns pieces that are bumped off the board', async ({ page }) => {
    await openScenario(page, 'bumps');
    await expectCount(page, 'Computer', 'small', 0);
    await expectCount(page, 'You', 'small', 1);
    await dragAndDrop(page, 'large', 2, 1);
    await expectCount(page, 'Computer', 'small', 1);
    await expectCount(page, 'You', 'small', 2);
  });
});

test.describe('graduating', () => {
  test('one of two crossing lines', async ({ page }) => {
    await openScenario(page, 'choose-line');
    await expect(page.locator('.option')).toHaveCount(2);
    await expect(getGraduateButton(page)).toBeDisabled();
    await page.getByRole('button', { name: 'Line 2' }).click();
    await expect(page.locator('.square-highlighted')).toHaveCount(3);
    await getGraduateButton(page).click();
    await expectCount(page, 'You', 'large', 3);
  });

  test('part of four in a row, after making it', async ({ page }) => {
    await openScenario(page, 'four-in-a-row');
    await dragOver(page, 'small', getSquare(page, 2, 2));
    await expect(page.locator('.square-target')).toHaveCount(1);
    await expect(getArrows(page)).toHaveCount(0);
    await page.mouse.up();

    const highlighted = page.locator('.square-highlighted');
    for (const [name, columns] of [
      ['Line 1', [0, 1, 2]],
      ['Line 2', [1, 2, 3]],
    ] as const) {
      await page.getByRole('button', { name }).click();
      await expect(highlighted).toHaveCount(3);
      for (const x of columns) await expect(getSquare(page, x, 2)).toHaveClass(/highlighted/);
    }

    await getGraduateButton(page).click();
    await expectCount(page, 'You', 'large', 3);
    await expect(getSquare(page, 0, 2)).toHaveAccessibleName(/small orange piece/);
    await expect(getSquare(page, 3, 2)).toHaveAccessibleName(/empty/);
    await expectStatus(page, /^Your turn/);
  });

  test('a single piece', async ({ page }) => {
    await openScenario(page, 'choose-any');
    await page.getByRole('button', { name: 'One piece' }).click();
    await getSquare(page, 2, 5).click();
    await expect(page.locator('.square-highlighted')).toHaveCount(1);
    await getGraduateButton(page).click();
    await expectCount(page, 'You', 'large', 1);
    await expect(getSquare(page, 2, 5)).toHaveAccessibleName(/empty/);
  });

  test('a line, for the computer', async ({ page }) => {
    await openScenario(page, 'computer-chooses');
    await expectStatus(page, 'The computer graduates a line.');
    await expectCount(page, 'Computer', 'large', 3);
    await expectStatus(page, /^Your turn/);
  });

  test('a single piece, for the computer', async ({ page }) => {
    await openScenario(page, 'computer-graduates-one');
    await expectStatus(page, 'The computer graduates one piece.');
    await expect(page.locator('.square-highlighted')).toHaveCount(1);
    await expectCount(page, 'Computer', 'large', 1);
    await expect(page.locator('.square-highlighted, .is-faded')).toHaveCount(0);
  });
});

test.describe('finishing the game', () => {
  test('winning, and then restarting', async ({ page }) => {
    await openScenario(page, 'win');
    await dragAndDrop(page, 'large', 2, 0);
    await expectStatus(page, 'You win!');
    await expect(page.locator('.square-highlighted')).toHaveCount(3);
    await page.getByRole('button', { name: 'Restart' }).click();
    await expectStatus(page, /^Your turn/);
  });

  test('a tie', async ({ page }) => {
    await openScenario(page, 'tie');
    await dragAndDrop(page, 'large', 2, 2);
    await expectStatus(page, "It's a tie!");
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  test('pieces can be dragged by touch', async ({ page }) => {
    await openScenario(page, 'new');
    const from = await getCenter(getStack(page, 'You', 'small'));
    const to = await getCenter(getSquare(page, 1, 1));
    const client = await page.context().newCDPSession(page);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (const progress of [0.25, 0.5, 0.75, 1]) {
      const x = from.x + (to.x - from.x) * progress;
      const y = from.y + (to.y - from.y) * progress;
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expectCount(page, 'You', 'small', 7);
  });

  test('the page never gets wider than the screen', async ({ page }) => {
    await openScenario(page, 'bumps');
    await getStack(page, 'You', 'large').click();
    // This bumps a piece off the right edge
    await getSquare(page, 4, 2).click();
    const maxWidth = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let max = 0;
          const check = () => {
            max = Math.max(max, document.documentElement.scrollWidth);
            if (document.querySelector('.is-moving-bump')) requestAnimationFrame(check);
            else resolve(max);
          };
          check();
        }),
    );
    expect(maxWidth).toBeLessThanOrEqual(375);
  });
});
