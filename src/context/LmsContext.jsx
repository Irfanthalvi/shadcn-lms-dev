
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
} from "react";

import {
  subscribeToClasses,
  subscribeToSubjects,
  subscribeToBooks,
  subscribeToChapters,
  subscribeToQuizzes,
  subscribeToStudents,
  subscribeToAssignments,
  subscribeToQuizAttempts,
  addClass as apiAddClass,
  updateClass as apiUpdateClass,
  deleteClass as apiDeleteClass,
  addSubject as apiAddSubject,
  updateSubject as apiUpdateSubject,
  deleteSubject as apiDeleteSubject,
  addBook as apiAddBook,
  updateBook as apiUpdateBook,
  deleteBook as apiDeleteBook,
  addChapter as apiAddChapter,
  updateChapter as apiUpdateChapter,
  deleteChapter as apiDeleteChapter,
  addQuiz as apiAddQuiz,
  updateQuiz as apiUpdateQuiz,
  deleteQuiz as apiDeleteQuiz,
  startQuizAttempt as apiStartQuizAttempt,
  submitQuizAttempt as apiSubmitQuizAttempt,
  getQuizAnswerReview as apiGetQuizAnswerReview,
  getStudentQuizzes as apiGetStudentQuizzes,
  getStudyMaterials as apiGetStudyMaterials,
  updateStudentApproval as apiUpdateStudentApproval,
  updateStudentClass as apiUpdateStudentClass,
  deleteStudentAccount as apiDeleteStudentAccount,
  getQuizById as apiGetQuizById,
  addAssignment as apiAddAssignment,
  updateAssignment as apiUpdateAssignment,
  deleteAssignment as apiDeleteAssignment,
  submitAssignment as apiSubmitAssignment,
  getAssignmentSubmissions as apiGetAssignmentSubmissions,
  getUserAssignmentSubmission as apiGetUserAssignmentSubmission,
  getQuizAttemptByUser as apiGetQuizAttemptByUser,
} from "@/services/lmsService";

import { useAuth } from "@/context/AuthContext";
import toast from "react-hot-toast";

import {
  announcementsList,
  resultsList,
} from "@/data/mock-lms-data";

const LmsContext = createContext(null);

// ==========================================
// Student Content Filtering
// ==========================================

const filterStudentContent = (items, profile) => {
  if (!Array.isArray(items) || !profile) return [];

  const studentBoardId = String(profile.boardId || "").trim().toLowerCase();
  const studentClassId = String(profile.classId || "").trim();
  const studentGroupId = String(profile.groupId || "").trim().toLowerCase();
  const studentMedium = String(profile.medium || "").trim().toLowerCase();

  if (!studentBoardId || !studentClassId) return [];

  return items.filter((item) => {
    if (!item) return false;

    const itemBoardId = String(item.boardId || "").trim().toLowerCase();
    const itemClassId = String(item.classId || "").trim();

    // Board and class must match exactly.
    if (itemBoardId !== studentBoardId) return false;
    if (itemClassId !== studentClassId) return false;

    // If the student has a group, content must belong to that group.
    if (studentGroupId) {
      const itemGroupId = String(item.groupId || "").trim().toLowerCase();
      if (itemGroupId !== studentGroupId) return false;
    }

    // If the student has a medium, content must match that medium.
    if (studentMedium) {
      const itemMedium = String(item.medium || "").trim().toLowerCase();
      if (itemMedium !== studentMedium) return false;
    }

    return true;
  });
};

