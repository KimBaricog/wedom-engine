// The point an object rotates around and is held by, 0..1 across its box. A flipped object is drawn mirrored,
// so its pivot is mirrored too: a sword held at the handle keeps the handle in the hand when it turns around.
export const pivotX = (o) => (o.flipX ? 1 - (o.pivotX ?? 0.5) : o.pivotX ?? 0.5)
export const pivotY = (o) => o.pivotY ?? 0.5
export const pivotPoint = (o) => ({ x: o.x + o.w * pivotX(o), y: o.y + o.h * pivotY(o) })
