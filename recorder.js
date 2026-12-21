const LEVEL = 'notes';
export const MAX_WRONG = 50;

export function createRecorder({ view, send, now }) {
  const sends = [];
  let wrong = [];

  const submit = async (answer) => {
    try {
      await send(answer);
      return true;
    } catch {
      return false;
    }
  };

  const answer = ({ type, prompt, ms }) => ({
    at: new Date(now()).toISOString(),
    level: LEVEL,
    view,
    asked: prompt.asked,
    result: type,
    ms: type === 'hit' ? ms : null,
    wrong,
  });

  return {
    record(event) {
      if (event.type === 'misheard') {
        if (wrong.length < MAX_WRONG) wrong = [...wrong, event.heard];
        return;
      }
      sends.push(submit(answer(event)));
      wrong = [];
    },
    async unsaved() {
      const delivered = await Promise.all(sends);
      return delivered.filter((ok) => !ok).length;
    },
  };
}
