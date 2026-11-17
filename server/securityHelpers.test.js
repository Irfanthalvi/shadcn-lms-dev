import assert from "node:assert/strict";
import test from "node:test";
import {
    buildAnswerReviewResponse,
    buildQuizAttemptResponse,
    getStudyMaterialsForProfile,
} from "./securityHelpers.js";
import { studyMaterials } from "./studyMaterials.js";

const quizQuestions = [
    { correctAnswer: 1, explanation: "First explanation." },
    { correctAnswer: 0, explanation: "Second explanation." },
];

test("quiz submission responses omit answer review until a separate authorized release", () => {
    const response = buildQuizAttemptResponse({
        attemptId: "attempt",
        attempt: { selectedAnswers: { 0: 1, 1: 0 } },
    });

    assert.equal(Object.hasOwn(response, "answerReview"), false);
    assert.equal(JSON.stringify(response).includes("First explanation."), false);
});

test("released answer review contains only the answer indices and explanations", () => {
    const response = buildAnswerReviewResponse({ questions: quizQuestions });

    assert.deepEqual(response.answerReview.correctAnswers, [1, 0]);
    assert.deepEqual(response.answerReview.explanations, [
        "First explanation.",
        "Second explanation.",
    ]);
});

test("student material access is limited to the approved profile class", () => {
    assert.deepEqual(
        getStudyMaterialsForProfile(studyMaterials, {
            role: "student",
            isApproved: true,
            classId: "class-nine-doc",
        }, [
            { id: "class-eight-doc", grade: 8 },
            { id: "class-nine-doc", grade: 9 },
        ]),
        [{ ...studyMaterials[3], classId: "class-nine-doc" }]
    );
    assert.equal(
        getStudyMaterialsForProfile(studyMaterials, {
            role: "student",
            isApproved: false,
            classId: "class-nine-doc",
        }, [{ id: "class-nine-doc", grade: 9 }]),
        null
    );
});

test("approved Admin material access includes all classes", () => {
    assert.deepEqual(
        getStudyMaterialsForProfile(studyMaterials, {
            role: "admin",
            isApproved: true,
        }, [
            { id: "class-eight-doc", grade: 8 },
            { id: "class-nine-doc", grade: 9 },
            { id: "class-ten-doc", grade: 10 },
            { id: "class-eleven-doc", grade: 11 },
            { id: "class-twelve-doc", grade: 12 },
        ]),
        studyMaterials.map((material, index) => ({
            ...material,
            classId: `class-${["twelve", "eleven", "ten", "nine", "eight"][index]}-doc`,
        }))
    );
});
