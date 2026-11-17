import assert from "node:assert/strict";
import test from "node:test";
import { createQuizOperations, QuizOperationError } from "./quizOperations.js";
import {
    buildAnswerReviewResponse,
    buildQuizAttemptResponse,
} from "./securityHelpers.js";
import {
    canStudentAccessQuiz,
    getQuizWindowStatus,
    sanitizeQuizForStudent,
} from "./quizPolicy.js";

class FakeDocumentSnapshot {
    constructor(ref, data) {
        this.ref = ref;
        this.id = ref.id;
        this.exists = data !== undefined;
        this.value = data;
    }

    data() {
        return this.value;
    }
}

class FakeQuerySnapshot {
    constructor(docs) {
        this.docs = docs;
    }
}

class FakeDocumentReference {
    constructor(db, collectionName, id) {
        this.db = db;
        this.collectionName = collectionName;
        this.id = id;
    }

    get path() {
        return `${this.collectionName}/${this.id}`;
    }

    get() {
        return Promise.resolve(
            new FakeDocumentSnapshot(this, this.db.read(this.collectionName, this.id))
        );
    }
}

class FakeQuery {
    constructor(db, collectionName, filters = []) {
        this.db = db;
        this.collectionName = collectionName;
        this.filters = filters;
    }

    where(field, operator, value) {
        assert.equal(operator, "==");
        return new FakeQuery(this.db, this.collectionName, [
            ...this.filters,
            [field, value],
        ]);
    }

    doc(id) {
        return new FakeDocumentReference(this.db, this.collectionName, id);
    }

    async get() {
        const documents = this.db.entries(this.collectionName)
            .filter(([, data]) =>
                this.filters.every(([field, value]) => data[field] === value)
            )
            .map(([id, data]) =>
                new FakeDocumentSnapshot(this.doc(id), data)
            );
        return new FakeQuerySnapshot(documents);
    }
}

class FakeTransaction {
    constructor(db) {
        this.db = db;
        this.writes = [];
    }

    async get(refOrQuery) {
        if (refOrQuery instanceof FakeDocumentReference) {
            return new FakeDocumentSnapshot(
                refOrQuery,
                this.db.read(refOrQuery.collectionName, refOrQuery.id)
            );
        }
        return refOrQuery.get();
    }

    create(ref, value) {
        this.writes.push({ type: "create", ref, value: structuredClone(value) });
    }

    update(ref, value) {
        this.writes.push({ type: "update", ref, value: structuredClone(value) });
    }

    commit() {
        for (const write of this.writes) {
            const existing = this.db.read(write.ref.collectionName, write.ref.id);
            if (write.type === "create" && existing !== undefined) {
                throw new Error("Document already exists.");
            }
            if (write.type === "update" && existing === undefined) {
                throw new Error("Document does not exist.");
            }
        }
        for (const write of this.writes) {
            if (write.type === "create") {
                this.db.write(write.ref.collectionName, write.ref.id, write.value);
            } else {
                this.db.write(write.ref.collectionName, write.ref.id, {
                    ...this.db.read(write.ref.collectionName, write.ref.id),
                    ...write.value,
                });
            }
        }
    }
}

class FakeFirestore {
    constructor() {
        this.collections = new Map();
        this.transactionTail = Promise.resolve();
    }

    collection(name) {
        return new FakeQuery(this, name);
    }

    read(collectionName, id) {
        return this.collections.get(collectionName)?.get(id);
    }

    write(collectionName, id, value) {
        if (!this.collections.has(collectionName)) {
            this.collections.set(collectionName, new Map());
        }
        this.collections.get(collectionName).set(id, structuredClone(value));
    }

    seed(collectionName, id, value) {
        this.write(collectionName, id, value);
    }

    entries(collectionName) {
        return [...(this.collections.get(collectionName) || new Map()).entries()];
    }

    async runTransaction(callback) {
        const previous = this.transactionTail;
        let release;
        this.transactionTail = new Promise((resolve) => {
            release = resolve;
        });
        await previous;
        try {
            const transaction = new FakeTransaction(this);
            const result = await callback(transaction);
            transaction.commit();
            return result;
        } finally {
            release();
        }
    }
}

const now = Date.parse("2026-11-14T12:00:00.000Z");
const makeQuiz = (overrides = {}) => ({
    classId: "class-8",
    subjectId: "subject-8",
    chapterId: "chapter-8",
    title: "Test Quiz",
    timeLimitMinutes: 10,
    passingScore: 50,
    startDate: new Date(now - 60_000),
    endDate: new Date(now + 60_000),
    questions: [
        { id: "q1", options: ["a", "b"], correctAnswer: 1, explanation: "Answer B" },
        { id: "q2", options: ["a", "b"], correctAnswer: 0, explanation: "Answer A" },
    ],
    ...overrides,
});

