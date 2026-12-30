import { PIECE_COUNT } from '../Defaults';
import { HARD_SEARCH_MS } from '../ui/motion';
import { SCENARIOS } from '../ui/scenarios';
import {
  chooseOpponent,
  clickAt,
  dragAndDrop,
  dragOver,
  expect,
  expectCount,
  expectSquares,
  expectStatus,
  getArrows,
  getCenter,
  getUpgradeButton,
  getSquare,
  getStack,
  moveTo,
  openNewGame,
  openScenario,
  pointAt,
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

  test('without one, it is a new game with no menu', async ({ page }) => {
    await openNewGame(page);
    await expectCount(page, 'You', 'small', PIECE_COUNT);
    await expect(page.getByLabel('Start from')).toHaveCount(0);
    await dragAndDrop(page, 'small', 2, 2);
    await expectCount(page, 'You', 'small', PIECE_COUNT - 1);
    await page.getByRole('button', { name: 'New Game' }).click();
    await expectCount(page, 'You', 'small', PIECE_COUNT);
    await expect(page).toHaveURL('/');
  });

  test('choosing a new game removes it from the URL, which hides the menu', async ({ page }) => {
    await openScenario(page, 'bumps');
    await page.getByLabel('Start from').selectOption('New game');
    await expect(page).toHaveURL('/');
    await expectCount(page, 'You', 'small', PIECE_COUNT);
    await expect(page.getByLabel('Start from')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'New Game' })).toBeVisible();
  });

  test('an unknown one is a new game, with the menu', async ({ page }) => {
    await openScenario(page, 'unknown');
    await expectCount(page, 'You', 'small', PIECE_COUNT);
    await expect(page.getByRole('button', { name: 'New Game' })).toBeVisible();
    await page.getByLabel('Start from').selectOption('bumps');
    await expect(page).toHaveURL('/?scenario=bumps');
    await expect(page.getByRole('button', { name: 'Restart' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'New Game' })).toHaveCount(0);
  });
});

test('the instructions are closed until you open them, and stay open in a new game', async ({ page }) => {
  await openNewGame(page);
  const text = page.locator('.instructions > div');
  await expect(text).toBeHidden();
  await page.getByText('Instructions', { exact: true }).click();
  await expect(text).toBeVisible();
  await expect(text).not.toBeEmpty();
  await page.getByRole('button', { name: 'New Game' }).click();
  await expect(text).toBeVisible();
});

test.describe('opponents', () => {
  for (const name of ['Random', 'Monte Carlo (easy)', 'Monte Carlo (hard)']) {
    test(`${name} plays, and is still chosen in the next game`, async ({ page }) => {
      await openNewGame(page);
      await chooseOpponent(page, name);
      await dragAndDrop(page, 'small', 2, 2);
      await expectCount(page, 'Computer', 'small', PIECE_COUNT - 1);
      await expectStatus(page, /^Your turn/);
      await page.getByRole('button', { name: 'New Game' }).click();
      await expect(page.getByLabel('Opponent').locator('option:checked')).toHaveText(name);
    });
  }

  test('can be changed, or the game restarted, while the computer is thinking', async ({ page }) => {
    await openNewGame(page);
    await dragAndDrop(page, 'small', 2, 2);
    await expectStatus(page, /thinking/);
    await chooseOpponent(page, 'Random');
    await chooseOpponent(page, 'Monte Carlo (hard)');
    await expectCount(page, 'Computer', 'small', PIECE_COUNT - 1);
    await expectStatus(page, /^Your turn/);

    await dragAndDrop(page, 'small', 5, 5);
    await expectStatus(page, /thinking/);
    await page.getByRole('button', { name: 'New Game' }).click();
    await expectStatus(page, /^Your turn/);
    // The computer must not play in the new game what it was thinking about in the old one
    await page.waitForTimeout(HARD_SEARCH_MS + 500);
    await expectCount(page, 'Computer', 'small', PIECE_COUNT);
    await dragAndDrop(page, 'small', 2, 2);
    await expectCount(page, 'Computer', 'small', PIECE_COUNT - 1);
  });
});

