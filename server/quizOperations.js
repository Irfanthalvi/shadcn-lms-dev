import { createHash } from "node:crypto";
import {
    canStudentAccessQuiz,
    getQuizWindowStatus,
    isSupportedClass,
    toMillis,
} from "./quizPolicy.js";

const makeStableId = (prefix, value) =>
    `${prefix}_${createHash("sha256").update(value).digest("hex")}`;

const isStudentSubmission = (attempt) => attempt.attemptType !== "deadline_zero";
const SUBMISSION_GRACE_MS = 5_000;

export class QuizOperationError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export const createQuizOperations = (db, now = () => Date.now()) => {
    const quizAttempts = db.collection("quiz_attempts");

    const getPriorAttempts = (transaction, quizId, uid) =>
        transaction.get(
            quizAttempts
                .where("quizId", "==", quizId)
                .where("userId", "==", uid)
        );

    const startStudentQuiz = async ({ uid, quizId }) => {
        const quizRef = db.collection("quizzes").doc(quizId);
        const userRef = db.collection("users").doc(uid);
        const submittedAttemptRef = quizAttempts.doc(
            makeStableId("submitted", `${quizId}\0${uid}`)
        );
        const studentQuizLockRef = db
            .collection("quiz_attempt_locks")
            .doc(makeStableId("quiz_student", `${quizId}\0${uid}`));

        return db.runTransaction(async (transaction) => {
            const [quizSnapshot, userSnapshot, submittedSnapshot, lockSnapshot] = await Promise.all([
                transaction.get(quizRef),
                transaction.get(userRef),
                transaction.get(submittedAttemptRef),
                transaction.get(studentQuizLockRef),
            ]);
            if (!quizSnapshot.exists) {
                throw new QuizOperationError(404, "Quiz not found.");
            }
            if (!userSnapshot.exists) {
                throw new QuizOperationError(403, "Approved student access is required.");
            }

            const quiz = quizSnapshot.data();
            const profile = userSnapshot.data();
            const classSnapshot = await transaction.get(
                db.collection("classes").doc(quiz.classId)
            );
            const classRecord = classSnapshot.exists
                ? { id: classSnapshot.id, ...classSnapshot.data() }
                : null;
            if (!canStudentAccessQuiz(quiz, profile, classRecord)) {
                throw new QuizOperationError(403, "This quiz is not available to your class.");
            }

            const nowMillis = now();
            if (getQuizWindowStatus(quiz, nowMillis) !== "open") {
                throw new QuizOperationError(403, "This quiz is outside its allowed date window.");
            }

            const priorAttemptsSnapshot = await getPriorAttempts(
                transaction,
                quizSnapshot.id,
                uid
            );
            const priorAttempts = priorAttemptsSnapshot.docs.map((attemptDoc) =>
                attemptDoc.data()
            );
            const lock = lockSnapshot.exists ? lockSnapshot.data() : null;
            if (
                submittedSnapshot.exists ||
                lock?.status === "submitted" ||
                priorAttempts.some(isStudentSubmission)
            ) {
                throw new QuizOperationError(409, "You have already submitted this quiz.");
            }

            if (lock?.status === "in_progress") {
                const expiresAt = toMillis(lock.expiresAt);
                if (expiresAt === null || nowMillis >= expiresAt) {
                    throw new QuizOperationError(409, "The time limit for this quiz attempt has expired.");
                }
                return {
                    quizId: quizSnapshot.id,
                    startedAt: lock.startedAt,
                    expiresAt: lock.expiresAt,
                    remainingSeconds: Math.max(0, Math.ceil((expiresAt - nowMillis) / 1000)),
                };
            }
            if (lock && lock.status !== "deadline_zero") {
                throw new QuizOperationError(409, "A quiz attempt is already in progress or completed.");
            }
            if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
                throw new QuizOperationError(400, "This quiz has no questions to attempt.");
            }

            const endMillis = toMillis(quiz.endDate);
            const timeLimitSeconds = Math.ceil(
                (Number(quiz.timeLimitMinutes) || 15) * 60
            );
            if (
                endMillis === null ||
                !Number.isSafeInteger(timeLimitSeconds) ||
                timeLimitSeconds <= 0
            ) {
                throw new QuizOperationError(400, "This quiz has invalid timing settings.");
            }
            const startedAt = new Date(nowMillis);
            const expiresAt = new Date(
                Math.min(nowMillis + timeLimitSeconds * 1000, endMillis)
            );
            if (expiresAt.getTime() <= nowMillis) {
                throw new QuizOperationError(403, "This quiz is outside its allowed date window.");
            }

            const session = {
                quizId: quizSnapshot.id,
                userId: uid,
                status: "in_progress",
                startedAt,
                expiresAt,
                timeLimitSeconds,
                updatedAt: startedAt,
            };
            if (lockSnapshot.exists) {
                transaction.update(studentQuizLockRef, session);
            } else {
                transaction.create(studentQuizLockRef, session);
            }

            return {
                quizId: quizSnapshot.id,
                startedAt,
                expiresAt,
                remainingSeconds: Math.max(
                    0,
                    Math.ceil((expiresAt.getTime() - nowMillis) / 1000)
                ),
            };
        });
    };

    const submitStudentAttempt = async ({
        uid,
        email,
        quizId,
        selectedAnswers,
    }) => {
        const quizRef = db.collection("quizzes").doc(quizId);
        const userRef = db.collection("users").doc(uid);
        const submittedAttemptId = makeStableId("submitted", `${quizId}\0${uid}`);
        const submittedAttemptRef = quizAttempts.doc(submittedAttemptId);
        const studentQuizLockRef = db
            .collection("quiz_attempt_locks")
            .doc(makeStableId("quiz_student", `${quizId}\0${uid}`));
        const classRefForQuiz = (classId) => db.collection("classes").doc(classId);

        return db.runTransaction(async (transaction) => {
            const [quizSnapshot, userSnapshot, submittedSnapshot, lockSnapshot] = await Promise.all([
                transaction.get(quizRef),
                transaction.get(userRef),
                transaction.get(submittedAttemptRef),
                transaction.get(studentQuizLockRef),
            ]);

            if (!quizSnapshot.exists) {
                throw new QuizOperationError(404, "Quiz not found.");
            }
            if (!userSnapshot.exists) {
                throw new QuizOperationError(403, "Approved student access is required.");
            }

            const quiz = quizSnapshot.data();
            const profile = userSnapshot.data();
            const quizClassRef = classRefForQuiz(quiz.classId);
            const quizClassSnapshot = await transaction.get(quizClassRef);
            const classRecord = quizClassSnapshot.exists
                ? { id: quizClassSnapshot.id, ...quizClassSnapshot.data() }
                : null;

            if (!canStudentAccessQuiz(quiz, profile, classRecord)) {
                throw new QuizOperationError(403, "This quiz is not available to your class.");
            }
            if (getQuizWindowStatus(quiz, now()) !== "open") {
                throw new QuizOperationError(403, "This quiz is outside its allowed date window.");
            }
            const lock = lockSnapshot.exists ? lockSnapshot.data() : null;
            const startedAtMillis = toMillis(lock?.startedAt);
            const expiresAtMillis = toMillis(lock?.expiresAt);
            const submittedAtMillis = now();
            if (
                lock?.status !== "in_progress" ||
                startedAtMillis === null ||
                expiresAtMillis === null ||
                !Number.isSafeInteger(lock.timeLimitSeconds) ||
                submittedAtMillis > expiresAtMillis + SUBMISSION_GRACE_MS
            ) {
                throw new QuizOperationError(409, "The server-timed quiz attempt is not active.");
            }
            if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
                throw new QuizOperationError(400, "This quiz has no questions to grade.");
            }
            if (
                !selectedAnswers ||
                typeof selectedAnswers !== "object" ||
                Array.isArray(selectedAnswers)
            ) {
                throw new QuizOperationError(400, "Quiz submission data is invalid.");
            }

            const priorAttemptsSnapshot = await getPriorAttempts(
                transaction,
                quizSnapshot.id,
                uid
            );
            const priorAttempts = priorAttemptsSnapshot.docs.map((attemptDoc) => ({
                id: attemptDoc.id,
                ref: attemptDoc.ref,
                ...attemptDoc.data(),
            }));

            if (
                submittedSnapshot.exists ||
                (lockSnapshot.exists && lockSnapshot.data().status === "submitted") ||
                priorAttempts.some(isStudentSubmission)
            ) {
                throw new QuizOperationError(409, "You have already submitted this quiz.");
            }

            for (const [questionIndex, optionIndex] of Object.entries(selectedAnswers)) {
                const index = Number(questionIndex);
                if (
                    !Number.isInteger(index) ||
                    index < 0 ||
                    index >= quiz.questions.length ||
                    !Number.isInteger(optionIndex) ||
                    optionIndex < 0 ||
                    optionIndex >= (quiz.questions[index].options || []).length
                ) {
                    throw new QuizOperationError(400, "One or more selected answers are invalid.");
                }
            }

            const score = quiz.questions.reduce(
                (total, question, index) =>
                    Number(selectedAnswers[index]) === Number(question.correctAnswer)
                        ? total + 1
                        : total,
                0
            );
            const percentage = Math.round((score / quiz.questions.length) * 100);
            const submittedAt = new Date(submittedAtMillis);
            const timeTakenSeconds = Math.min(
                lock.timeLimitSeconds,
                Math.max(0, Math.floor((submittedAtMillis - startedAtMillis) / 1000))
            );
            const attempt = {
                userId: uid,
                userEmail: email || profile.email || "",
                userName: profile.name || "Student",
                quizId: quizSnapshot.id,
                quizTitle: quiz.title || "",
                chapterId: quiz.chapterId || "",
                subjectId: quiz.subjectId || "",
                classId: quiz.classId,
                score,
                totalQuestions: quiz.questions.length,
                percentage,
                passed: percentage >= (Number(quiz.passingScore) || 50),
                selectedAnswers: { ...selectedAnswers },
                submittedAt,
                timeTakenSeconds,
                autoSubmitted: submittedAtMillis >= expiresAtMillis,
                attemptType: "student_submission",
                isCurrentResult: true,
            };

            transaction.create(submittedAttemptRef, attempt);
            if (lockSnapshot.exists) {
                transaction.update(studentQuizLockRef, {
                    status: "submitted",
                    attemptId: submittedAttemptId,
                    updatedAt: submittedAt,
                });
            } else {
                transaction.create(studentQuizLockRef, {
                    quizId: quizSnapshot.id,
                    userId: uid,
                    status: "submitted",
                    attemptId: submittedAttemptId,
                    updatedAt: submittedAt,
                });
            }
            for (const priorAttempt of priorAttempts) {
                if (
                    priorAttempt.attemptType === "deadline_zero" &&
                    priorAttempt.isCurrentResult !== false
                ) {
                    transaction.update(priorAttempt.ref, {
                        isCurrentResult: false,
                        supersededAt: submittedAt,
                        supersededByAttemptId: submittedAttemptId,
                    });
                }
            }

            return {
                attemptId: submittedAttemptId,
                attempt: { ...attempt, id: submittedAttemptId },
            };
        });
    };

    const getStudentAnswerReview = async ({ uid, quizId }) => {
        const quizRef = db.collection("quizzes").doc(quizId);
        const userRef = db.collection("users").doc(uid);
        const submittedAttemptRef = quizAttempts.doc(
            makeStableId("submitted", `${quizId}\0${uid}`)
        );

        return db.runTransaction(async (transaction) => {
            const [quizSnapshot, userSnapshot, submittedSnapshot] = await Promise.all([
                transaction.get(quizRef),
                transaction.get(userRef),
                transaction.get(submittedAttemptRef),
            ]);
            if (!quizSnapshot.exists || !userSnapshot.exists) {
                throw new QuizOperationError(404, "Quiz result not found.");
            }

            const quiz = quizSnapshot.data();
            const profile = userSnapshot.data();
            const classSnapshot = await transaction.get(
                db.collection("classes").doc(quiz.classId)
            );
            const classRecord = classSnapshot.exists
                ? { id: classSnapshot.id, ...classSnapshot.data() }
                : null;
            if (!canStudentAccessQuiz(quiz, profile, classRecord)) {
                throw new QuizOperationError(403, "This quiz is not available to your class.");
            }
            if (getQuizWindowStatus(quiz, now()) !== "expired") {
                throw new QuizOperationError(403, "Answer review is available after the quiz deadline.");
            }

            let attempt = submittedSnapshot.exists
                ? submittedSnapshot.data()
                : null;
            let attemptId = submittedSnapshot.exists ? submittedSnapshot.id : null;
            if (!attempt) {
                const priorAttempts = await getPriorAttempts(
                    transaction,
                    quizSnapshot.id,
                    uid
                );
                const priorSubmission = priorAttempts.docs.find((attemptDoc) =>
                    isStudentSubmission(attemptDoc.data())
                );
                if (priorSubmission) {
                    attempt = priorSubmission.data();
                    attemptId = priorSubmission.id;
                }
            }

            if (!attempt || attempt.userId !== uid || !isStudentSubmission(attempt)) {
                throw new QuizOperationError(404, "A submitted quiz attempt was not found.");
            }
            if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
                throw new QuizOperationError(404, "Quiz answer review is unavailable.");
            }

            return { attemptId, questions: quiz.questions };
        });
    };

    const createDeadlineZero = async (quizId, uid) => {
        const quizRef = db.collection("quizzes").doc(quizId);
        const userRef = db.collection("users").doc(uid);
        const studentQuizLockRef = db
            .collection("quiz_attempt_locks")
            .doc(makeStableId("quiz_student", `${quizId}\0${uid}`));

        return db.runTransaction(async (transaction) => {
            const [quizSnapshot, userSnapshot, lockSnapshot] = await Promise.all([
                transaction.get(quizRef),
                transaction.get(userRef),
                transaction.get(studentQuizLockRef),
            ]);
            if (!quizSnapshot.exists || !userSnapshot.exists) return false;

            const quiz = quizSnapshot.data();
            const profile = userSnapshot.data();
            const classSnapshot = await transaction.get(
                db.collection("classes").doc(quiz.classId)
            );
            const classRecord = classSnapshot.exists
                ? { id: classSnapshot.id, ...classSnapshot.data() }
                : null;
            if (
                profile.role !== "student" ||
                profile.isApproved !== true ||
                !canStudentAccessQuiz(quiz, profile, classRecord)
            ) {
                return false;
            }

            const nowMillis = now();
            const deadlineMillis = toMillis(quiz.endDate);
            if (
                deadlineMillis === null ||
                deadlineMillis >= nowMillis ||
                getQuizWindowStatus(quiz, nowMillis) !== "expired"
            ) {
                return false;
            }

            const submittedAttemptId = makeStableId(
                "submitted",
                `${quizSnapshot.id}\0${uid}`
            );
            const submittedAttemptRef = quizAttempts.doc(submittedAttemptId);
            const priorAttemptsSnapshot = await getPriorAttempts(
                transaction,
                quizSnapshot.id,
                uid
            );
            const priorAttempts = priorAttemptsSnapshot.docs.map((attemptDoc) => ({
                id: attemptDoc.id,
                ref: attemptDoc.ref,
                ...attemptDoc.data(),
            }));
            const submittedSnapshot = await transaction.get(submittedAttemptRef);
            if (
                submittedSnapshot.exists ||
                (lockSnapshot.exists && lockSnapshot.data().status === "submitted") ||
                priorAttempts.some(isStudentSubmission)
            ) {
                return false;
            }

            const zeroAttemptId = makeStableId(
                "deadline_zero",
                `${quizSnapshot.id}\0${uid}\0${deadlineMillis}`
            );
            const zeroAttemptRef = quizAttempts.doc(zeroAttemptId);
            const zeroAttemptSnapshot = await transaction.get(zeroAttemptRef);
            if (zeroAttemptSnapshot.exists) return false;

            const submittedAt = new Date(deadlineMillis);
            const attempt = {
                userId: uid,
                userEmail: profile.email || "",
                userName: profile.name || "Student",
                quizId: quizSnapshot.id,
                quizTitle: quiz.title || "",
                chapterId: quiz.chapterId || "",
                subjectId: quiz.subjectId || "",
                classId: quiz.classId,
                score: 0,
                totalQuestions: Array.isArray(quiz.questions) ? quiz.questions.length : 0,
                percentage: 0,
                passed: false,
                selectedAnswers: {},
                submittedAt,
                timeTakenSeconds: 0,
                autoSubmitted: true,
                attemptType: "deadline_zero",
                deadlineAt: submittedAt,
                isCurrentResult: true,
            };

            transaction.create(zeroAttemptRef, attempt);
            const updatedLock = {
                quizId: quizSnapshot.id,
                userId: uid,
                status: "deadline_zero",
                attemptId: zeroAttemptId,
                deadlineAt: submittedAt,
                updatedAt: new Date(nowMillis),
            };
            if (lockSnapshot.exists) {
                transaction.update(studentQuizLockRef, updatedLock);
            } else {
                transaction.create(studentQuizLockRef, updatedLock);
            }
            for (const priorAttempt of priorAttempts) {
                if (
                    priorAttempt.attemptType === "deadline_zero" &&
                    priorAttempt.isCurrentResult !== false
                ) {
                    transaction.update(priorAttempt.ref, {
                        isCurrentResult: false,
                        supersededAt: new Date(nowMillis),
                        supersededByAttemptId: zeroAttemptId,
                    });
                }
            }

            return true;
        });
    };

    const processExpiredQuizDeadlines = async () => {
        const quizSnapshot = await db.collection("quizzes").get();
        let zeroResultsCreated = 0;
        let eligibleQuizzes = 0;

        for (const quizDoc of quizSnapshot.docs) {
            const quiz = quizDoc.data();
            const deadline = toMillis(quiz.endDate);
            if (
                deadline === null ||
                deadline >= now() ||
                getQuizWindowStatus(quiz, now()) !== "expired" ||
                typeof quiz.classId !== "string" ||
                quiz.classId.length === 0
            ) {
                continue;
            }

            eligibleQuizzes += 1;
            const classSnapshot = await db
                .collection("classes")
                .doc(quiz.classId)
                .get();
            if (
                !classSnapshot.exists ||
                !isSupportedClass({ id: classSnapshot.id, ...classSnapshot.data() })
            ) {
                continue;
            }

            const studentsSnapshot = await db
                .collection("users")
                .where("classId", "==", quiz.classId)
                .get();
            for (const studentDoc of studentsSnapshot.docs) {
                const student = studentDoc.data();
                if (student.role !== "student" || student.isApproved !== true) continue;

                if (await createDeadlineZero(quizDoc.id, studentDoc.id)) {
                    zeroResultsCreated += 1;
                }
            }
        }

        return { eligibleQuizzes, zeroResultsCreated };
    };

    return {
        startStudentQuiz,
        submitStudentAttempt,
        getStudentAnswerReview,
        processExpiredQuizDeadlines,
    };
};
