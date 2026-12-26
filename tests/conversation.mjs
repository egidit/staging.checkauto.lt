import assert from 'node:assert/strict';

// A conversation about a car: the seller speaks from the left and we answer from the right with the figures inside, and
// nobody stands on the photos. A message has no title: the name stands beside the picture, level with the bubble, and
// our advice is its last line.
export async function assertConversation(page, root, photos, name) {
  const talk = await page.locator(root).evaluate((element, photos) => {
    const box = item => item.getBoundingClientRect();
    const scene = box(element.querySelector(photos));
    const over = item =>
      box(item).left < scene.right && box(item).right > scene.left && box(item).top < scene.bottom && box(item).bottom > scene.top;
    const [seller, us] = [...element.querySelectorAll('.case-said')].map(message => [
      box(message.querySelector('.case-avatar')),
      box(message.querySelector('.case-bubble'))
    ]);
    const lines = node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return [...range.getClientRects()];
    };
    const near = (one, two) => Math.abs(one - two) < 1.5;
    const [sellersName, ourName] = [...element.querySelectorAll('.case-name')].map(name => lines(name)[0]);
    return {
      names:
        near(sellersName.left, seller[1].left) &&
        near(ourName.right, us[1].right) &&
        [
          [sellersName, seller],
          [ourName, us]
        ].every(([name, [picture]]) => name.top >= picture.top - 1 && name.bottom < picture.bottom),
      onlyWords: !element.querySelector('.case-bubble :is(h2, h3, h4, strong)'),
      advice: !!element.querySelector('.case-said--ours .case-bubble > :is(.case-verdict, .advice):last-child')?.getClientRects().length,
      width: [...element.querySelectorAll('.case-bubble p')].every(words => {
        // as wide as the words; as wide as the row only when they need more than one line
        const said = words.closest('.case-said');
        const bubble = box(words.closest('.case-bubble'));
        const row = Math.min(
          544,
          box(said).width - box(said.querySelector('.case-avatar')).width - parseFloat(getComputedStyle(said).columnGap)
        );
        const wraps = lines(words).length > 1;
        const others = [...words.parentElement.children].some(other => other !== words);
        return wraps ? near(bubble.width, row) : bubble.width <= row + 1 && (others || box(words).right - lines(words)[0].right < 1.5);
      }),
      seller: seller[0].right <= seller[1].left,
      us: us[0].left >= us[1].right && us[1].top >= seller[1].bottom,
      photosClear: ![...element.querySelectorAll('.case-avatar, .case-bubble')].some(over),
      figures: [...element.querySelectorAll('.odo-card')].every(card => card.closest('.case-said--ours .case-bubble'))
    };
  }, photos);
  assert.deepEqual(
    talk,
    { names: true, onlyWords: true, advice: true, width: true, seller: true, us: true, photosClear: true, figures: true },
    name
  );
}
