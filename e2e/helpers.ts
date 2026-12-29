import { Locator, Page, expect, test as base } from '@playwright/test';
import { PieceType } from '../GameModel';
import { Point } from '../ui/motion';

/** Like the normal `test`, but it fails if there are any errors in the page. */
export const test = base.extend<{ failOnPageErrors: void }>({
  failOnPageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function openNewGame(page: Page): Promise<void> {
  await page.goto('/');
}

export async function openScenario(page: Page, scenario: string): Promise<void> {
  await page.goto(`/?scenario=${scenario}`);
}

export async function chooseOpponent(page: Page, name: string): Promise<void> {
  await page.getByLabel('Opponent').selectOption(name);
}

/**
 * Makes the choices of the "Random" opponent predictable. A choice of 0 is its first valid action, and
 * just under 1 is its last. This has to be called before opening the page.
 */
export async function fixComputerChoice(page: Page, choice: number): Promise<void> {
  await page.addInitScript((value) => {
    Math.random = () => value;
  }, choice);
}

export function getSquare(page: Page, x: number, y: number): Locator {
  return page.locator(`[data-square="${x},${y}"]`);
}

/** One of the player's stacks of pieces: "You" or "Computer" */
export function getStack(page: Page, player: string, pieceType: PieceType): Locator {
  return page.getByRole('region', { name: player }).locator(`.holding-${pieceType}`);
}

export async function expectCount(
  page: Page,
  player: string,
  pieceType: PieceType,
  count: number,
): Promise<void> {
  const stack = getStack(page, player, pieceType);
  await expect(stack.locator('.holding-count')).toHaveText(String(count), { timeout: 10_000 });
}

export async function expectStatus(page: Page, status: string | RegExp): Promise<void> {
  await expect(page.getByRole('status')).toHaveText(status, { timeout: 15_000 });
}

/** The arrows that are showing, apart from ones that are fading out */
export function getArrows(page: Page): Locator {
  return page.locator('.arrows:not(.is-leaving) .arrow');
}

export function getGraduateButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Graduate', exact: true });
}

export async function getCenter(locator: Locator): Promise<Point> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('The element is not visible');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Starts to drag one of the human's pieces. Finish with `page.mouse.up()`. */
export async function dragOver(page: Page, pieceType: PieceType, target: Locator): Promise<void> {
  const from = await getCenter(getStack(page, 'You', pieceType));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await moveTo(page, target);
}

export async function moveTo(page: Page, target: Locator): Promise<void> {
  const { x, y } = await getCenter(target);
  await page.mouse.move(x, y, { steps: 5 });
}

/** Moves the mouse to a place on a square. The offset is from its middle, in squares. */
export async function pointAt(page: Page, x: number, y: number, dx = 0, dy = 0): Promise<void> {
  const box = await getSquare(page, x, y).boundingBox();
  if (!box) throw new Error('The square is not visible');
  await page.mouse.move(box.x + box.width * (0.5 + dx), box.y + box.height * (0.5 + dy));
}

export async function clickAt(page: Page, x: number, y: number, dx = 0, dy = 0): Promise<void> {
  await pointAt(page, x, y, dx, dy);
  await page.mouse.down();
  await page.mouse.up();
}

/** Checks exactly which squares have a class. The squares are like "2,0", in reading order. */
export async function expectSquares(page: Page, className: string, squares: string[]) {
  await expect
    .poll(() =>
      page
        .locator(`.square.${className}`)
        .evaluateAll((all) => all.map((square) => square.getAttribute('data-square'))),
    )
    .toEqual(squares);
}

export async function dragAndDrop(page: Page, pieceType: PieceType, x: number, y: number) {
  await dragOver(page, pieceType, getSquare(page, x, y));
  await page.mouse.up();
}