const makeStudent = (classId = "class-8", overrides = {}) => ({
    role: "student",
    isApproved: true,
    classId,
    name: `Student ${classId}`,
    email: `${classId}@example.test`,
    ...overrides,
});

const setup = ({ quiz = makeQuiz(), students = { student1: makeStudent() }, clock = () => now } = {}) => {
    const db = new FakeFirestore();
    db.seed("quizzes", "quiz1", quiz);
    db.seed("classes", "class-8", { grade: 8 });
    db.seed("classes", "class-9", { grade: 9 });
    db.seed("classes", "class-10", { grade: 10 });
    db.seed("classes", "class-11", { grade: 11 });
    db.seed("classes", "class-12", { grade: 12 });
    for (const [uid, student] of Object.entries(students)) {
        db.seed("users", uid, student);
    }
    return { db, operations: createQuizOperations(db, clock) };
};

const submit = async (operations, uid = "student1", answers = { 0: 1, 1: 0 }) => {
    await operations.startStudentQuiz({ uid, quizId: "quiz1" });
    return operations.submitStudentAttempt({
        uid,
        email: `${uid}@example.test`,
        quizId: "quiz1",
        selectedAnswers: answers,
        timeTakenSeconds: 30,
    });
};

test("class checks accept only the verified student's exact supported class", async () => {
    for (let grade = 8; grade <= 12; grade += 1) {
        const classId = `class-${grade}`;
        assert.equal(
            canStudentAccessQuiz(
                { classId },
                makeStudent(classId),
                { id: classId, grade }
            ),
            true
        );
        assert.equal(
            canStudentAccessQuiz(
                { classId },
                makeStudent(`class-${grade === 12 ? 8 : grade + 1}`),
                { id: classId, grade }
            ),
            false
        );
        const { operations } = setup({
            quiz: makeQuiz({ classId }),
            students: { [`student${grade}`]: makeStudent(classId) },
        });
        await operations.startStudentQuiz({ uid: `student${grade}`, quizId: "quiz1" });
        const result = await operations.submitStudentAttempt({
            uid: `student${grade}`,
            email: "student@example.test",
            quizId: "quiz1",
            selectedAnswers: { 0: 1, 1: 0 },
            timeTakenSeconds: 30,
        });
        assert.equal(result.attempt.classId, classId);
    }
});

test("quiz windows require a valid start and end and enforce both boundaries", () => {
    const start = new Date(now);
    const end = new Date(now + 10_000);
    const quiz = makeQuiz({ startDate: start, endDate: end });
    assert.equal(getQuizWindowStatus(quiz, now - 1), "upcoming");
    assert.equal(getQuizWindowStatus(quiz, now), "open");
    assert.equal(getQuizWindowStatus(quiz, now + 10_001), "expired");
    assert.equal(getQuizWindowStatus(makeQuiz({ startDate: null }), now), "unscheduled");
});

test("student quiz serialization strips answer keys and cross-class quizzes", () => {
    const student = makeStudent("class-8");
    const classRecord = { id: "class-8", grade: 8 };
    const safeQuiz = sanitizeQuizForStudent(
        makeQuiz(),
        "quiz1",
        student,
        classRecord,
        now
    );

    assert.deepEqual(Object.keys(safeQuiz.questions[0]).sort(), [
        "id",
        "options",
        "question",
    ]);
    assert.equal(JSON.stringify(safeQuiz).includes("correctAnswer"), false);
    assert.equal(JSON.stringify(safeQuiz).includes("explanation"), false);
    assert.equal(
        sanitizeQuizForStudent(
            makeQuiz({ classId: "class-9" }),
            "quiz1",
            student,
            classRecord,
            now
        ),
        null
    );
});

test("server start fixes the timer and repeated start requests cannot reset it", async () => {
    let clock = now;
    const { operations } = setup({
        quiz: makeQuiz({
            timeLimitMinutes: 1,
            endDate: new Date(now + 5 * 60_000),
        }),
        clock: () => clock,
    });

    const firstSession = await operations.startStudentQuiz({
        uid: "student1",
        quizId: "quiz1",
    });
    clock = now + 20_000;
    const resumedSession = await operations.startStudentQuiz({
        uid: "student1",
        quizId: "quiz1",
    });
    assert.equal(resumedSession.startedAt.getTime(), firstSession.startedAt.getTime());
    assert.equal(resumedSession.remainingSeconds, 40);

    const result = await operations.submitStudentAttempt({
        uid: "student1",
        email: "student1@example.test",
        quizId: "quiz1",
        selectedAnswers: { 0: 1, 1: 0 },
        timeTakenSeconds: 100_000,
    });
    assert.equal(result.attempt.timeTakenSeconds, 20);
});

