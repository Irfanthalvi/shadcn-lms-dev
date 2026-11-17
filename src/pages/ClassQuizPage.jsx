import React, { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useLms } from "@/context/LmsContext";
import { useAuth } from "@/context/AuthContext";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  PlayCircle,
  Clock,
  Trophy,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ShieldAlert,
  HelpCircle,
  BookOpen,
  Flag,
  Send,
  Sparkles,
  Check,
  X,
  Eye,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import toast from "react-hot-toast";
import {
  getQuizWindowStatus,
  hasStudentSubmitted,
  toDateTimeLocalValue,
  toIsoDateTime,
} from "@/lib/quizSchedule";

const normalizeId = (value) =>
  value === undefined || value === null ? "" : String(value).trim();

const normalizeValue = (value) =>
  String(value ?? "").trim().toLowerCase();

const isAllOption = (value) =>
  ["all", "any", "all-groups", "all-mediums", "*"].includes(
    normalizeValue(value)
  );

const getProfileValue = (profile, keys) => {
  for (const key of keys) {
    const value = profile?.[key];

    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }

  return "";
};

const matchesStudentValue = (contentValue, studentValue) => {
  if (!contentValue || isAllOption(contentValue)) return true;
  if (!studentValue) return false;

  return normalizeValue(contentValue) === normalizeValue(studentValue);
};

const createQuestion = (index = 1) => ({
  id: `q_${Date.now()}_${index}`,
  question: "",
  options: ["", "", "", ""],
  correctAnswer: 0,
  explanation: "",
});

