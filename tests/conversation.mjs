import assert from 'node:assert/strict';

/* A conversation about a car: the seller speaks from the left and we answer from the right with the figures inside, and nobody stands
   on the photos. */
export async function assertConversation(page, root, photos, name) {
  const talk = await page.locator(root).evaluate((element, photos) => {
    const box = item => item.getBoundingClientRect(), scene = box(element.querySelector(photos));
    const over = item => box(item).left < scene.right && box(item).right > scene.left && box(item).top < scene.bottom && box(item).bottom > scene.top;
    const [seller, us] = [...element.querySelectorAll('.case-said')].map(message => [box(message.querySelector('.case-avatar')), box(message.querySelector('.case-bubble'))]);
    return {
      seller: seller[0].right <= seller[1].left,
      us: us[0].left >= us[1].right && us[1].top >= seller[1].bottom,
      photosClear: ![...element.querySelectorAll('.case-avatar, .case-bubble')].some(over),
      figures: [...element.querySelectorAll('.odo-card')].every(card => card.closest('.case-said--ours .case-bubble'))
    };
  }, photos);
  assert.deepEqual(talk, { seller: true, us: true, photosClear: true, figures: true }, name);
}