export const LmsProvider = ({ children }) => {
  const { user, userProfile, isAdmin } = useAuth();

  // ==========================================
  // Theme State
  // ==========================================

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem("lms_theme_pref") || "light";
  });

  useEffect(() => {
    const root = document.documentElement;

    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }

    localStorage.setItem("lms_theme_pref", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  // ==========================================
  // Realtime LMS Data States
  // ==========================================

  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [books, setBooks] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [students, setStudents] = useState([]);
  const [studentAttempts, setStudentAttempts] = useState([]);
  const [allQuizAttempts, setAllQuizAttempts] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loadingLms, setLoadingLms] = useState(true);

  // ==========================================
  // Supplementary Entities
  // ==========================================

  const [announcements, setAnnouncements] = useState(() => {
    try {
      const saved = localStorage.getItem("lms_announcements");
      return saved ? JSON.parse(saved) : announcementsList;
    } catch {
      return announcementsList;
    }
  });

  const [studyMaterials, setStudyMaterials] = useState([]);

  const [bookmarks, setBookmarks] = useState(() => {
    try {
      const saved = localStorage.getItem("lms_bookmarks");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [notifications, setNotifications] = useState(() => {
    try {
      const saved = localStorage.getItem("lms_notifications");

      return saved
        ? JSON.parse(saved)
        : [
            {
              id: "n-1",
              title: "Welcome to LMS Academy Portal",
              message:
                "Explore your academic classes, study materials, and self-assessment quizzes.",
              time: "Just now",
              read: false,
              type: "welcome",
            },
            {
              id: "n-2",
              title: "Physics Chapter 1 Quiz Available",
              message:
                "Test your knowledge on Physical Quantities & Measurement.",
              time: "1 hour ago",
              read: false,
              type: "quiz",
            },
            {
              id: "n-3",
              title: "Date Sheet Announced",
              message:
                "Annual examination dates have been published on the notice board.",
              time: "1 day ago",
              read: true,
              type: "announcement",
            },
          ];
    } catch {
      return [];
    }
  });

  // Global Search Modal State
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  useEffect(() => {
    localStorage.removeItem("lms_materials");
  }, []);

  // ==========================================
  // Study Materials
  // ==========================================

  useEffect(() => {
    let active = true;

    if (
      !user ||
      userProfile?.isApproved !== true ||
      (!isAdmin && userProfile?.role !== "student")
    ) {
      setStudyMaterials([]);

      return () => {
        active = false;
      };
    }

    // Students must have complete admission information.
    if (
      !isAdmin &&
      (!userProfile?.boardId || !userProfile?.classId)
    ) {
      setStudyMaterials([]);
      return () => {
        active = false;
      };
    }

    setStudyMaterials([]);

    apiGetStudyMaterials()
      .then((materials) => {
        if (!active) return;

        setStudyMaterials(
          isAdmin
            ? materials
            : filterStudentContent(materials, userProfile)
        );
      })
      .catch((error) => {
        console.error(
          "Error loading authorized study materials:",
          error
        );

        if (active) {
          setStudyMaterials([]);
          toast.error(
            error?.message || "Failed to load study materials."
          );
        }
      });

    return () => {
      active = false;
    };
  }, [
    user,
    userProfile?.isApproved,
    userProfile?.role,
    userProfile?.boardId,
    userProfile?.classId,
    userProfile?.groupId,
    userProfile?.medium,
    isAdmin,
  ]);

  // ==========================================
  // Local Storage Sync
  // ==========================================

  useEffect(() => {
    localStorage.setItem(
      "lms_announcements",
      JSON.stringify(announcements)
    );
  }, [announcements]);

  useEffect(() => {
    localStorage.setItem(
      "lms_bookmarks",
      JSON.stringify(bookmarks)
    );
  }, [bookmarks]);

  useEffect(() => {
    localStorage.setItem(
      "lms_notifications",
      JSON.stringify(notifications)
    );
  }, [notifications]);

  // ==========================================
  // Announcement Actions
  // ==========================================

  const handleAddAnnouncement = (data) => {
    const newAnn = {
      id: `ann-${Date.now()}`,
      date: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "2-digit",
        year: "numeric",
      }),
      ...data,
    };

    setAnnouncements((prev) => [newAnn, ...prev]);

    toast.success("Announcement published successfully.");

    return newAnn.id;
  };

  const handleDeleteAnnouncement = (id) => {
    setAnnouncements((prev) =>
      prev.filter((announcement) => announcement.id !== id)
    );

    toast.success("Announcement removed.");
  };

  // ==========================================
  // Assignment Actions
  // ==========================================

  const handleAddAssignment = async (data) => {
    try {
      const id = await apiAddAssignment(data);

      toast.success(`Assignment "${data.title}" created.`);

      return id;
    } catch (err) {
      toast.error(err?.message || "Failed to create assignment.");
      throw err;
    }
  };

  const handleUpdateAssignment = async (id, data) => {
    try {
      await apiUpdateAssignment(id, data);
      toast.success("Assignment updated.");
    } catch (err) {
      toast.error(err?.message || "Failed to update assignment.");
      throw err;
    }
  };

  const handleDeleteAssignment = async (id) => {
    try {
      await apiDeleteAssignment(id);
      toast.success("Assignment deleted.");
    } catch (err) {
      toast.error(err?.message || "Failed to delete assignment.");
      throw err;
    }
  };

  const handleSubmitAssignment = async (assignmentId, data) => {
    try {
      if (
        !user ||
        !userProfile?.classId ||
        !userProfile?.boardId ||
        !userProfile?.isApproved ||
        isAdmin
      ) {
        throw new Error(
          "An approved student account is required to submit assignments."
        );
      }

      if (
        String(data.classId) !== String(userProfile.classId)
      ) {
        throw new Error(
          "You can only submit assignments for your admitted class."
        );
      }

      const id = await apiSubmitAssignment({
        assignmentId,
        userId: user.uid,
        userName: userProfile.name || "",
        userEmail: userProfile.email || user.email || "",
        classId: userProfile.classId,
        response: data.response,
      });

      toast.success("Assignment submitted successfully!");

      return id;
    } catch (err) {
      toast.error(err?.message || "Failed to submit assignment.");
      throw err;
    }
  };

  const getAssignmentSubmissions = async (assignmentId) => {
    return await apiGetAssignmentSubmissions(assignmentId);
  };

  const getUserAssignmentSubmission = async (
    assignmentId,
    userId
  ) => {
    if (
      !isAdmin &&
      (!userProfile?.classId || userId !== user?.uid)
    ) {
      throw new Error(
        "You can only view your own submissions."
      );
    }

    return await apiGetUserAssignmentSubmission(
      assignmentId,
      userId,
      isAdmin ? undefined : userProfile.classId
    );
  };

  const getQuizAttemptByUser = async (quizId, userId) => {
    if (!isAdmin && userId !== user?.uid) {
      throw new Error(
        "You can only view your own quiz attempts."
      );
    }

    return await apiGetQuizAttemptByUser(quizId, userId);
  };

  const getQuizById = async (quizId) => {
    if (isAdmin) {
      return apiGetQuizById(quizId);
    }

    if (
      !userProfile?.isApproved ||
      !userProfile?.boardId ||
      !userProfile?.classId
    ) {
      throw new Error(
        "An approved student account is required to view quizzes."
      );
    }

    const availableQuizzes = filterStudentContent(
      await apiGetStudentQuizzes(),
      userProfile
    );

    return (
      availableQuizzes.find(
        (quiz) => String(quiz.id) === String(quizId)
      ) || null
    );
  };

  // ==========================================
  // Bookmark Actions
  // ==========================================

  const toggleBookmark = (itemId) => {
    setBookmarks((prev) => {
      const exists = prev.includes(itemId);

      const updated = exists
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId];

      toast.success(
        exists
          ? "Removed from bookmarks."
          : "Added to saved bookmarks."
      );

      return updated;
    });
  };

  const isBookmarked = (itemId) => bookmarks.includes(itemId);

  // ==========================================
  // Notification Actions
  // ==========================================

  const markNotificationRead = (id) => {
    setNotifications((prev) =>
      prev.map((notification) =>
        notification.id === id
          ? { ...notification, read: true }
          : notification
      )
    );
  };

  const clearAllNotifications = () => {
    setNotifications((prev) =>
      prev.map((notification) => ({
        ...notification,
        read: true,
      }))
    );

    toast.success("All notifications marked as read.");
  };


  // ==========================================
  // Realtime Subscriptions
  // ==========================================

  useEffect(() => {
    if (!user) {
      setClasses([]);
      setSubjects([]);
      setBooks([]);
      setChapters([]);
      setQuizzes([]);
      setStudents([]);
      setStudentAttempts([]);
      setAllQuizAttempts([]);
      setAssignments([]);
      setLoadingLms(false);

      return;
    }

    setLoadingLms(true);

    setSubjects([]);
    setBooks([]);
    setChapters([]);
    setQuizzes([]);
    setAssignments([]);
    setStudents([]);
    setStudentAttempts([]);
    setAllQuizAttempts([]);

    const unsubClasses = subscribeToClasses((list) => {
      setClasses(list);
      setLoadingLms(false);
    });

    const studentCanAccess =
      !isAdmin &&
      userProfile?.role === "student" &&
      userProfile?.isApproved === true &&
      Boolean(userProfile?.boardId) &&
      Boolean(userProfile?.classId);

    const studentClassId = studentCanAccess
      ? String(userProfile.classId)
      : null;

    let unsubSubjects = () => {};
    let unsubBooks = () => {};
    let unsubChapters = () => {};
    let unsubQuizzes = () => {};
    let unsubAssignments = () => {};
    let unsubAttempts = () => {};
    let unsubStudents = () => {};

    let isSubscribed = true;
    let studentQuizRefreshInterval = null;
    let refreshStudentQuizzesOnFocus = null;

    if (isAdmin || studentClassId) {
      unsubSubjects = subscribeToSubjects(
        isAdmin ? null : studentClassId,
        (list) => {
          setSubjects(
            isAdmin
              ? list
              : filterStudentContent(list, userProfile)
          );
        }
      );

      unsubBooks = subscribeToBooks(
        null,
        (list) => {
          setBooks(
            isAdmin
              ? list
              : filterStudentContent(list, userProfile)
          );
        },
        isAdmin ? null : studentClassId
      );

      unsubChapters = subscribeToChapters(
        null,
        (list) => {
          setChapters(
            isAdmin
              ? list
              : filterStudentContent(list, userProfile)
          );
        },
        isAdmin ? null : studentClassId
      );

      if (isAdmin) {
        unsubQuizzes = subscribeToQuizzes(null, setQuizzes);
      } else {
        const refreshStudentQuizzes = (notifyOnError = false) => {
          apiGetStudentQuizzes()
            .then((list) => {
              if (isSubscribed) {
                setQuizzes(
                  filterStudentContent(list, userProfile)
                );
              }
            })
            .catch((error) => {
              console.error(
                "Error refreshing student quizzes:",
                error
              );

              if (isSubscribed && notifyOnError) {
                toast.error(
                  error?.message || "Failed to load quizzes."
                );
              }
            });
        };

        refreshStudentQuizzes(true);

        refreshStudentQuizzesOnFocus = () =>
          refreshStudentQuizzes();

        window.addEventListener(
          "focus",
          refreshStudentQuizzesOnFocus
        );

        studentQuizRefreshInterval = window.setInterval(
          refreshStudentQuizzesOnFocus,
          60_000
        );
      }

      unsubAssignments = subscribeToAssignments(
        (list) => {
          setAssignments(
            isAdmin
              ? list
              : filterStudentContent(list, userProfile)
          );
        },
        isAdmin ? undefined : studentClassId
      );

      unsubAttempts = subscribeToQuizAttempts(
        (list) => {
          setAllQuizAttempts(isAdmin ? list : []);
          setStudentAttempts(list);
        },
        isAdmin ? undefined : user.uid
      );
    }

    if (isAdmin) {
      unsubStudents = subscribeToStudents((list) => {
        setStudents(list);
      });
    }

    return () => {
      unsubClasses();
      unsubSubjects();
      unsubBooks();
      unsubChapters();
      unsubQuizzes();
      unsubAssignments();
      unsubAttempts();
      unsubStudents();

      if (studentQuizRefreshInterval !== null) {
        window.clearInterval(studentQuizRefreshInterval);
      }

      if (refreshStudentQuizzesOnFocus) {
        window.removeEventListener(
          "focus",
          refreshStudentQuizzesOnFocus
        );
      }

      isSubscribed = false;
    };
  }, [user, userProfile, isAdmin]);

  // ==========================================
  // Class Actions
  // ==========================================

  const handleAddClass = async (data) => {
    try {
      const id = await apiAddClass(data);

      toast.success(`Class "${data.name}" added successfully.`);

      return id;
    } catch (err) {
      console.error("Error adding class:", err);
      toast.error(err?.message || "Failed to add class.");
      throw err;
    }
  };

  const handleUpdateClass = async (id, data) => {
    try {
      await apiUpdateClass(id, data);
      toast.success("Class updated successfully.");
    } catch (err) {
      console.error("Error updating class:", err);
      toast.error(err?.message || "Failed to update class.");
      throw err;
    }
  };

  const handleDeleteClass = async (id) => {
    try {
      await apiDeleteClass(id);
      toast.success("Class deleted successfully.");
    } catch (err) {
      console.error("Error deleting class:", err);
      toast.error(err?.message || "Failed to delete class.");
      throw err;
    }
  };

  // ==========================================
  // Subject Actions
  // ==========================================

  const handleAddSubject = async (data) => {
    try {
      const id = await apiAddSubject(data);

      toast.success(`Subject "${data.name}" added.`);

      return id;
    } catch (err) {
      console.error("Error adding subject:", err);
      toast.error(err?.message || "Failed to add subject.");
      throw err;
    }
  };

  const handleUpdateSubject = async (id, data) => {
    try {
      await apiUpdateSubject(id, data);
      toast.success("Subject updated.");
    } catch (err) {
      console.error("Error updating subject:", err);
      toast.error(err?.message || "Failed to update subject.");
      throw err;
    }
  };

  const handleDeleteSubject = async (id) => {
    try {
      await apiDeleteSubject(id);
      toast.success("Subject deleted.");
    } catch (err) {
      console.error("Error deleting subject:", err);
      toast.error(err?.message || "Failed to delete subject.");
      throw err;
    }
  };

  // ==========================================
  // Book Actions
  // ==========================================

  const handleAddBook = async (data) => {
    try {
      const id = await apiAddBook(data);

      toast.success(`Book "${data.title}" added successfully.`);

      return id;
    } catch (err) {
      console.error("Error adding book:", err);
      toast.error(err?.message || "Failed to add book.");
      throw err;
    }
  };

  const handleUpdateBook = async (id, data) => {
    try {
      await apiUpdateBook(id, data);
      toast.success("Book updated successfully.");
    } catch (err) {
      console.error("Error updating book:", err);
      toast.error(err?.message || "Failed to update book.");
      throw err;
    }
  };

  const handleDeleteBook = async (id) => {
    try {
      await apiDeleteBook(id);
      toast.success("Book deleted successfully.");
    } catch (err) {
      console.error("Error deleting book:", err);
      toast.error(err?.message || "Failed to delete book.");
      throw err;
    }
  };

  // ==========================================
  // Chapter Actions
  // ==========================================

  const handleAddChapter = async (data) => {
    try {
      const id = await apiAddChapter(data);

      toast.success(`Chapter ${data.chapterNumber} added.`);

      return id;
    } catch (err) {
      console.error("Error adding chapter:", err);
      toast.error(err?.message || "Failed to add chapter.");
      throw err;
    }
  };

  const handleUpdateChapter = async (id, data) => {
    try {
      await apiUpdateChapter(id, data);
      toast.success("Chapter updated.");
    } catch (err) {
      console.error("Error updating chapter:", err);
      toast.error(err?.message || "Failed to update chapter.");
      throw err;
    }
  };

  const handleDeleteChapter = async (id) => {
    try {
      await apiDeleteChapter(id);
      toast.success("Chapter deleted.");
    } catch (err) {
      console.error("Error deleting chapter:", err);
      toast.error(err?.message || "Failed to delete chapter.");
      throw err;
    }
  };

  // ==========================================
  // Quiz Actions
  // ==========================================

  const handleAddQuiz = async (data) => {
    try {
      const id = await apiAddQuiz(data);

      toast.success(`Quiz "${data.title}" created.`);

      return id;
    } catch (err) {
      console.error("Error creating quiz:", err);
      toast.error(err?.message || "Failed to create quiz.");
      throw err;
    }
  };

  const handleUpdateQuiz = async (id, data) => {
    try {
      await apiUpdateQuiz(id, data);
      toast.success("Quiz updated.");
    } catch (err) {
      console.error("Error updating quiz:", err);
      toast.error(err?.message || "Failed to update quiz.");
      throw err;
    }
  };

  const handleDeleteQuiz = async (id) => {
    try {
      await apiDeleteQuiz(id);
      toast.success("Quiz deleted.");
    } catch (err) {
      console.error("Error deleting quiz:", err);
      toast.error(err?.message || "Failed to delete quiz.");
      throw err;
    }
  };

  // ==========================================
  // Quiz Attempts
  // ==========================================

  const handleQuizStart = async (quizId) => {
    try {
      if (
        !isAdmin &&
        (
          !userProfile?.isApproved ||
          !userProfile?.boardId ||
          !userProfile?.classId
        )
      ) {
        throw new Error(
          "An approved student account is required to start a quiz."
        );
      }

      if (!isAdmin) {
        const availableQuizzes = filterStudentContent(
          await apiGetStudentQuizzes(),
          userProfile
        );

        const isAvailable = availableQuizzes.some(
          (quiz) => String(quiz.id) === String(quizId)
        );

        if (!isAvailable) {
          throw new Error(
            "This quiz is not available for your admission details."
          );
        }
      }

      return await apiStartQuizAttempt(quizId);
    } catch (err) {
      console.error("Error starting quiz attempt:", err);
      throw err;
    }
  };

  const handleQuizSubmit = async (attemptData) => {
    try {
      if (!user || isAdmin) {
        throw new Error(
          "An authenticated student account is required to submit a quiz."
        );
      }

      if (
        !userProfile?.isApproved ||
        !userProfile?.boardId ||
        !userProfile?.classId
      ) {
        throw new Error(
          "An approved student account with complete admission details is required."
        );
      }

      const result = await apiSubmitQuizAttempt(attemptData);

      setStudentAttempts((previous) => [
        result.attempt,
        ...previous.filter(
          (attempt) => attempt.id !== result.attemptId
        ),
      ]);

      return result;
    } catch (err) {
      console.error("Error submitting quiz attempt:", err);
      toast.error(err?.message || "Failed to submit quiz.");
      throw err;
    }
  };

  const handleQuizAnswerReview = async (quizId) => {
    try {
      if (!isAdmin) {
        const availableQuizzes = filterStudentContent(
          await apiGetStudentQuizzes(),
          userProfile
        );

        const isAvailable = availableQuizzes.some(
          (quiz) => String(quiz.id) === String(quizId)
        );

        if (!isAvailable) {
          throw new Error(
            "This quiz is not available for your admission details."
          );
        }
      }

      return await apiGetQuizAnswerReview(quizId);
    } catch (err) {
      console.error("Error loading quiz answer review:", err);
      throw err;
    }
  };

  // ==========================================
  // Student Approval
  // ==========================================

  const handleUpdateStudentApproval = async (
    uid,
    isApproved
  ) => {
    try {
      await apiUpdateStudentApproval(uid, isApproved);

      toast.success(
        `Student access ${
          isApproved ? "approved" : "revoked"
        } successfully.`
      );
    } catch (err) {
      console.error("Error updating student approval:", err);
      toast.error(
        err?.message || "Failed to update student status."
      );
      throw err;
    }
  };

  const handleUpdateStudentClass = async (
    uid,
    classId,
    className
  ) => {
    try {
      await apiUpdateStudentClass(uid, classId, className);

      toast.success("Student class updated successfully.");
    } catch (err) {
      console.error("Error updating student class:", err);
      toast.error(
        err?.message || "Failed to update student class."
      );
      throw err;
    }
  };

  const handleDeleteStudent = async (uid) => {
    try {
      await apiDeleteStudentAccount(uid);
      toast.success("Student account removed.");
    } catch (err) {
      console.error("Error deleting student:", err);
      toast.error(err?.message || "Failed to remove student.");
      throw err;
    }
  };

  // ==========================================
  // Context Provider
  // ==========================================

  return (
    <LmsContext.Provider
      value={{
        theme,
        toggleTheme,

        classes,
        subjects,
        books,
        chapters,
        quizzes,
        students,

        studentAttempts,
        allQuizAttempts,
        loadingLms,

        // Class methods
        addClass: handleAddClass,
        updateClass: handleUpdateClass,
        deleteClass: handleDeleteClass,

        // Subject methods
        addSubject: handleAddSubject,
        updateSubject: handleUpdateSubject,
        deleteSubject: handleDeleteSubject,

        // Book methods
        addBook: handleAddBook,
        updateBook: handleUpdateBook,
        deleteBook: handleDeleteBook,

        // Chapter methods
        addChapter: handleAddChapter,
        updateChapter: handleUpdateChapter,
        deleteChapter: handleDeleteChapter,

        // Quiz methods
        addQuiz: handleAddQuiz,
        updateQuiz: handleUpdateQuiz,
        deleteQuiz: handleDeleteQuiz,
        getQuizById,
        startQuizAttempt: handleQuizStart,
        submitQuizAttempt: handleQuizSubmit,
        getQuizAnswerReview: handleQuizAnswerReview,

        // Student Admin methods
        updateStudentApproval: handleUpdateStudentApproval,
        updateStudentClass: handleUpdateStudentClass,
        deleteStudent: handleDeleteStudent,

        // Announcements
        announcements,
        addAnnouncement: handleAddAnnouncement,
        deleteAnnouncement: handleDeleteAnnouncement,

        // Assignments
        assignments,
        addAssignment: handleAddAssignment,
        updateAssignment: handleUpdateAssignment,
        deleteAssignment: handleDeleteAssignment,
        submitAssignment: handleSubmitAssignment,
        getAssignmentSubmissions,
        getUserAssignmentSubmission,

        // Study Materials
        studyMaterials,

        // Bookmarks
        bookmarks,
        toggleBookmark,
        isBookmarked,

        // Notifications
        notifications,
        markNotificationRead,
        clearAllNotifications,

        // Results
        results: resultsList,

        // Search
        isSearchOpen,
        setIsSearchOpen,
      }}
    >
      {children}
    </LmsContext.Provider>
  );
};

export const useLms = () => {
  const context = useContext(LmsContext);

  if (!context) {
    throw new Error(
      "useLms must be used within an LmsProvider"
    );
  }

  return context;
};

export default LmsContext;
