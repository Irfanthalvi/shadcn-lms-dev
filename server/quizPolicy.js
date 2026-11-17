export const toMillis = (value) => {
    if (value && typeof value.toMillis === "function") return value.toMillis();
    if (value instanceof Date) return value.getTime();
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim()) {
        const parsed = Date.parse(value);
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
};

export const toIsoDate = (value) => {
    const millis = toMillis(value);
    return millis === null ? null : new Date(millis).toISOString();
};

export const isSupportedClass = (classRecord) => {
    const grade = Number(classRecord?.grade);
    return Number.isInteger(grade) && grade >= 8 && grade <= 12;
};

export const canStudentAccessQuiz = (quiz, profile, classRecord) =>
    profile?.role === "student" &&
    profile?.isApproved === true &&
    typeof profile.classId === "string" &&
    profile.classId.length > 0 &&
    profile.classId === quiz?.classId &&
    classRecord?.id === profile.classId &&
    isSupportedClass(classRecord);

export const getQuizWindowStatus = (quiz, now = Date.now()) => {
    const start = toMillis(quiz?.startDate);
    const end = toMillis(quiz?.endDate);
    if (start === null || end === null || start >= end) return "unscheduled";
    if (now < start) return "upcoming";
    if (now > end) return "expired";
    return "open";
};

export const sanitizeQuizForStudent = (quiz, id, profile, classRecord, now = Date.now()) => {
    if (!canStudentAccessQuiz(quiz, profile, classRecord)) return null;

    return {
        id,
        classId: quiz.classId,
        subjectId: quiz.subjectId || "",
        chapterId: quiz.chapterId || "",
        title: quiz.title || "",
        description: quiz.description || "",
        timeLimitMinutes: Number(quiz.timeLimitMinutes) || 15,
        totalMarks: Number(quiz.totalMarks) || 0,
        passingScore: Number(quiz.passingScore) || 50,
        startDate: toIsoDate(quiz.startDate),
        endDate: toIsoDate(quiz.endDate),
        availability: getQuizWindowStatus(quiz, now),
        questions: Array.isArray(quiz.questions)
            ? quiz.questions.map((question, index) => ({
                id: question.id || `question-${index + 1}`,
                question: question.question || "",
                options: Array.isArray(question.options) ? question.options : [],
            }))
            : [],
    };
};
