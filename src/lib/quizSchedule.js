export const toDateTimeLocalValue = (value) => {
  const date =
    value && typeof value.toDate === "function"
      ? value.toDate()
      : value instanceof Date
        ? value
        : new Date(value || "");
  if (!Number.isFinite(date.getTime())) return "";

  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
};

export const toIsoDateTime = (value) => {
  const date = new Date(value || "");
  return Number.isFinite(date.getTime()) ? date.toISOString() : "";
};

const toMillis = (value) => {
  const date =
    value && typeof value.toDate === "function"
      ? value.toDate()
      : value instanceof Date
        ? value
        : new Date(value || "");
  return Number.isFinite(date.getTime()) ? date.getTime() : null;
};

export const getQuizWindowStatus = (quiz, now = Date.now()) => {
  const start = toMillis(quiz?.startDate);
  const end = toMillis(quiz?.endDate);
  if (start === null || end === null || start >= end) return "unscheduled";
  if (now < start) return "upcoming";
  if (now > end) return "expired";
  return "open";
};

export const hasStudentSubmitted = (attempts, quizId, userId) =>
  attempts.some(
    (attempt) =>
      String(attempt.quizId) === String(quizId) &&
      attempt.userId === userId &&
      attempt.attemptType !== "deadline_zero"
  );