export default function ClassQuizPage() {
  const { classId, subjectId, chapterId, bookId } = useParams();
  const navigate = useNavigate();

  const {
    classes = [],
    subjects = [],
    chapters = [],
    quizzes = [],
    addQuiz,
    updateQuiz,
    deleteQuiz,
    startQuizAttempt,
    submitQuizAttempt,
    getQuizAnswerReview,
    studentAttempts = [],
    loadingLms,
  } = useLms();

  const { user, userProfile, isAdmin } = useAuth();

  const studentClassId = normalizeId(
    getProfileValue(userProfile, ["classId", "admissionClassId"])
  );

  const studentBoardId = normalizeId(
    getProfileValue(userProfile, ["boardId", "admissionBoardId"])
  );

  const studentGroupId = normalizeId(
    getProfileValue(userProfile, ["groupId", "academicGroupId", "group"])
  );

  const studentMedium = normalizeId(
    getProfileValue(userProfile, ["medium", "studyMedium"])
  );

  const currentClass = useMemo(
    () => classes.find((item) => normalizeId(item.id) === normalizeId(classId)),
    [classes, classId]
  );

  const currentSubject = useMemo(
    () =>
      subjects.find(
        (item) =>
          normalizeId(item.id) === normalizeId(subjectId) &&
          normalizeId(item.classId) === normalizeId(classId)
      ),
    [subjects, subjectId, classId]
  );

  const currentChapter = useMemo(
    () =>
      chapters.find(
        (item) =>
          normalizeId(item.id) === normalizeId(chapterId) &&
          normalizeId(item.classId) === normalizeId(classId) &&
          normalizeId(item.subjectId) === normalizeId(subjectId)
      ),
    [chapters, chapterId, classId, subjectId]
  );

  const hasStudentClassAccess =
    isAdmin ||
    Boolean(
      studentClassId &&
        normalizeId(classId) &&
        studentClassId === normalizeId(classId)
    );

  const hasValidRoute = Boolean(
    currentClass && currentSubject && currentChapter
  );

  const hasStudentCurriculumAccess = useMemo(() => {
    if (isAdmin) return true;

    if (!currentClass || !currentSubject || !currentChapter) {
      return false;
    }

    const contentBoardId =
      currentChapter.boardId ||
      currentSubject.boardId ||
      currentClass.boardId ||
      "";

    const contentGroupId =
      currentChapter.groupId ||
      currentSubject.groupId ||
      currentClass.groupId ||
      "";

    const contentMedium =
      currentChapter.medium ||
      currentSubject.medium ||
      currentClass.medium ||
      "";

    if (!matchesStudentValue(contentBoardId, studentBoardId)) {
      return false;
    }

    if (!matchesStudentValue(contentGroupId, studentGroupId)) {
      return false;
    }

    if (!matchesStudentValue(contentMedium, studentMedium)) {
      return false;
    }

    return true;
  }, [
    isAdmin,
    currentClass,
    currentSubject,
    currentChapter,
    studentBoardId,
    studentGroupId,
    studentMedium,
  ]);

  useEffect(() => {
    if (loadingLms || isAdmin) return;

    if (!user || !studentClassId) {
      toast.error(
        "Your admission class is not available. Please contact your administrator."
      );
      navigate("/classes", { replace: true });
      return;
    }

    if (normalizeId(classId) !== studentClassId) {
      toast.error("You can only access quizzes for your enrolled class.");
      navigate(`/classes/${studentClassId}/subjects`, { replace: true });
    }
  }, [loadingLms, isAdmin, user, studentClassId, classId, navigate]);

  const chapterQuizzes = useMemo(() => {
    if (!currentClass || !currentSubject || !currentChapter) {
      return [];
    }

    return quizzes.filter((quiz) => {
      const belongsToRoute =
        normalizeId(quiz.classId) === normalizeId(classId) &&
        normalizeId(quiz.subjectId) === normalizeId(subjectId) &&
        normalizeId(quiz.chapterId) === normalizeId(chapterId);

      if (!belongsToRoute) return false;

      if (
        bookId &&
        quiz.bookId &&
        normalizeId(quiz.bookId) !== normalizeId(bookId)
      ) {
        return false;
      }

      if (isAdmin) return true;

      const boardId =
        quiz.boardId ||
        currentChapter.boardId ||
        currentSubject.boardId ||
        currentClass.boardId ||
        "";

      const groupId =
        quiz.groupId ||
        currentChapter.groupId ||
        currentSubject.groupId ||
        currentClass.groupId ||
        "";

      const medium =
        quiz.medium ||
        currentChapter.medium ||
        currentSubject.medium ||
        currentClass.medium ||
        "";

      return (
        matchesStudentValue(boardId, studentBoardId) &&
        matchesStudentValue(groupId, studentGroupId) &&
        matchesStudentValue(medium, studentMedium)
      );
    });
  }, [
    quizzes,
    classId,
    subjectId,
    chapterId,
    bookId,
    currentClass,
    currentSubject,
    currentChapter,
    isAdmin,
    studentBoardId,
    studentGroupId,
    studentMedium,
  ]);

  // Admin quiz form
  const [isQuizModalOpen, setIsQuizModalOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false);

  const [quizForm, setQuizForm] = useState({
    title: "",
    description: "",
    timeLimitMinutes: 15,
    passingScore: 50,
    startDate: "",
    endDate: "",
    questions: [createQuestion()],
  });

  // Student quiz state
  const [preQuizModal, setPreQuizModal] = useState(null);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [markedForReview, setMarkedForReview] = useState({});
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [quizResult, setQuizResult] = useState(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [showAnswerReview, setShowAnswerReview] = useState(false);
  const [isLoadingAnswerReview, setIsLoadingAnswerReview] = useState(false);
  const [isSubmittingAttempt, setIsSubmittingAttempt] = useState(false);

  const timerRef = useRef(null);
  const submissionLockRef = useRef(false);
  const selectedAnswersRef = useRef({});

  useEffect(() => {
    selectedAnswersRef.current = selectedAnswers;
  }, [selectedAnswers]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  const openAddQuizModal = () => {
    if (!isAdmin) return;

    setEditingQuiz(null);

    setQuizForm({
      title: `${currentChapter?.title || "Chapter"} Assessment Quiz`,
      description: "",
      timeLimitMinutes: 15,
      passingScore: 50,
      startDate: "",
      endDate: "",
      questions: [createQuestion()],
    });

    setIsQuizModalOpen(true);
  };

  const openEditQuizModal = (quiz, event) => {
    event?.stopPropagation();

    if (!isAdmin) return;

    setEditingQuiz(quiz);

    setQuizForm({
      title: quiz.title || "",
      description: quiz.description || "",
      timeLimitMinutes: quiz.timeLimitMinutes || 15,
      passingScore: quiz.passingScore ?? 50,
      startDate: toDateTimeLocalValue(quiz.startDate),
      endDate: toDateTimeLocalValue(quiz.endDate),
      questions:
        Array.isArray(quiz.questions) && quiz.questions.length
          ? quiz.questions.map((question, index) => ({
              ...question,
              id: question.id || `q_${Date.now()}_${index}`,
              options: Array.isArray(question.options)
                ? [...question.options]
                : ["", "", "", ""],
            }))
          : [createQuestion()],
    });

    setIsQuizModalOpen(true);
  };

  const handleDeleteQuiz = async (quizId, quizTitle, event) => {
    event?.stopPropagation();

    if (!isAdmin) return;

    if (!window.confirm(`Are you sure you want to delete "${quizTitle}"?`)) {
      return;
    }

    try {
      await deleteQuiz(quizId);
      toast.success("Quiz deleted successfully.");
    } catch (error) {
      console.error("Could not delete quiz:", error);
      toast.error(error?.message || "Could not delete quiz.");
    }
  };

  const addQuestionField = () => {
    setQuizForm((previous) => ({
      ...previous,
      questions: [
        ...previous.questions,
        createQuestion(previous.questions.length + 1),
      ],
    }));
  };

  const removeQuestionField = (index) => {
    setQuizForm((previous) => {
      if (previous.questions.length <= 1) {
        toast.error("A quiz must have at least one question.");
        return previous;
      }

      return {
        ...previous,
        questions: previous.questions.filter((_, i) => i !== index),
      };
    });
  };

  const updateQuestionField = (index, field, value) => {
    setQuizForm((previous) => ({
      ...previous,
      questions: previous.questions.map((question, i) =>
        i === index ? { ...question, [field]: value } : question
      ),
    }));
  };

  const updateOptionText = (questionIndex, optionIndex, value) => {
    setQuizForm((previous) => ({
      ...previous,
      questions: previous.questions.map((question, index) =>
        index === questionIndex
          ? {
              ...question,
              options: question.options.map((option, optionIndexInArray) =>
                optionIndexInArray === optionIndex ? value : option
              ),
            }
          : question
      ),
    }));
  };

  const updateCorrectAnswer = (questionIndex, value) => {
    updateQuestionField(questionIndex, "correctAnswer", Number(value));
  };

  const handleSaveQuiz = async (event) => {
    event?.preventDefault();

    if (!isAdmin || !currentClass || !currentSubject || !currentChapter) {
      toast.error("You are not allowed to create a quiz here.");
      return;
    }

    const questions = quizForm.questions || [];
    const title = quizForm.title.trim();
    const timeLimit = Number(quizForm.timeLimitMinutes);
    const passingScore = Number(quizForm.passingScore);

    if (!title) {
      toast.error("Please enter quiz title.");
      return;
    }

    if (!Number.isInteger(timeLimit) || timeLimit < 1 || timeLimit > 180) {
      toast.error("Time limit must be between 1 and 180 minutes.");
      return;
    }

    if (
      !Number.isFinite(passingScore) ||
      passingScore < 0 ||
      passingScore > 100
    ) {
      toast.error("Passing score must be between 0 and 100.");
      return;
    }

    if (!questions.length) {
      toast.error("Please add at least one question.");
      return;
    }

    const invalidQuestion = questions.some((question) => {
      const options = question.options || [];
      const correctAnswer = Number(question.correctAnswer);

      return (
        !question.question?.trim() ||
        options.length !== 4 ||
        options.some((option) => !String(option).trim()) ||
        !Number.isInteger(correctAnswer) ||
        correctAnswer < 0 ||
        correctAnswer > 3
      );
    });

    if (invalidQuestion) {
      toast.error("Please complete every question and its four options.");
      return;
    }

    const startDate = toIsoDateTime(quizForm.startDate);
    const endDate = toIsoDateTime(quizForm.endDate);

    if (
      startDate &&
      endDate &&
      new Date(startDate).getTime() >= new Date(endDate).getTime()
    ) {
      toast.error("End date must be after start date.");
      return;
    }

    const payload = {
      title,
      description: quizForm.description.trim(),
      timeLimitMinutes: timeLimit,
      totalMarks: questions.length,
      passingScore,
      startDate,
      endDate,
      questions,

      classId: normalizeId(classId),
      subjectId: normalizeId(subjectId),
      chapterId: normalizeId(chapterId),
      bookId: normalizeId(bookId || editingQuiz?.bookId || ""),

      boardId:
        currentChapter.boardId ||
        currentSubject.boardId ||
        currentClass.boardId ||
        editingQuiz?.boardId ||
        "",

      groupId:
        currentChapter.groupId ||
        currentSubject.groupId ||
        currentClass.groupId ||
        editingQuiz?.groupId ||
        "",

      medium:
        currentChapter.medium ||
        currentSubject.medium ||
        currentClass.medium ||
        editingQuiz?.medium ||
        "",
    };

    setIsSubmittingQuiz(true);

    try {
      if (editingQuiz) {
        await updateQuiz(editingQuiz.id, payload);
        toast.success("Quiz updated successfully.");
      } else {
        await addQuiz(payload);
        toast.success("Quiz created successfully.");
      }

      setIsQuizModalOpen(false);
      setEditingQuiz(null);
    } catch (error) {
      console.error("Could not save quiz:", error);
      toast.error(error?.message || "Could not save the quiz.");
    } finally {
      setIsSubmittingQuiz(false);
    }
  };

  const getUserAttempt = (quizId) =>
    studentAttempts.find(
      (attempt) =>
        normalizeId(attempt.quizId) === normalizeId(quizId) &&
        normalizeId(attempt.userId) === normalizeId(user?.uid)
    );

  const hasUserSubmitted = (quiz) =>
    Boolean(
      quiz.hasSubmitted ||
        hasStudentSubmitted(studentAttempts, quiz.id, user?.uid)
    );

  const handleInitiateQuiz = (quiz) => {
    if (isAdmin) {
      toast.error("Admin accounts cannot submit student quiz attempts.");
      return;
    }

    if (
      !user ||
      !hasStudentClassAccess ||
      !hasStudentCurriculumAccess
    ) {
      toast.error("You do not have access to this quiz.");
      return;
    }

    const hasSubmitted = hasUserSubmitted(quiz);
    const availability = getQuizWindowStatus(quiz);

    if (availability !== "open" || hasSubmitted) {
      toast.error(
        hasSubmitted
          ? "You have already submitted this quiz."
          : availability === "upcoming"
            ? "This quiz has not started yet."
            : availability === "expired"
              ? "The deadline for this quiz has passed."
              : "This quiz has not been scheduled."
      );
      return;
    }

    setPreQuizModal({
      quiz,
      priorAttempt: getUserAttempt(quiz.id),
    });
  };

  const startQuizExperience = async (quiz) => {
    if (
      isAdmin ||
      !user ||
      !hasStudentClassAccess ||
      !hasStudentCurriculumAccess
    ) {
      toast.error("You do not have access to this quiz.");
      setPreQuizModal(null);
      return;
    }

    if (
      getQuizWindowStatus(quiz) !== "open" ||
      hasUserSubmitted(quiz)
    ) {
      toast.error("This quiz is no longer available.");
      setPreQuizModal(null);
      return;
    }

    try {
      const session = await startQuizAttempt(quiz.id);
      const remainingSeconds = Number(session?.remainingSeconds);

      if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 0) {
        throw new Error("The time limit for this quiz attempt has expired.");
      }

      submissionLockRef.current = false;
      selectedAnswersRef.current = {};

      setPreQuizModal(null);
      setActiveQuiz(quiz);
      setCurrentQuestionIndex(0);
      setSelectedAnswers({});
      setMarkedForReview({});
      setQuizFinished(false);
      setQuizResult(null);
      setShowAnswerReview(false);
      setConfirmSubmitOpen(false);
      setTimeLeftSeconds(Math.floor(remainingSeconds));

      toast.success(
        `Quiz started. You have ${Math.ceil(remainingSeconds / 60)} minutes remaining.`
      );
    } catch (error) {
      console.error("Could not start quiz:", error);
      toast.error(error?.message || "Could not start the quiz.");
    }
  };

  const handleLoadAnswerReview = async (quiz, attempt) => {
    if (
      isAdmin ||
      !user ||
      !hasStudentClassAccess ||
      !hasStudentCurriculumAccess
    ) {
      toast.error("You do not have permission to view this answer review.");
      return;
    }

    const isOwnAttempt =
      normalizeId(attempt?.userId) === normalizeId(user.uid) &&
      normalizeId(attempt?.quizId) === normalizeId(quiz?.id);

    if (!isOwnAttempt) {
      toast.error("This attempt does not belong to your account.");
      return;
    }

    if (!hasStudentSubmitted(studentAttempts, quiz.id, user.uid)) {
      toast.error("You must submit this quiz before reviewing answers.");
      return;
    }

    setIsLoadingAnswerReview(true);

    try {
      const answerReview = await getQuizAnswerReview(quiz.id);

      setActiveQuiz(quiz);
      setSelectedAnswers(attempt?.selectedAnswers || {});
      selectedAnswersRef.current = attempt?.selectedAnswers || {};

      setQuizResult({
        ...attempt,
        answerReview,
      });

      setQuizFinished(true);
      setShowAnswerReview(true);
    } catch (error) {
      console.error("Could not load answer review:", error);
      toast.error(error?.message || "Answer review is not available yet.");
    } finally {
      setIsLoadingAnswerReview(false);
    }
  };

  const handleSelectOption = (questionIndex, optionIndex) => {
    if (quizFinished || isSubmittingAttempt) return;

    setSelectedAnswers((previous) => {
      const updated = {
        ...previous,
        [questionIndex]: optionIndex,
      };

      selectedAnswersRef.current = updated;
      return updated;
    });
  };

  const toggleMarkForReview = (index) => {
    setMarkedForReview((previous) => ({
      ...previous,
      [index]: !previous[index],
    }));
  };

  const calculateAndSubmit = async (autoSubmitted = false) => {
    if (
      !activeQuiz ||
      submissionLockRef.current ||
      !user ||
      isAdmin
    ) {
      return;
    }

    submissionLockRef.current = true;
    setIsSubmittingAttempt(true);

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const submission = {
      quizId: activeQuiz.id,
      selectedAnswers: selectedAnswersRef.current,
    };

    try {
      const gradedResult = await submitQuizAttempt(submission);

      if (!gradedResult?.attempt) {
        throw new Error("The server did not return a valid quiz result.");
      }

      const attempt = gradedResult.attempt;
      const recordedTimeTaken = Number(attempt.timeTakenSeconds) || 0;
      const minutesTaken = Math.floor(recordedTimeTaken / 60);
      const secondsTaken = recordedTimeTaken % 60;

      const resultData = {
        ...attempt,
        autoSubmitted: Boolean(autoSubmitted || attempt.autoSubmitted),
        timeTaken: `${minutesTaken}m ${secondsTaken}s`,
      };

      setQuizResult(resultData);
      setQuizFinished(true);
      setConfirmSubmitOpen(false);
      setTimeLeftSeconds(0);

      if (resultData.passed) {
        toast.success(`Passed! You scored ${resultData.percentage}%.`);
      } else {
        toast.error(
          `Assessment complete: ${resultData.percentage}%. Passing score is ${activeQuiz.passingScore ?? 50}%.`
        );
      }
    } catch (error) {
      console.error("Could not submit quiz:", error);
      submissionLockRef.current = false;
      toast.error(
        error?.message || "Could not submit the quiz. Please try again."
      );
    } finally {
      setIsSubmittingAttempt(false);
    }
  };

  // Countdown timer
  useEffect(() => {
    if (!activeQuiz || quizFinished || timeLeftSeconds <= 0) return;

    timerRef.current = setInterval(() => {
      setTimeLeftSeconds((previous) => Math.max(0, previous - 1));
    }, 1000);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [activeQuiz, quizFinished]);

  useEffect(() => {
    if (
      activeQuiz &&
      !quizFinished &&
      timeLeftSeconds === 0 &&
      !submissionLockRef.current
    ) {
      toast.error("Time expired. Your answers are being submitted.");
      calculateAndSubmit(true);
    }
  }, [timeLeftSeconds, activeQuiz, quizFinished]);

  const formatTime = (seconds) => {
    const safeSeconds = Math.max(0, Number(seconds) || 0);
    const minutes = Math.floor(safeSeconds / 60);
    const remainder = safeSeconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
  };

  // Access/loading checks
  if (loadingLms) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAdmin && (!hasStudentClassAccess || !hasStudentCurriculumAccess)) {
    return (
      <div className="max-w-xl mx-auto p-6 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-destructive mx-auto" />
        <h2 className="text-lg font-bold">Access Restricted</h2>
        <p className="text-sm text-muted-foreground">
          Your admission information does not match this class or its
          curriculum. Please contact your administrator.
        </p>
        <Button onClick={() => navigate("/classes")} variant="outline">
          Back to Classes
        </Button>
      </div>
    );
  }

  if (!hasValidRoute) {
    return (
      <div className="max-w-xl mx-auto p-6 text-center space-y-3">
        <AlertCircle className="w-10 h-10 text-destructive mx-auto" />
        <h2 className="text-lg font-bold">Quiz Not Found</h2>
        <p className="text-sm text-muted-foreground">
          The selected class, subject, or chapter could not be found.
        </p>
        <Button
          onClick={() =>
            navigate(`/classes/${classId}/subjects/${subjectId}/chapters`)
          }
          variant="outline"
        >
          Back to Chapters
        </Button>
      </div>
    );
  }

  // Active quiz screen
  if (activeQuiz) {
    const questions = Array.isArray(activeQuiz.questions)
      ? activeQuiz.questions
      : [];

    const totalQuestions = questions.length;
    const currentQuestion = questions[currentQuestionIndex];
    const isFirstQuestion = currentQuestionIndex === 0;
    const isLastQuestion = currentQuestionIndex === totalQuestions - 1;

    const answeredCount = Object.keys(selectedAnswers).filter(
      (key) =>
        selectedAnswers[key] !== undefined &&
        selectedAnswers[key] !== null
    ).length;

    const markedCount = Object.values(markedForReview).filter(Boolean).length;
    const unansweredCount = Math.max(0, totalQuestions - answeredCount);

    if (quizFinished && quizResult) {
      return (
        <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto space-y-6">
          <div className="p-6 sm:p-8 rounded-3xl bg-card border border-border text-center space-y-6 shadow-sm">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
              <Sparkles className="w-3.5 h-3.5" />
              Assessment Scorecard
            </div>

            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-black text-foreground">
                {activeQuiz.title}
              </h1>
              <p className="text-xs text-muted-foreground">
                {currentSubject.name} • Chapter {currentChapter.chapterNumber}:{" "}
                {currentChapter.title}
              </p>
            </div>

            <div
              className={`p-6 rounded-2xl border ${
                quizResult.passed
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                  : "bg-destructive/10 border-destructive/30 text-destructive"
              }`}
            >
              <div className="text-5xl font-black">
                {Number(quizResult.percentage) || 0}%
              </div>
              <div className="text-sm font-bold uppercase tracking-wider mt-1">
                {quizResult.passed ? "Passed Examination" : "Needs Revision"}
              </div>
              <p className="text-xs mt-1 opacity-80">
                You answered {quizResult.score ?? 0} of{" "}
                {quizResult.totalQuestions ?? totalQuestions} questions
                correctly.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-muted/40 border border-border">
                <div className="text-muted-foreground font-semibold">
                  Total Marks
                </div>
                <div className="text-base font-black mt-0.5">
                  {quizResult.score ?? 0} /{" "}
                  {quizResult.totalQuestions ?? totalQuestions}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-muted/40 border border-border">
                <div className="text-muted-foreground font-semibold">
                  Time Spent
                </div>
                <div className="text-base font-black mt-0.5">
                  {quizResult.timeTaken || "—"}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-muted/40 border border-border">
                <div className="text-muted-foreground font-semibold">
                  Submission
                </div>
                <div className="text-base font-black mt-0.5">
                  {quizResult.autoSubmitted ? "Auto Submit" : "Manual"}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              {quizResult.answerReview ? (
                <Button
                  onClick={() => setShowAnswerReview((previous) => !previous)}
                  variant="outline"
                  className="w-full sm:w-auto text-xs font-bold rounded-xl h-10 gap-1.5"
                >
                  <Eye className="w-4 h-4 text-primary" />
                  {showAnswerReview
                    ? "Hide Question Review"
                    : "Review Answer Key"}
                </Button>
              ) : (
                !isAdmin &&
                quizResult.attemptType !== "deadline_zero" &&
                getQuizWindowStatus(activeQuiz) === "expired" && (
                  <Button
                    onClick={() =>
                      handleLoadAnswerReview(activeQuiz, quizResult)
                    }
                    disabled={isLoadingAnswerReview}
                    variant="outline"
                    className="w-full sm:w-auto text-xs font-bold rounded-xl h-10 gap-1.5"
                  >
                    <Eye className="w-4 h-4 text-primary" />
                    {isLoadingAnswerReview ? "Loading..." : "Review Answer Key"}
                  </Button>
                )
              )}

              <Button
                onClick={() => {
                  setActiveQuiz(null);
                  setQuizResult(null);
                  setQuizFinished(false);
                  setShowAnswerReview(false);
                  submissionLockRef.current = false;
                }}
                variant="secondary"
                className="w-full sm:w-auto text-xs font-semibold rounded-xl h-10"
              >
                Back to Quizzes
              </Button>
            </div>
          </div>

          {showAnswerReview && quizResult.answerReview && (
            <div className="space-y-4">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-primary" />
                Question-by-Question Evaluation
              </h3>

              {questions.map((question, index) => {
                const studentAnswer = selectedAnswers[index];
                const correctAnswer =
                  quizResult.answerReview?.correctAnswers?.[index];
                const explanation =
                  quizResult.answerReview?.explanations?.[index];

                const isCorrect =
                  studentAnswer !== undefined &&
                  Number(studentAnswer) === Number(correctAnswer);

                return (
                  <div
                    key={question.id || index}
                    className={`p-5 rounded-2xl bg-card border ${
                      isCorrect
                        ? "border-emerald-500/40"
                        : "border-destructive/40"
                    } space-y-3`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">
                        Question {index + 1}
                      </span>

                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                          isCorrect
                            ? "bg-emerald-500/10 text-emerald-600"
                            : "bg-destructive/10 text-destructive"
                        }`}
                      >
                        {isCorrect ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" /> Correct
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3" /> Incorrect
                          </>
                        )}
                      </span>
                    </div>

                    <p className="text-sm font-semibold">
                      {question.question}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {(question.options || []).map((option, optionIndex) => {
                        const wasChosen =
                          Number(studentAnswer) === optionIndex;
                        const isTheCorrect =
                          Number(correctAnswer) === optionIndex;

                        let optionClass =
                          "border-border bg-muted/20 text-muted-foreground";

                        if (isTheCorrect) {
                          optionClass =
                            "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold";
                        } else if (wasChosen) {
                          optionClass =
                            "border-destructive bg-destructive/10 text-destructive font-semibold";
                        }

                        return (
                          <div
                            key={optionIndex}
                            className={`p-2.5 rounded-xl border flex items-center justify-between ${optionClass}`}
                          >
                            <span>
                              {String.fromCharCode(65 + optionIndex)}. {option}
                            </span>

                            {isTheCorrect && (
                              <Check className="w-3.5 h-3.5" />
                            )}

                            {wasChosen && !isTheCorrect && (
                              <X className="w-3.5 h-3.5" />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {explanation && (
                      <div className="p-2.5 rounded-xl bg-primary/5 border border-primary/20 text-xs text-muted-foreground">
                        <span className="font-bold text-primary">
                          Explanation:{" "}
                        </span>
                        {explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    if (!totalQuestions) {
      return (
        <div className="max-w-xl mx-auto p-6 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-destructive mx-auto" />
          <h2 className="text-lg font-bold">No Questions Found</h2>
          <p className="text-sm text-muted-foreground">
            This quiz does not contain any questions.
          </p>
          <Button onClick={() => setActiveQuiz(null)} variant="outline">
            Back to Quizzes
          </Button>
        </div>
      );
    }

    const isMarked = Boolean(markedForReview[currentQuestionIndex]);
    const isAnswered = selectedAnswers[currentQuestionIndex] !== undefined;

    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
        <div className="p-4 sm:p-5 rounded-2xl bg-card border border-border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-primary uppercase tracking-wider">
              {currentSubject.name} • Chapter {currentChapter.chapterNumber}
            </div>
            <h1 className="text-lg sm:text-xl font-black">
              {activeQuiz.title}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border font-mono font-bold text-xs ${
                timeLeftSeconds < 120
                  ? "bg-destructive/10 text-destructive border-destructive/30 animate-pulse"
                  : "bg-muted/40 text-foreground border-border"
              }`}
            >
              <Clock className="w-4 h-4 text-primary" />
              {formatTime(timeLeftSeconds)}
            </div>

            <Button
              size="sm"
              onClick={() => setConfirmSubmitOpen(true)}
              disabled={isSubmittingAttempt}
              className="gap-1.5 text-xs font-bold rounded-xl h-9"
            >
              <Send className="w-3.5 h-3.5" />
              Submit Assessment
            </Button>
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-card border border-border shadow-sm space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground px-1">
            <span className="font-bold uppercase tracking-wider">
              Question Navigator
            </span>

            <div className="flex flex-wrap items-center gap-3">
              <span>Answered ({answeredCount})</span>
              <span>Flagged ({markedCount})</span>
              <span>Skipped ({unansweredCount})</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {questions.map((_, index) => {
              const isCurrent = index === currentQuestionIndex;
              const hasAnswer = selectedAnswers[index] !== undefined;
              const hasMark = markedForReview[index];

              let className =
                "bg-muted/60 text-muted-foreground hover:bg-muted";

              if (isCurrent) {
                className =
                  "bg-primary text-primary-foreground font-black ring-2 ring-primary/30";
              } else if (hasMark) {
                className = "bg-amber-500 text-white font-bold";
              } else if (hasAnswer) {
                className = "bg-emerald-600 text-white font-bold";
              }

              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => setCurrentQuestionIndex(index)}
                  className={`w-8 h-8 rounded-xl text-xs flex items-center justify-center transition-all ${className}`}
                >
                  {index + 1}
                </button>
              );
            })}
          </div>
        </div>

        {currentQuestion && (
          <div className="p-6 sm:p-8 rounded-3xl bg-card border border-border shadow-sm space-y-6">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-border">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-bold text-xs">
                  Question {currentQuestionIndex + 1} of {totalQuestions}
                </span>

                {isAnswered && (
                  <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Answered
                  </span>
                )}
              </div>

              <Button
                variant={isMarked ? "default" : "outline"}
                size="sm"
                onClick={() => toggleMarkForReview(currentQuestionIndex)}
                className={`gap-1.5 text-xs h-8 rounded-xl ${
                  isMarked
                    ? "bg-amber-500 hover:bg-amber-600 text-white border-transparent"
                    : "text-muted-foreground"
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                {isMarked ? "Flagged" : "Mark for Review"}
              </Button>
            </div>

            <div className="text-base sm:text-lg font-bold leading-relaxed">
              {currentQuestion.question}
            </div>

            <div className="space-y-3 pt-2">
              {(currentQuestion.options || []).map((option, optionIndex) => {
                const isSelected =
                  Number(selectedAnswers[currentQuestionIndex]) === optionIndex;

                return (
                  <button
                    type="button"
                    key={optionIndex}
                    onClick={() =>
                      handleSelectOption(currentQuestionIndex, optionIndex)
                    }
                    className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                      isSelected
                        ? "border-primary bg-primary/10 font-bold ring-1 ring-primary"
                        : "border-border bg-card hover:bg-muted/30"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className={`w-7 h-7 shrink-0 rounded-xl flex items-center justify-center text-xs font-bold ${
                          isSelected
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {String.fromCharCode(65 + optionIndex)}
                      </span>

                      <span className="text-xs sm:text-sm">{option}</span>
                    </span>

                    <span
                      className={`w-5 h-5 shrink-0 rounded-full border-2 flex items-center justify-center ${
                        isSelected
                          ? "border-primary bg-primary"
                          : "border-muted-foreground/40"
                      }`}
                    >
                      {isSelected && (
                        <Check className="w-3 h-3 text-primary-foreground" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-4 border-t border-border flex items-center justify-between gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setCurrentQuestionIndex((previous) =>
                    Math.max(0, previous - 1)
                  )
                }
                disabled={isFirstQuestion}
                className="gap-1.5 text-xs h-9 rounded-xl"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </Button>

              {isLastQuestion ? (
                <Button
                  size="sm"
                  onClick={() => setConfirmSubmitOpen(true)}
                  className="gap-1.5 text-xs font-bold h-9 rounded-xl"
                >
                  Review & Submit
                  <Send className="w-3.5 h-3.5" />
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() =>
                    setCurrentQuestionIndex((previous) =>
                      Math.min(totalQuestions - 1, previous + 1)
                    )
                  }
                  className="gap-1.5 text-xs font-bold h-9 rounded-xl"
                >
                  Next Question
                  <ChevronRight className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>
        )}

        <Dialog
          open={confirmSubmitOpen}
          onOpenChange={setConfirmSubmitOpen}
        >
          <DialogContent className="sm:max-w-md rounded-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-primary" />
                Submit Assessment?
              </DialogTitle>
            </DialogHeader>

            <div className="py-3 space-y-3 text-xs">
              <p className="text-muted-foreground">
                Review your progress before submitting. Once submitted, your
                result will be calculated.
              </p>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600">
                  <div className="text-base font-black">{answeredCount}</div>
                  <div className="text-[10px] font-bold uppercase">
                    Answered
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-muted/40 border border-border">
                  <div className="text-base font-black">{unansweredCount}</div>
                  <div className="text-[10px] font-bold uppercase">
                    Unanswered
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600">
                  <div className="text-base font-black">{markedCount}</div>
                  <div className="text-[10px] font-bold uppercase">
                    Flagged
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                variant="outline"
                onClick={() => setConfirmSubmitOpen(false)}
                disabled={isSubmittingAttempt}
                className="text-xs rounded-xl"
              >
                Back to Quiz
              </Button>

              <Button
                onClick={() => calculateAndSubmit(false)}
                disabled={isSubmittingAttempt}
                className="text-xs font-bold rounded-xl"
              >
                {isSubmittingAttempt ? "Submitting..." : "Confirm & Submit"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // Quiz list view
  const preQuizAvailability = preQuizModal
    ? getQuizWindowStatus(preQuizModal.quiz)
    : "unscheduled";

  const preQuizHasSubmitted = preQuizModal
    ? hasUserSubmitted(preQuizModal.quiz)
    : false;

  const canStartPreQuiz =
    !isAdmin &&
    preQuizAvailability === "open" &&
    !preQuizHasSubmitted;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
      <nav className="flex items-center gap-1.5 text-xs text-muted-foreground flex-wrap">
        <button
          onClick={() => navigate("/classes")}
          className="hover:text-foreground font-medium"
        >
          Classes
        </button>

        <ChevronRight className="h-3.5 w-3.5" />

        <button
          onClick={() => navigate(`/classes/${classId}/subjects`)}
          className="hover:text-foreground font-medium"
        >
          {currentClass.name}
        </button>

        <ChevronRight className="h-3.5 w-3.5" />

        <button
          onClick={() =>
            navigate(`/classes/${classId}/subjects/${subjectId}/chapters`)
          }
          className="hover:text-foreground font-medium"
        >
          {currentSubject.name}
        </button>

        <ChevronRight className="h-3.5 w-3.5" />

        <span className="text-foreground font-bold">
          Chapter {currentChapter.chapterNumber} Quiz
        </span>
      </nav>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-card border border-border shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-primary/10 text-primary border border-primary/20">
              Chapter Assessment
            </span>

            <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-muted text-muted-foreground">
              {currentSubject.name}
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-black tracking-tight mt-2">
            Chapter {currentChapter.chapterNumber}: {currentChapter.title}
          </h1>

          <p className="text-xs text-muted-foreground mt-1">
            Test your knowledge of this chapter with multiple-choice questions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              navigate(
                `/classes/${classId}/subjects/${subjectId}/chapters/${chapterId}/content`
              )
            }
            className="text-xs rounded-xl font-semibold gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5 text-primary" />
            Study Notes
          </Button>

          {isAdmin && (
            <Button
              onClick={openAddQuizModal}
              size="sm"
              className="text-xs rounded-xl font-bold gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add New Quiz
            </Button>
          )}
        </div>
      </div>

      {chapterQuizzes.length === 0 ? (
        <div className="text-center py-16 px-4 bg-card border border-dashed border-border rounded-2xl space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <HelpCircle className="w-7 h-7" />
          </div>

          <div>
            <h3 className="text-base font-bold">No quizzes available</h3>
            <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
              There are currently no quizzes registered for this chapter.
            </p>
          </div>

          {isAdmin && (
            <Button
              onClick={openAddQuizModal}
              size="sm"
              className="rounded-xl font-bold text-xs gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Create First Quiz
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {chapterQuizzes.map((quiz) => {
            const priorAttempt = getUserAttempt(quiz.id);
            const hasSubmitted = hasUserSubmitted(quiz);
            const availability = getQuizWindowStatus(quiz);

            const canStart =
              !isAdmin &&
              availability === "open" &&
              !hasSubmitted;

            return (
              <div
                key={quiz.id}
                className="p-5 sm:p-6 rounded-2xl bg-card border border-border hover:border-primary/50 transition-all shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                      MCQ Assessment
                    </span>

                    {priorAttempt && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          priorAttempt.passed
                            ? "bg-emerald-500/10 text-emerald-600"
                            : "bg-destructive/10 text-destructive"
                        }`}
                      >
                        Previous Attempt: {priorAttempt.percentage ?? 0}% (
                        {priorAttempt.passed ? "Pass" : "Fail"})
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-bold">{quiz.title}</h3>

                  <p className="text-xs text-muted-foreground">
                    {quiz.description || "Chapter assessment questions."}
                  </p>

                  {!isAdmin && (
                    <p className="text-xs font-semibold text-muted-foreground">
                      {availability === "open"
                        ? "Quiz is open"
                        : availability === "upcoming"
                          ? `Starts ${new Date(quiz.startDate).toLocaleString()}`
                          : availability === "expired"
                            ? "Deadline passed"
                            : "Not scheduled"}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1">
                    <span className="flex items-center gap-1 font-semibold text-foreground">
                      <HelpCircle className="w-3.5 h-3.5 text-primary" />
                      {quiz.questions?.length || 0} Questions
                    </span>

                    <span className="flex items-center gap-1 font-semibold text-foreground">
                      <Clock className="w-3.5 h-3.5 text-cyan-500" />
                      {quiz.timeLimitMinutes || 15} Mins
                    </span>

                    <span className="flex items-center gap-1 font-semibold text-foreground">
                      <Trophy className="w-3.5 h-3.5 text-amber-500" />
                      Pass: {quiz.passingScore ?? 50}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {isAdmin && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={(event) => openEditQuizModal(quiz, event)}
                        className="h-9 px-2 text-xs rounded-xl"
                        title="Edit quiz"
                      >
                        <Pencil className="w-4 h-4" />
                      </Button>

                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={(event) =>
                          handleDeleteQuiz(quiz.id, quiz.title, event)
                        }
                        className="h-9 px-2 text-xs rounded-xl text-muted-foreground hover:text-destructive"
                        title="Delete quiz"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </>
                  )}

                  {!isAdmin &&
                  hasSubmitted &&
                  availability === "expired" ? (
                    <Button
                      size="sm"
                      onClick={() => handleLoadAnswerReview(quiz, priorAttempt)}
                      disabled={isLoadingAnswerReview}
                      className="text-xs font-bold rounded-xl h-9 gap-1.5"
                    >
                      <Eye className="w-4 h-4" />
                      {isLoadingAnswerReview ? "Loading..." : "Review Answers"}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => handleInitiateQuiz(quiz)}
                      disabled={!isAdmin && !canStart}
                      className="text-xs font-bold rounded-xl h-9 gap-1.5"
                    >
                      <PlayCircle className="w-4 h-4" />
                      {isAdmin
                        ? "View Quiz"
                        : hasSubmitted
                          ? "Submitted"
                          : availability === "upcoming"
                            ? "Not Started"
                            : availability === "expired"
                              ? "Closed"
                              : availability === "unscheduled"
                                ? "Schedule Required"
                                : "Start Exam"}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Student pre-quiz confirmation */}
      <Dialog
        open={Boolean(preQuizModal)}
        onOpenChange={(open) => !open && setPreQuizModal(null)}
      >
        <DialogContent className="max-w-md rounded-2xl">
          {preQuizModal && (
            <div className="space-y-4">
              <DialogHeader>
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-1">
                  <HelpCircle className="w-6 h-6" />
                </div>

                <DialogTitle className="text-xl font-black">
                  {preQuizModal.quiz.title}
                </DialogTitle>

                <p className="text-xs text-muted-foreground">
                  Quiz Instructions
                </p>
              </DialogHeader>

              <div className="p-4 rounded-xl bg-muted/40 border border-border space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Questions:</span>
                  <span className="font-bold">
                    {preQuizModal.quiz.questions?.length || 0} MCQs
                  </span>
                </div>

                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Time Limit:</span>
                  <span className="font-bold">
                    {preQuizModal.quiz.timeLimitMinutes || 15} Minutes
                  </span>
                </div>

                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Passing Score:</span>
                  <span className="font-bold">
                    {preQuizModal.quiz.passingScore ?? 50}%
                  </span>
                </div>

                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Availability:</span>
                  <span className="font-bold">
                    {preQuizAvailability === "open"
                      ? "Open"
                      : preQuizAvailability === "upcoming"
                        ? "Not started"
                        : preQuizAvailability === "expired"
                          ? "Closed"
                          : "Unscheduled"}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  The timer begins immediately when you start. Your assessment
                  will be submitted automatically when time expires.
                </span>
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  variant="outline"
                  onClick={() => setPreQuizModal(null)}
                  className="rounded-xl text-xs"
                >
                  Cancel
                </Button>

                <Button
                  onClick={() => startQuizExperience(preQuizModal.quiz)}
                  disabled={!canStartPreQuiz}
                  className="rounded-xl text-xs font-bold gap-1.5"
                >
                  <PlayCircle className="w-4 h-4" />
                  {preQuizHasSubmitted ? "Already Submitted" : "Start Now"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Admin add/edit quiz dialog */}
      <Dialog
        open={isQuizModalOpen}
        onOpenChange={(open) => {
          if (!isSubmittingQuiz) setIsQuizModalOpen(open);
        }}
      >
        <DialogContent className="max-w-2xl rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-primary" />
              {editingQuiz ? "Edit Chapter Quiz" : "Create Chapter Quiz"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveQuiz} className="space-y-4 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Quiz Title</Label>
              <Input
                placeholder="Enter quiz title"
                value={quizForm.title}
                onChange={(event) =>
                  setQuizForm((previous) => ({
                    ...previous,
                    title: event.target.value,
                  }))
                }
                className="h-9 text-xs rounded-xl"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">
                  Time Limit (Minutes)
                </Label>
                <Input
                  type="number"
                  min={1}
                  max={180}
                  value={quizForm.timeLimitMinutes}
                  onChange={(event) =>
                    setQuizForm((previous) => ({
                      ...previous,
                      timeLimitMinutes: event.target.value,
                    }))
                  }
                  className="h-9 text-xs rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">
                  Passing Percentage (%)
                </Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={quizForm.passingScore}
                  onChange={(event) =>
                    setQuizForm((previous) => ({
                      ...previous,
                      passingScore: event.target.value,
                    }))
                  }
                  className="h-9 text-xs rounded-xl"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Quiz Starts</Label>
                <Input
                  type="datetime-local"
                  value={quizForm.startDate}
                  onChange={(event) =>
                    setQuizForm((previous) => ({
                      ...previous,
                      startDate: event.target.value,
                    }))
                  }
                  className="h-9 text-xs rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Quiz Deadline</Label>
                <Input
                  type="datetime-local"
                  value={quizForm.endDate}
                  onChange={(event) =>
                    setQuizForm((previous) => ({
                      ...previous,
                      endDate: event.target.value,
                    }))
                  }
                  className="h-9 text-xs rounded-xl"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Description / Instructions
              </Label>
              <Textarea
                rows={2}
                placeholder="Instructions for students..."
                value={quizForm.description}
                onChange={(event) =>
                  setQuizForm((previous) => ({
                    ...previous,
                    description: event.target.value,
                  }))
                }
                className="text-xs rounded-xl"
              />
            </div>

            <div className="space-y-4 pt-2 border-t border-border">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-sm">
                  Questions ({quizForm.questions.length})
                </span>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addQuestionField}
                  className="text-xs rounded-xl h-8 gap-1"
                >
                  <Plus className="w-3.5 h-3.5 text-primary" />
                  Add Question
                </Button>
              </div>

              {quizForm.questions.map((question, questionIndex) => (
                <div
                  key={question.id || questionIndex}
                  className="p-4 rounded-2xl bg-muted/30 border border-border space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-primary">
                      Question #{questionIndex + 1}
                    </span>

                    {quizForm.questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeQuestionField(questionIndex)}
                        className="text-muted-foreground hover:text-destructive text-xs flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </div>

                  <Input
                    placeholder="Enter question prompt..."
                    value={question.question}
                    onChange={(event) =>
                      updateQuestionField(
                        questionIndex,
                        "question",
                        event.target.value
                      )
                    }
                    className="h-9 text-xs rounded-xl bg-background"
                    required
                  />

                  <div className="space-y-2 pt-1">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Options and correct answer:
                    </span>

                    {(question.options || []).map((option, optionIndex) => (
                      <div
                        key={optionIndex}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="radio"
                          name={`correct_${question.id || questionIndex}`}
                          checked={
                            Number(question.correctAnswer) === optionIndex
                          }
                          onChange={() =>
                            updateCorrectAnswer(questionIndex, optionIndex)
                          }
                          className="w-4 h-4 accent-primary"
                          aria-label={`Mark option ${optionIndex + 1} as correct`}
                        />

                        <span className="text-xs font-mono font-bold w-4 text-muted-foreground">
                          {String.fromCharCode(65 + optionIndex)}
                        </span>

                        <Input
                          placeholder={`Option ${String.fromCharCode(65 + optionIndex)}`}
                          value={option}
                          onChange={(event) =>
                            updateOptionText(
                              questionIndex,
                              optionIndex,
                              event.target.value
                            )
                          }
                          className="h-8 text-xs rounded-lg flex-1 bg-background"
                          required
                        />
                      </div>
                    ))}
                  </div>

                  <Input
                    placeholder="Explanation (optional)"
                    value={question.explanation || ""}
                    onChange={(event) =>
                      updateQuestionField(
                        questionIndex,
                        "explanation",
                        event.target.value
                      )
                    }
                    className="h-8 text-xs rounded-lg bg-background"
                  />
                </div>
              ))}
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsQuizModalOpen(false)}
                disabled={isSubmittingQuiz}
                className="text-xs rounded-xl"
              >
                Cancel
              </Button>

              <Button
                type="submit"
                disabled={isSubmittingQuiz}
                className="text-xs font-bold rounded-xl"
              >
                {isSubmittingQuiz
                  ? "Saving..."
                  : editingQuiz
                    ? "Save Changes"
                    : "Publish Quiz"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}