test("server rejects submissions without a start or after the attempt timer expires", async () => {
    let clock = now;
    const { operations } = setup({
        quiz: makeQuiz({
            timeLimitMinutes: 1,
            endDate: new Date(now + 5 * 60_000),
        }),
        clock: () => clock,
    });

    await assert.rejects(
        operations.submitStudentAttempt({
            uid: "student1",
            email: "student1@example.test",
            quizId: "quiz1",
            selectedAnswers: { 0: 1, 1: 0 },
        }),
        (error) => error instanceof QuizOperationError && error.status === 409
    );
    await operations.startStudentQuiz({ uid: "student1", quizId: "quiz1" });
    clock = now + 66_000;
    await assert.rejects(
        operations.startStudentQuiz({ uid: "student1", quizId: "quiz1" }),
        (error) => error instanceof QuizOperationError && error.status === 409
    );
    await assert.rejects(
        operations.submitStudentAttempt({
            uid: "student1",
            email: "student1@example.test",
            quizId: "quiz1",
            selectedAnswers: { 0: 1, 1: 0 },
        }),
        (error) => error instanceof QuizOperationError && error.status === 409
    );
});

test("empty submissions do not reveal answers until the latest quiz deadline passes", async () => {
    let clock = now;
    const { operations } = setup({
        quiz: makeQuiz({ endDate: new Date(now + 60_000) }),
        students: {
            student1: makeStudent("class-8"),
            student2: makeStudent("class-8"),
        },
        clock: () => clock,
    });
    const submission = await submit(operations, "student1", {});
    const submissionResponse = buildQuizAttemptResponse(submission);
    assert.equal(Object.hasOwn(submissionResponse, "answerReview"), false);
    assert.equal(JSON.stringify(submissionResponse).includes("correctAnswers"), false);

    await assert.rejects(
        operations.getStudentAnswerReview({ uid: "student1", quizId: "quiz1" }),
        (error) => error instanceof QuizOperationError && error.status === 403
    );
    clock = now + 60_001;
    const review = await operations.getStudentAnswerReview({
        uid: "student1",
        quizId: "quiz1",
    });
    assert.deepEqual(buildAnswerReviewResponse(review).answerReview.correctAnswers, [1, 0]);
    await assert.rejects(
        operations.getStudentAnswerReview({ uid: "student2", quizId: "quiz1" }),
        (error) => error instanceof QuizOperationError && error.status === 404
    );
});

test("submission is server-graded and rejects cross-class, unapproved, or out-of-window users", async () => {
    const { operations } = setup({
        students: {
            student1: makeStudent(),
            student9: makeStudent("class-9"),
            pending: makeStudent("class-8", { isApproved: false }),
        },
    });

    await operations.startStudentQuiz({ uid: "student1", quizId: "quiz1" });
    const accepted = await operations.submitStudentAttempt({
        uid: "student1",
        email: "student1@example.test",
        quizId: "quiz1",
        selectedAnswers: { 0: 1, 1: 0 },
        timeTakenSeconds: 30,
        userId: "student9",
        classId: "class-9",
        score: 0,
        percentage: 0,
        passed: false,
    });
    assert.equal(accepted.attempt.score, 2);
    assert.equal(accepted.attempt.userId, "student1");
    assert.equal(accepted.attempt.classId, "class-8");
    assert.equal(accepted.attempt.percentage, 100);
    assert.equal(accepted.attempt.passed, true);
    assert.equal(Object.hasOwn(accepted, "questions"), false);
    await assert.rejects(submit(operations, "student9"), (error) => error.status === 403);
    await assert.rejects(submit(operations, "pending"), (error) => error.status === 403);

    const beforeStart = setup({
        quiz: makeQuiz({ startDate: new Date(now + 1), endDate: new Date(now + 60_000) }),
    });
    await assert.rejects(
        submit(beforeStart.operations),
        (error) => error instanceof QuizOperationError && error.status === 403
    );
    const afterEnd = setup({
        quiz: makeQuiz({ startDate: new Date(now - 60_000), endDate: new Date(now - 1) }),
    });
    await assert.rejects(submit(afterEnd.operations), (error) => error.status === 403);
});