test.describe('placing a piece', () => {
  test('dropping it plays it, and then the computer plays', async ({ page }) => {
    await openNewGame(page);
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
    await openNewGame(page);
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

test.describe('upgrading', () => {
  test('one of two crossing lines', async ({ page }) => {
    await openScenario(page, 'choose-line');
    await expect(getUpgradeButton(page)).toBeDisabled();
    await getSquare(page, 2, 4).click();
    await expect(page.locator('.square-highlighted')).toHaveCount(3);
    await getUpgradeButton(page).click();
    await expectCount(page, 'You', 'large', 3);
  });

  test('part of four in a row, after making it', async ({ page }) => {
    await openScenario(page, 'four-in-a-row');
    await dragOver(page, 'small', getSquare(page, 2, 2));
    await expect(page.locator('.square-target')).toHaveCount(1);
    await expect(getArrows(page)).toHaveCount(0);
    await page.mouse.up();

    await getSquare(page, 0, 2).click();
    await expectSquares(page, 'square-highlighted', ['0,2', '1,2', '2,2']);
    await getSquare(page, 3, 2).click();
    await expectSquares(page, 'square-highlighted', ['1,2', '2,2', '3,2']);

    await getUpgradeButton(page).click();
    await expectCount(page, 'You', 'large', 3);
    await expect(getSquare(page, 0, 2)).toHaveAccessibleName(/small orange piece/);
    await expect(getSquare(page, 3, 2)).toHaveAccessibleName(/empty/);
    await expectStatus(page, /^Your turn/);
  });

  test('a single piece', async ({ page }) => {
    await openScenario(page, 'choose-any');
    await getSquare(page, 2, 5).click();
    await expect(page.locator('.square-highlighted')).toHaveCount(1);
    await getUpgradeButton(page).click();
    await expectCount(page, 'You', 'large', 1);
    await expect(getSquare(page, 2, 5)).toHaveAccessibleName(/empty/);
  });

  test('hovering shows the whole line that clicking chooses', async ({ page }) => {
    const row = ['2,2', '3,2', '4,2'];
    const column = ['2,2', '2,3', '2,4'];
    await openScenario(page, 'choose-line');
    await pointAt(page, 4, 2, 0.4, 0.4);
    await expectSquares(page, 'square-hovered', row);
    await pointAt(page, 2, 3);
    await expectSquares(page, 'square-hovered', column);
    // The corner is part of both lines
    await pointAt(page, 2, 2, 0, 0.3);
    await expectSquares(page, 'square-hovered', column);
    await pointAt(page, 2, 2, 0.3, 0);
    await expectSquares(page, 'square-hovered', row);

    await clickAt(page, 2, 2, 0.3, 0);
    await expectSquares(page, 'square-highlighted', row);
    // Moving within the square doesn't cover up what they just chose
    await pointAt(page, 2, 2, 0.2, 0);
    await expectSquares(page, 'square-hovered', []);
    // The other line shows completely, including the piece that's in the chosen line too
    await pointAt(page, 2, 3);
    await expectSquares(page, 'square-hovered', column);
    await expectSquares(page, 'square-highlighted', row);
    await expect(page.locator('.is-faded')).toHaveCount(0);

    await pointAt(page, 0, 0);
    await expectSquares(page, 'square-hovered', []);
  });

  test('hovering over four in a row shows the closest three', async ({ page }) => {
    await openScenario(page, 'four-in-a-row');
    await dragAndDrop(page, 'small', 2, 2);
    await expectStatus(page, 'Choose what to upgrade.');
    for (const x of [0, 1, 2, 3]) {
      await pointAt(page, x, 2);
      const first = x < 2 ? 0 : 1;
      await expectSquares(page, 'square-hovered', [0, 1, 2].map((i) => `${first + i},2`));
    }
  });

  test('hovering chooses between a line and one of its pieces', async ({ page }) => {
    const row = ['2,2', '3,2', '4,2'];
    await openScenario(page, 'choose-any');
    await pointAt(page, 3, 2);
    await expectSquares(page, 'square-hovered', ['3,2']);
    await pointAt(page, 3, 2, 0.4, 0);
    await expectSquares(page, 'square-hovered', row);
    await pointAt(page, 2, 5, 0.4, 0);
    await expectSquares(page, 'square-hovered', ['2,5']);

    await clickAt(page, 3, 2, 0.4, 0);
    await expectSquares(page, 'square-highlighted', row);
    // After coming back to a piece that's already chosen, it shows the next choice
    await pointAt(page, 0, 1);
    await pointAt(page, 3, 2, 0.4, 0);
    await expectSquares(page, 'square-hovered', ['3,2']);
  });

  test('clicking a piece again goes through its choices', async ({ page }) => {
    const row = ['2,2', '3,2', '4,2'];
    await openScenario(page, 'choose-any');
    await clickAt(page, 3, 2);
    for (const expected of [['3,2'], row, ['3,2']]) {
      await expectSquares(page, 'square-highlighted', expected);
      await expectSquares(page, 'square-hovered', []);
      await clickAt(page, 3, 2);
    }
  });

  test('the keyboard goes through the choices for a piece', async ({ page }) => {
    const row = ['2,2', '3,2', '4,2'];
    await openScenario(page, 'choose-any');
    await page.keyboard.press('Tab');
    for (let i = 0; i < 20; i++) {
      if (await getSquare(page, 3, 2).evaluate((square) => square === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expectSquares(page, 'square-hovered', row);
    await page.keyboard.press('Enter');
    await expectSquares(page, 'square-highlighted', row);
    await expectSquares(page, 'square-hovered', []);
    await page.keyboard.press('Enter');
    await expectSquares(page, 'square-highlighted', ['3,2']);
  });

  test('a line, for the computer', async ({ page }) => {
    await openScenario(page, 'computer-chooses');
    await expectStatus(page, 'The computer upgrades a line.');
    await expectCount(page, 'Computer', 'large', 3);
    await expectStatus(page, /^Your turn/);
  });

  test('a single piece, for the computer', async ({ page }) => {
    await openScenario(page, 'computer-upgrades-one');
    await expectStatus(page, 'The computer upgrades one piece.');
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

  test('a line can be upgraded by touch', async ({ page }) => {
    await openScenario(page, 'choose-line');
    for (const expected of [
      ['2,2', '3,2', '4,2'],
      ['2,2', '2,3', '2,4'],
      ['2,2', '3,2', '4,2'],
    ]) {
      const { x, y } = await getCenter(getSquare(page, 2, 2));
      await page.touchscreen.tap(x + 10, y);
      await expectSquares(page, 'square-highlighted', expected);
      await expectSquares(page, 'square-hovered', []);
    }
    await expect(getUpgradeButton(page)).toBeInViewport({ ratio: 1 });
    await getUpgradeButton(page).tap();
    await expectCount(page, 'You', 'large', 3);
  });

  test('pieces can be dragged by touch', async ({ page }) => {
    await openNewGame(page);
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
