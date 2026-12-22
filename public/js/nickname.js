// אימות כינוי – ללא DOM, כדי שאפשר לבדוק ב-Node.
// חייב להתאים בדיוק לכלל ב-firestore.rules (NICK_PATTERN שם).

export const NICK_MIN = 2;
export const NICK_MAX = 12;

// אותיות עבריות (א–ת, כולל סופיות), אותיות אנגליות, ספרות, רווח, מקף וקו תחתון.
// כל התווים האלה הם תו אחד ב-JS וב-Firestore, כך שהספירה זהה בשניהם.
const ALLOWED = /^[A-Za-z0-9\u05D0-\u05EA _-]+$/;

/**
 * מנקה רווחים בקצוות ורווחים כפולים, ובודק אורך ותווים.
 * @returns {{ok: true, nickname: string} | {ok: false, error: string}}
 */
export function validateNickname(raw) {
  const nickname = String(raw ?? '').trim().replace(/ {2,}/g, ' ');
  if (!ALLOWED.test(nickname) && nickname.length > 0) {
    return { ok: false, error: 'מותר להשתמש רק באותיות בעברית ובאנגלית, ספרות, רווח, מקף (-) וקו תחתון (_).' };
  }
  if (nickname.length < NICK_MIN || nickname.length > NICK_MAX) {
    return { ok: false, error: `הכינוי צריך להיות באורך ${NICK_MIN}–${NICK_MAX} תווים.` };
  }
  return { ok: true, nickname };
}