test("extending the deadline before expiry prevents a premature zero result", async () => {
    let clock = now;
    const { db, operations } = setup({
        quiz: makeQuiz({ endDate: new Date(now + 1) }),
        clock: () => clock,
    });
    assert.equal((await operations.processExpiredQuizDeadlines()).zeroResultsCreated, 0);

    db.write("quizzes", "quiz1", makeQuiz({ endDate: new Date(now + 60_000) }));
    clock = now + 2;
    assert.equal((await operations.processExpiredQuizDeadlines()).zeroResultsCreated, 0);
    assert.equal(db.entries("quiz_attempts").length, 0);
});

test("one successful submission is enforced under sequential and concurrent requests", async () => {
    const { db, operations } = setup();
    const results = await Promise.allSettled([
        submit(operations),
        submit(operations),
    ]);

    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(results.filter((result) => result.status === "rejected").length, 1);
    assert.equal(db.entries("quiz_attempts").length, 1);
    assert.equal(db.entries("quiz_attempt_locks").length, 1);
    await assert.rejects(submit(operations), (error) => error.status === 409);
});

test("latest deadline controls automatic zeros and repeated processing is idempotent", async () => {
    let clock = now;
    const { db, operations } = setup({
        quiz: makeQuiz({ endDate: new Date(now - 1) }),
        students: {
            student1: makeStudent("class-8"),
            student9: makeStudent("class-9"),
            pending: makeStudent("class-8", { isApproved: false }),
        },
        clock: () => clock,
    });

    const first = await operations.processExpiredQuizDeadlines();
    const second = await operations.processExpiredQuizDeadlines();
    assert.equal(first.zeroResultsCreated, 1);
    assert.equal(second.zeroResultsCreated, 0);
    assert.equal(db.entries("quiz_attempts").length, 1);

    db.write("quizzes", "quiz1", makeQuiz({ endDate: new Date(now + 60_000) }));
    clock = now + 1;
    const beforeLatestDeadline = await operations.processExpiredQuizDeadlines();
    assert.equal(beforeLatestDeadline.zeroResultsCreated, 0);
    assert.equal(db.entries("quiz_attempts").length, 1);
});

test("extension after zero preserves history and permits one successful submission", async () => {
    let clock = now;
    const { db, operations } = setup({
        quiz: makeQuiz({ endDate: new Date(now - 1) }),
        clock: () => clock,
    });
    await operations.processExpiredQuizDeadlines();
    const previousZero = db.entries("quiz_attempts")[0][1];
    assert.equal(previousZero.score, 0);

    db.write("quizzes", "quiz1", makeQuiz({ endDate: new Date(now + 60_000) }));
    clock = now + 1;
    const actualAttempt = await submit(operations);
    assert.equal(actualAttempt.attempt.score, 2);

    const attempts = db.entries("quiz_attempts");
    const zero = attempts.find(([, attempt]) => attempt.attemptType === "deadline_zero")[1];
    const [actualId, actual] = attempts.find(
        ([, attempt]) => attempt.attemptType === "student_submission"
    );
    assert.equal(zero.isCurrentResult, false);
    assert.equal(zero.supersededByAttemptId, actualId);
    assert.equal(actual.score, 2);

    clock = now + 120_000;
    db.write("quizzes", "quiz1", makeQuiz({ endDate: new Date(now + 60_000) }));
    const afterExtensionExpiry = await operations.processExpiredQuizDeadlines();
    assert.equal(afterExtensionExpiry.zeroResultsCreated, 0);
    assert.equal(actual.score, 2);
    assert.equal(db.entries("quiz_attempts").length, 2);
});

test("an unsubmitted student receives a new current zero after an extended deadline", async () => {
    let clock = now;
    const { db, operations } = setup({
        quiz: makeQuiz({ endDate: new Date(now - 1) }),
        clock: () => clock,
    });
    await operations.processExpiredQuizDeadlines();
    const firstZeroId = db.entries("quiz_attempts")[0][0];

    db.write("quizzes", "quiz1", makeQuiz({ endDate: new Date(now + 60_000) }));
    clock = now + 1;
    assert.equal((await operations.processExpiredQuizDeadlines()).zeroResultsCreated, 0);

    clock = now + 120_000;
    assert.equal((await operations.processExpiredQuizDeadlines()).zeroResultsCreated, 1);
    const attempts = db.entries("quiz_attempts");
    assert.equal(attempts.length, 2);
    assert.equal(db.read("quiz_attempts", firstZeroId).isCurrentResult, false);
    assert.equal(attempts.filter(([, attempt]) => attempt.isCurrentResult).length, 1);
});
