export const buildQuizAttemptResponse = ({ attemptId, attempt }) => ({
    attemptId,
    attempt,
});

export const buildAnswerReviewResponse = ({ questions }) => ({
    answerReview: {
        correctAnswers: questions.map((question) => Number(question.correctAnswer)),
        explanations: questions.map((question) => question.explanation || ""),
    },
});

export const getStudyMaterialsForProfile = (materials, profile, classes) => {
    if (profile?.isApproved !== true) return null;
    if (profile.role === "admin") {
        return materials.map((material) => {
            const classRecord = classes.find(
                (item) => String(item.grade) === material.classId
            );
            return classRecord ? { ...material, classId: classRecord.id } : material;
        });
    }

    if (profile.role !== "student" || typeof profile.classId !== "string" || !profile.classId) {
        return null;
    }

    const classRecord = classes.find((item) => item.id === profile.classId);
    if (!classRecord) return null;

    return materials
        .filter((material) => String(classRecord.grade) === material.classId)
        .map((material) => ({ ...material, classId: classRecord.id }));
};
